import { afterNextRender, ChangeDetectionStrategy, Component, DestroyRef, ElementRef, inject, input, NgZone, viewChild } from '@angular/core';

interface Point {
  x: number;
  y: number;
}

interface Vehicle {
  path: Point[];
  lengths: number[];
  total: number;
  start: number;
}

interface Incident {
  at: Point;
  born: number;
  vehicles: Vehicle[];
  ends: number;
}

const SPACING = 64;
const AVENUE_EVERY = 4;
const STATIONS = 4;
const MAX_INCIDENTS = 3;
const SPAWN_EVERY_S = 3.2;
const DISPATCH_DELAY_S = 0.8;
const VEHICLE_SPEED = 70;
const ON_SCENE_S = 3.5;
const PULSE_S = 1.6;
const PULSE_RADIUS = 40;
const FRAME_MS = 1000 / 30;

/** Aleatorio con semilla: el plano no cambia entre visitas ni al cambiar el tamaño. */
const seeded = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

/**
 * Fondo del panel de marca: mapa de despacho vivo. Un plano de calles con cuarteles; cada pocos segundos se enciende
 * una emergencia (punto `alarm` con ondas) y salen carros desde los cuarteles más cercanos trazando su ruta.
 * Trazos sólidos con tokens (`primary-line`, `primary-line-strong`, `alarm`, `primary-foreground`), sin transparencias.
 * Deja un claro sin calles alrededor de `avoid` (logo y texto). Con «reducir movimiento» muestra un cuadro fijo.
 */
@Component({
  selector: 'app-dispatch-map',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'pointer-events-none absolute inset-0 overflow-hidden', 'aria-hidden': 'true' },
  template: `<canvas #canvas class="block size-full"></canvas>`,
})
export class DispatchMapComponent {
  /** Elemento que el mapa rodea sin pasar por debajo (área de reserva del logo). */
  readonly $avoid = input<HTMLElement | null>(null, { alias: 'avoid' });

  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private readonly zone = inject(NgZone);
  private readonly destroyRef = inject(DestroyRef);

  constructor() {
    afterNextRender(() => this.zone.runOutsideAngular(() => this.start()));
  }

