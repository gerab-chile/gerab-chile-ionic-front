import { afterNextRender, ChangeDetectionStrategy, Component, DestroyRef, effect, ElementRef, inject, input, output, signal, viewChild } from '@angular/core';
import type { Map as MaplibreMap, Marker, StyleSpecification } from 'maplibre-gl';
import { cx } from 'src/app/shared/utils/classnames';

export type MapPoint = Readonly<{ lat: number; lng: number }>;
export type MapMarkerKind = 'incident' | 'station' | 'vehicle';
/** Color del marcador: alarma (emergencia o carro en el lugar), en ruta, disponible, inactivo. */
export type MapMarkerTone = 'alarm' | 'warning' | 'success' | 'inactive' | 'neutral';
export type MapMarker = Readonly<{ id: string; kind: MapMarkerKind; point: MapPoint; label: string; title: string; tone: MapMarkerTone; selected?: boolean }>;

const TONES: Record<MapMarkerTone, string> = {
  alarm: 'bg-accent text-background',
  warning: 'bg-warning text-background',
  success: 'bg-success text-background',
  inactive: 'bg-inactive text-background',
  neutral: 'bg-card text-card-foreground border border-border',
};

const KINDS: Record<MapMarkerKind, string> = {
  incident: 'font-display text-card-title size-11 rounded-full border-3 border-card font-bold shadow-lg',
  station: 'text-caption min-h-8 rounded-lg px-2 font-bold shadow',
  vehicle: 'font-mono text-caption min-h-7 rounded-md px-1.5 shadow',
};

// Letras e íconos empaquetados en la app (sin CDN): src/assets/map, de protomaps/basemaps-assets.
const GLYPHS = `${location.origin}/assets/map/fonts/{fontstack}/{range}.pbf`;
const SPRITES = `${location.origin}/assets/map/sprites`;
let protocolReady: Promise<void> | null = null;

/**
 * Mapa base de GERAB (organismo `app-map` de docs/diseno/componentes.md): MapLibre con un archivo .pmtiles de Protomaps
 * (datos de OpenStreetMap) y su estilo claro o noche según `dark`. Encima, marcadores de emergencias, cuarteles y carros
 * como botones (con nombre para el lector de pantalla). Sin `tilesUrl` muestra un aviso: el mapa base aún no está
 * publicado en ese ambiente. MapLibre se carga solo cuando el mapa aparece en pantalla.
 */
@Component({
  selector: 'app-map',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'relative block overflow-hidden bg-muted' },
  template: `
    <!-- absolute! gana a .maplibregl-map { position: relative } del CSS de MapLibre. -->
    <div #canvas class="absolute! inset-0" role="region" [attr.aria-label]="$label()"></div>
    @if ($problem(); as problem) {
      <p class="text-body text-muted-foreground absolute inset-0 flex items-center justify-center p-6 text-center" role="status">{{ problem }}</p>
    }
  `,
})
export class MapComponent {
  /** URL del archivo .pmtiles; null si el ambiente aún no tiene mapa base. */
  readonly $tilesUrl = input<string | null>(null, { alias: 'tilesUrl' });
  readonly $dark = input<boolean>(false, { alias: 'dark' });
  readonly $center = input.required<MapPoint>({ alias: 'center' });
  readonly $zoom = input<number>(13, { alias: 'zoom' });
  readonly $markers = input<readonly MapMarker[]>([], { alias: 'markers' });
  readonly $label = input<string>('Mapa', { alias: 'label' });
  /** Punto al que se lleva el mapa (por ejemplo, la emergencia elegida). */
  readonly $focus = input<MapPoint | null>(null, { alias: 'focus' });
  readonly $markerClick = output<string>({ alias: 'markerClick' });

  protected readonly $problem = signal<string | null>(null);
  private readonly canvas = viewChild.required<ElementRef<HTMLDivElement>>('canvas');
  readonly #map = signal<MaplibreMap | null>(null);
  #markers = new Map<string, { marker: Marker; key: string }>();
  #fitted = false;
  #maplibre: typeof import('maplibre-gl') | null = null;

