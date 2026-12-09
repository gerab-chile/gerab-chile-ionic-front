import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { Damage, DamageStatus } from './after-fire';

interface Geometry {
  type?: string;
  coordinates?: unknown;
}

const SIZE = 600;
const PAD = 24;
const MARKS: Record<DamageStatus, string> = { PROTECTED: 'P', AFFECTED: 'D', DESTROYED: 'X' };

/**
 * El perímetro final dibujado en SVG (sin mapa de fondo), para el informe impreso del contrato 56: el área rayada, la
 * escala aproximada y los daños con su letra (P protegida, D con daño, X destruida) para que se lea sin color.
 */
@Component({
  selector: 'app-perimeter-sketch',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    @if ($drawing(); as d) {
      <svg [attr.viewBox]="'0 0 ' + size + ' ' + d.height" class="w-full" role="img" [attr.aria-label]="label()">
        <defs>
          <pattern id="sketch-hatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <line x1="0" y1="0" x2="0" y2="8" stroke="currentColor" stroke-width="1" opacity="0.35" />
          </pattern>
        </defs>
        @for (path of d.paths; track $index) {
          <path [attr.d]="path" fill="url(#sketch-hatch)" stroke="currentColor" stroke-width="2" fill-rule="evenodd" />
        }
        @for (point of d.points; track $index) {
          <g [attr.transform]="'translate(' + point.x + ',' + point.y + ')'">
            <circle r="9" class="fill-qr-paper" stroke="currentColor" stroke-width="1.5" />
            <text text-anchor="middle" dy="4" font-size="11" font-weight="700" fill="currentColor">{{ point.mark }}</text>
          </g>
        }
        <g [attr.transform]="'translate(' + pad + ',' + (d.height - 12) + ')'">
          <line x1="0" y1="0" [attr.x2]="d.scalePx" y2="0" stroke="currentColor" stroke-width="2" />
          <text x="0" y="-6" font-size="11" fill="currentColor">{{ d.scaleText }}</text>
        </g>
        <text [attr.x]="size - pad" [attr.y]="pad" text-anchor="end" font-size="12" font-weight="700" fill="currentColor">N ↑</text>
      </svg>
      <p class="text-caption">P protegida · D con daño · X destruida</p>
    }
  `,
})
export class PerimeterSketchComponent {
  readonly geometry = input<Geometry | null>(null);
  readonly damages = input<readonly Damage[]>([]);
  readonly label = input('Perímetro final del incendio');

  protected readonly size = SIZE;
  protected readonly pad = PAD;

  protected readonly $drawing = computed(() => {
    const rings = ringsOf(this.geometry());
    if (!rings.length) return null;
    const all = rings.flat();
    const damages = this.damages().filter((d) => !d.voided);
    const lats = [...all.map((p) => p[1]), ...damages.map((d) => d.point.lat)];
    const lngs = [...all.map((p) => p[0]), ...damages.map((d) => d.point.lng)];
    const minLat = Math.min(...lats);
    const maxLat = Math.max(...lats);
    const minLng = Math.min(...lngs);
    const maxLng = Math.max(...lngs);
    const cos = Math.cos((((minLat + maxLat) / 2) * Math.PI) / 180);
    const widthM = Math.max((maxLng - minLng) * 111_320 * cos, 1);
    const heightM = Math.max((maxLat - minLat) * 111_320, 1);
    const scale = (SIZE - 2 * PAD) / Math.max(widthM, heightM);
    const height = Math.round(heightM * scale + 2 * PAD + 24);
    const x = (lng: number) => PAD + (lng - minLng) * 111_320 * cos * scale;
    const y = (lat: number) => PAD + (maxLat - lat) * 111_320 * scale;
    const paths = rings.map((ring) => ring.map(([lng, lat], i) => `${i ? 'L' : 'M'}${x(lng).toFixed(1)},${y(lat).toFixed(1)}`).join(' ') + ' Z');
    const points = damages.map((d) => ({ x: x(d.point.lng), y: y(d.point.lat), mark: MARKS[d.status] }));
    const meters = niceMeters(120 / scale);
    return { paths, points, height, scalePx: meters * scale, scaleText: meters >= 1000 ? `${meters / 1000} km` : `${meters} m` };
  });
}

function ringsOf(geometry: Geometry | null): number[][][] {
  if (!geometry?.coordinates) return [];
  if (geometry.type === 'Polygon') return geometry.coordinates as number[][][];
  if (geometry.type === 'MultiPolygon') return (geometry.coordinates as number[][][][]).flat();
  return [];
}

/** 100, 200, 500, 1000… lo más cerca de `meters` sin pasarse. */
function niceMeters(meters: number): number {
  const steps = [50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000];
  return [...steps].reverse().find((step) => step <= meters) ?? 50;
}