  private start(): void {
    const canvas = this.canvas().nativeElement;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const colors = { street: '', route: '', alarm: '', vehicle: '' };
    let width = 0;
    let height = 0;
    let nodes: (Point | null)[] = [];
    let cols = 0;
    let rows = 0;
    let neighbors: number[][] = [];
    let edges: [number, number, boolean][] = [];
    let stations: number[] = [];
    let candidates: number[] = [];
    let incidents: Incident[] = [];
    let nextSpawn = 0;
    let random = seeded(9);
    let frame = 0;
    let last = 0;
    let visible = true;

    const readColors = (): void => {
      const style = getComputedStyle(canvas);
      colors.street = style.getPropertyValue('--primary-line').trim();
      colors.route = style.getPropertyValue('--primary-line-strong').trim();
      colors.alarm = style.getPropertyValue('--alarm').trim();
      colors.vehicle = style.getPropertyValue('--primary-foreground').trim();
    };

    /** Rectángulo del área de reserva, relativo al lienzo y con margen. */
    const calmZone = (): DOMRect | null => {
      const avoid = this.$avoid();
      if (!avoid) return null;
      const a = avoid.getBoundingClientRect();
      const c = canvas.getBoundingClientRect();
      const pad = SPACING * 0.6;
      return new DOMRect(a.left - c.left - pad, a.top - c.top - pad, a.width + pad * 2, a.height + pad * 2);
    };

    const buildMap = (): void => {
      const rnd = seeded(17);
      const zone = calmZone();
      cols = Math.ceil(width / SPACING) + 2;
      rows = Math.ceil(height / SPACING) + 2;
      nodes = [];
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const x = (c - 0.5) * SPACING + (rnd() - 0.5) * SPACING * 0.35;
          const y = (r - 0.5) * SPACING + (rnd() - 0.5) * SPACING * 0.35;
          const inside = zone && x > zone.left && x < zone.right && y > zone.top && y < zone.bottom;
          nodes.push(inside ? null : { x, y });
        }
      }
      neighbors = nodes.map(() => []);
      edges = [];
      const link = (a: number, b: number, avenue: boolean): void => {
        if (!nodes[a] || !nodes[b]) return;
        // Calles cortadas al azar (menos en avenidas) para que no sea una cuadrícula perfecta.
        if (!avenue && rnd() < 0.16) return;
        neighbors[a].push(b);
        neighbors[b].push(a);
        edges.push([a, b, avenue]);
      };
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const i = r * cols + c;
          if (c + 1 < cols) link(i, i + 1, r % AVENUE_EVERY === 1);
          if (r + 1 < rows) link(i, i + cols, c % AVENUE_EVERY === 2);
        }
      }
      const inView = (i: number): boolean => {
        const n = nodes[i];
        if (!n || neighbors[i].length < 2 || n.x < 12 || n.x > width - 12 || n.y < 12 || n.y > height - 12) return false;
        // Las ondas de una emergencia (hasta 40 px) no deben rozar el área de reserva.
        if (!zone) return true;
        const dx = Math.max(zone.left - n.x, 0, n.x - zone.right);
        const dy = Math.max(zone.top - n.y, 0, n.y - zone.bottom);
        return Math.hypot(dx, dy) > PULSE_RADIUS;
      };
      candidates = nodes.map((_, i) => i).filter(inView);
      stations = [];
      for (let s = 0; s < STATIONS && candidates.length; s++) {
        // Cuarteles repartidos: cada uno en una franja vertical distinta.
        const band = candidates.filter((i) => {
          const y = nodes[i]!.y / height;
          return y >= s / STATIONS && y < (s + 1) / STATIONS;
        });
        const pool = band.length ? band : candidates;
        stations.push(pool[Math.floor(rnd() * pool.length)]);
      }
      incidents = [];
      random = seeded(29);
    };

    const route = (from: number, to: number): Point[] | null => {
      const prev = new Map<number, number>([[from, from]]);
      const queue = [from];
      while (queue.length) {
        const current = queue.shift()!;
        if (current === to) break;
        for (const next of neighbors[current]) {
          if (prev.has(next)) continue;
          prev.set(next, current);
          queue.push(next);
        }
      }
      if (!prev.has(to)) return null;
      const path: Point[] = [];
      for (let i = to; i !== from; i = prev.get(i)!) path.unshift(nodes[i]!);
      path.unshift(nodes[from]!);
      return path;
    };

    const spawn = (t: number): void => {
      if (!candidates.length || !stations.length) return;
      const target = candidates[Math.floor(random() * candidates.length)];
      if (stations.includes(target)) return;
      const at = nodes[target]!;
      const nearest = [...stations].sort((a, b) => Math.hypot(nodes[a]!.x - at.x, nodes[a]!.y - at.y) - Math.hypot(nodes[b]!.x - at.x, nodes[b]!.y - at.y));
      const vehicles: Vehicle[] = [];
      for (const [k, station] of nearest.slice(0, 2).entries()) {
        const path = route(station, target);
        if (!path || path.length < 2) continue;
        const lengths = [0];
        for (let i = 1; i < path.length; i++) lengths.push(lengths[i - 1] + Math.hypot(path[i].x - path[i - 1].x, path[i].y - path[i - 1].y));
        vehicles.push({ path, lengths, total: lengths[lengths.length - 1], start: t + DISPATCH_DELAY_S + k * 0.6 });
      }
      if (!vehicles.length) return;
      const arrival = Math.max(...vehicles.map((u) => u.start + u.total / VEHICLE_SPEED));
      incidents.push({ at, born: t, vehicles, ends: arrival + ON_SCENE_S });
    };

    const pointAt = (vehicle: Vehicle, distance: number): { point: Point; index: number } => {
      let i = 1;
      while (i < vehicle.lengths.length - 1 && vehicle.lengths[i] < distance) i++;
      const a = vehicle.path[i - 1];
      const b = vehicle.path[i];
      const segment = vehicle.lengths[i] - vehicle.lengths[i - 1] || 1;
      const k = Math.min(1, Math.max(0, (distance - vehicle.lengths[i - 1]) / segment));
      return { point: { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k }, index: i };
    };

    const draw = (t: number): void => {
      ctx.clearRect(0, 0, width, height);
      if (!width || !height) return;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      ctx.strokeStyle = colors.street;
      for (const avenue of [false, true]) {
        ctx.lineWidth = avenue ? 2.5 : 1;
        ctx.beginPath();
        for (const [a, b, isAvenue] of edges) {
          if (isAvenue !== avenue) continue;
          ctx.moveTo(nodes[a]!.x, nodes[a]!.y);
          ctx.lineTo(nodes[b]!.x, nodes[b]!.y);
        }
        ctx.stroke();
      }

      ctx.fillStyle = colors.route;
      for (const s of stations) {
        const n = nodes[s]!;
        ctx.fillRect(n.x - 5, n.y - 5, 10, 10);
      }

      for (const incident of incidents) {
        const age = t - incident.born;
        for (let ring = 0; ring < 2; ring++) {
          const phase = ((age + ring * (PULSE_S / 2)) % PULSE_S) / PULSE_S;
          // Onda que se adelgaza al crecer (sin transparencias).
          ctx.strokeStyle = colors.route;
          ctx.lineWidth = 2 * (1 - phase) + 0.2;
          ctx.beginPath();
          ctx.arc(incident.at.x, incident.at.y, 6 + phase * (PULSE_RADIUS - 6), 0, Math.PI * 2);
          ctx.stroke();
        }

        for (const vehicle of incident.vehicles) {
          if (t < vehicle.start) continue;
          const travelled = Math.min(vehicle.total, (t - vehicle.start) * VEHICLE_SPEED);
          const { point, index } = pointAt(vehicle, travelled);
          ctx.strokeStyle = colors.route;
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.moveTo(vehicle.path[0].x, vehicle.path[0].y);
          for (let i = 1; i < index; i++) ctx.lineTo(vehicle.path[i].x, vehicle.path[i].y);
          ctx.lineTo(point.x, point.y);
          ctx.stroke();
          ctx.fillStyle = colors.vehicle;
          ctx.beginPath();
          ctx.arc(point.x, point.y, 4, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.fillStyle = colors.alarm;
        ctx.beginPath();
        ctx.arc(incident.at.x, incident.at.y, 5, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    const step = (t: number): void => {
      incidents = incidents.filter((i) => i.ends > t);
      if (t >= nextSpawn && incidents.length < MAX_INCIDENTS) {
        spawn(t);
        nextSpawn = t + SPAWN_EVERY_S;
      }
      draw(t);
    };

    const staticFrame = (): void => {
      incidents = [];
      spawn(0);
      spawn(0);
      // Cuadro fijo: carros a medio camino.
      const t = 6;
      for (const i of incidents) i.ends = Infinity;
      draw(t);
    };

    const resize = (): void => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      readColors();
      buildMap();
      nextSpawn = 0;
      if (reducedMotion.matches) staticFrame();
      else draw(performance.now() / 1000);
    };

    const loop = (now: number): void => {
      frame = requestAnimationFrame(loop);
      if (now - last < FRAME_MS) return;
      last = now;
      step(now / 1000);
    };

    const sync = (): void => {
      cancelAnimationFrame(frame);
      frame = 0;
      if (reducedMotion.matches) staticFrame();
      else if (visible && !document.hidden) frame = requestAnimationFrame(loop);
    };

    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(canvas);
    const avoid = this.$avoid();
    if (avoid) resizeObserver.observe(avoid);
    const intersection = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    });
    intersection.observe(canvas);
    document.addEventListener('visibilitychange', sync);
    reducedMotion.addEventListener('change', sync);

    resize();
    sync();

    this.destroyRef.onDestroy(() => {
      cancelAnimationFrame(frame);
      resizeObserver.disconnect();
      intersection.disconnect();
      document.removeEventListener('visibilitychange', sync);
      reducedMotion.removeEventListener('change', sync);
    });
  }
}