  constructor() {
    afterNextRender(() => void this.#init());
    inject(DestroyRef).onDestroy(() => this.#map()?.remove());

    // Cambiar de modo cambia el estilo; los marcadores son HTML y no se pierden.
    effect(() => {
      const map = this.#map();
      const dark = this.$dark();
      if (map) void this.#style(dark).then((style) => map.setStyle(style));
    });
    effect(() => {
      const map = this.#map();
      const markers = this.$markers();
      if (map) this.#syncMarkers(map, markers);
    });
    effect(() => {
      const focus = this.$focus();
      if (focus) this.#map()?.easeTo({ center: [focus.lng, focus.lat], zoom: Math.max(this.#map()!.getZoom(), 15) });
    });
  }

  async #init() {
    if (!this.$tilesUrl()) {
      this.$problem.set('El mapa base aún no está disponible en este ambiente.');
      return;
    }
    try {
      this.#maplibre = await import('maplibre-gl');
      // El worker de MapLibre se copia tal cual a assets (angular.json): el empaquetador no lo resuelve solo.
      this.#maplibre.setWorkerUrl(`${location.origin}/assets/map/worker/maplibre-gl-worker.mjs`);
      await this.#registerProtocol();
      const center = this.$center();
      const map = new this.#maplibre.Map({
        container: this.canvas().nativeElement,
        style: await this.#style(this.$dark()),
        center: [center.lng, center.lat],
        zoom: this.$zoom(),
        attributionControl: { compact: true },
      });
      map.addControl(new this.#maplibre.NavigationControl({ showCompass: false }), 'top-right');
      map.on('load', () => this.#map.set(map));
      // La columna cambia de tamaño (menú, ventana, modo): el lienzo la sigue.
      const resize = new ResizeObserver(() => map.resize());
      resize.observe(this.canvas().nativeElement);
      map.once('remove', () => resize.disconnect());
      map.on('error', (event) => console.warn('Mapa:', event.error?.message));
    } catch (error) {
      // Sin WebGL o sin red: la central sigue funcionando sin mapa.
      console.warn('Mapa:', error);
      this.$problem.set('No se pudo mostrar el mapa en este equipo.');
    }
  }

  async #registerProtocol() {
    protocolReady ??= import('pmtiles').then(({ Protocol }) => {
      const protocol = new Protocol();
      this.#maplibre!.addProtocol('pmtiles', protocol.tile);
    });
    return protocolReady;
  }

  async #style(dark: boolean): Promise<StyleSpecification> {
    const { layers, namedFlavor } = await import('@protomaps/basemaps');
    const flavor = dark ? 'dark' : 'light';
    const url = new URL(this.$tilesUrl()!, document.baseURI).href;
    return {
      version: 8,
      glyphs: GLYPHS,
      sprite: `${SPRITES}/${flavor}`,
      sources: {
        protomaps: {
          type: 'vector',
          url: `pmtiles://${url}`,
          attribution: '<a href="https://protomaps.com">Protomaps</a> © <a href="https://openstreetmap.org/copyright">OpenStreetMap</a>',
        },
      },
      layers: layers('protomaps', namedFlavor(flavor), { lang: 'es' }),
    };
  }

  /** Solo se rehace el marcador que cambió: la lista se actualiza cada pocos segundos y no debe parpadear. */
  #syncMarkers(map: MaplibreMap, markers: readonly MapMarker[]) {
    const ids = new Set(markers.map((m) => m.id));
    for (const [id, { marker }] of this.#markers) {
      if (!ids.has(id)) {
        marker.remove();
        this.#markers.delete(id);
      }
    }
    for (const data of markers) {
      const key = JSON.stringify(data);
      const current = this.#markers.get(data.id);
      if (current?.key === key) continue;
      current?.marker.remove();
      const element = this.#element(data);
      const marker = new this.#maplibre!.Marker({ element, anchor: data.kind === 'incident' ? 'center' : 'bottom' }).setLngLat([data.point.lng, data.point.lat]).addTo(map);
      this.#markers.set(data.id, { marker, key });
    }
    // La primera vez que hay marcadores, el mapa se acomoda para mostrarlos todos.
    if (!this.#fitted && markers.length) {
      this.#fitted = true;
      const bounds = new this.#maplibre!.LngLatBounds();
      for (const m of markers) bounds.extend([m.point.lng, m.point.lat]);
      map.fitBounds(bounds, { padding: 64, maxZoom: 15, duration: 0 });
    }
  }

  #element(data: MapMarker): HTMLButtonElement {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = data.label;
    button.setAttribute('aria-label', data.title);
    button.title = data.title;
    button.className = cx(
      'flex cursor-pointer items-center justify-center whitespace-nowrap focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-foreground',
      KINDS[data.kind],
      TONES[data.tone],
      data.selected ? 'ring-4 ring-alarm' : '',
    );
    button.addEventListener('click', (event) => {
      event.stopPropagation();
      this.$markerClick.emit(data.id);
    });
    return button;
  }
}
