import { afterNextRender, ChangeDetectionStrategy, Component, DestroyRef, effect, ElementRef, inject, input, output, signal, viewChild } from '@angular/core';
import type { GeoJSONSource, Map as MaplibreMap, Marker, StyleSpecification } from 'maplibre-gl';
import { cx } from 'src/app/shared/utils/classnames';
import { HYDRANT_SHAPES, HYDRANT_STATUS_TEXT, HydrantMarkComponent, HydrantMarkStatus, hydrantSvg } from '../../atoms';

export type MapPoint = Readonly<{ lat: number; lng: number }>;
export type MapMarkerKind = 'incident' | 'station' | 'vehicle' | 'pin';
/** Color del marcador: alarma (emergencia o carro en el lugar), en ruta, disponible, inactivo. */
export type MapMarkerTone = 'alarm' | 'warning' | 'success' | 'inactive' | 'neutral' | 'info';
export type MapMarker = Readonly<{ id: string; kind: MapMarkerKind; point: MapPoint; label: string; title: string; tone: MapMarkerTone; selected?: boolean }>;
/** Grifo del catastro (contrato 20): `highlighted` para los cercanos a la emergencia, más grandes y siempre con su código. */
export type MapHydrant = Readonly<{ id: string; point: MapPoint; code: string; status: HydrantMarkStatus; highlighted?: boolean }>;

const HYDRANT_SOURCE = 'gerab-hydrants';
const HYDRANT_STATUSES = Object.keys(HYDRANT_SHAPES) as HydrantMarkStatus[];
/** Desde este zoom se lee el código de cada grifo; los destacados lo muestran siempre. */
const HYDRANT_CODE_ZOOM = 15;

const TONES: Record<MapMarkerTone, string> = {
  alarm: 'bg-accent text-background',
  warning: 'bg-warning text-background',
  success: 'bg-success text-background',
  inactive: 'bg-inactive text-background',
  neutral: 'bg-card text-card-foreground border border-border',
  info: 'bg-info text-background',
};

const KINDS: Record<MapMarkerKind, string> = {
  incident: 'font-display text-card-title size-11 rounded-full border-3 border-card font-bold shadow-lg',
  station: 'text-caption min-h-8 rounded-lg px-2 font-bold shadow',
  vehicle: 'font-mono text-caption min-h-7 rounded-md px-1.5 shadow',
  /** El punto que se está marcando (un grifo nuevo): `pickable`. */
  pin: 'size-7 rounded-full border-4 border-card shadow-lg',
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
  imports: [HydrantMarkComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'relative block overflow-hidden bg-muted' },
  template: `
    <!-- absolute! gana a .maplibregl-map { position: relative } del CSS de MapLibre. -->
    <div #canvas class="absolute! inset-0" role="region" [attr.aria-label]="$label()"></div>
    @if ($problem(); as problem) {
      <p class="text-body text-muted-foreground absolute inset-0 flex items-center justify-center p-6 text-center" role="status">{{ problem }}</p>
    }
    <!-- Capas que se encienden y apagan (por ejemplo, «Grifos» en la central): <button app-choice-chip mapLayers …>. -->
    <div class="absolute top-3 left-3 flex flex-col items-start gap-2">
      <!-- Sobre el mapa, el chip apagado lleva fondo de tarjeta (el chip es transparente). -->
      <div class="flex flex-wrap gap-2 empty:hidden *:shadow [&>[aria-pressed=false]]:bg-card"><ng-content select="[mapLayers]" /></div>
    @if ($hydrants().length && $hydrantLegend()) {
      <details class="bg-card text-card-foreground border-border text-caption group rounded-lg border shadow">
        <summary class="min-h-touch flex cursor-pointer list-none items-center gap-2 px-3 font-bold">
          <app-hydrant-mark status="AVAILABLE" [size]="16" />
          Grifos · {{ $hydrants().length }}
        </summary>
        <ul class="flex flex-col gap-1.5 px-3 pb-3">
          @for (status of statuses; track status) {
            <li class="flex items-center gap-2"><app-hydrant-mark [status]="status" [size]="16" />{{ statusText[status] }}</li>
          }
        </ul>
      </details>
    }
    </div>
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
  /** Grifos del cuerpo: una capa del mapa (pueden ser miles), con la forma de su estado y el código al acercar. */
  readonly $hydrants = input<readonly MapHydrant[]>([], { alias: 'hydrants' });
  /** La leyenda de las formas, plegada en la esquina. */
  readonly $hydrantLegend = input<boolean>(true, { alias: 'hydrantLegend' });
  readonly $hydrantClick = output<string>({ alias: 'hydrantClick' });
  /** Tocar el mapa marca un punto (`pick`), por ejemplo para ubicar un grifo. */
  readonly $pickable = input<boolean>(false, { alias: 'pickable' });
  readonly $pick = output<MapPoint>({ alias: 'pick' });

  protected readonly statuses = HYDRANT_STATUSES;
  protected readonly statusText = HYDRANT_STATUS_TEXT;

  protected readonly $problem = signal<string | null>(null);
  private readonly canvas = viewChild.required<ElementRef<HTMLDivElement>>('canvas');
  readonly #host = inject<ElementRef<HTMLElement>>(ElementRef);
  readonly #map = signal<MaplibreMap | null>(null);
  /** Sube cada vez que el estilo terminó de cargar (al cambiar de modo se borran las capas propias). */
  readonly #styleVersion = signal(0);
  #markers = new Map<string, { marker: Marker; key: string }>();
  #fitted = false;
  #hydrantEvents = false;
  #styledDark: boolean | null = null;
  #maplibre: typeof import('maplibre-gl') | null = null;

  constructor() {
    afterNextRender(() => void this.#init());
    inject(DestroyRef).onDestroy(() => this.#map()?.remove());

    // Cambiar de modo cambia el estilo; los marcadores son HTML y no se pierden. La capa de grifos sí: se vuelve a poner
    // con los colores del modo nuevo. Al abrir, el mapa ya trae el estilo de su modo.
    effect(() => {
      const map = this.#map();
      const dark = this.$dark();
      if (!map || dark === this.#styledDark) return;
      this.#styledDark = dark;
      void this.#style(dark).then((style) => {
        map.once('style.load', () => this.#styleVersion.update((version) => version + 1));
        map.setStyle(style, { diff: false });
      });
    });
    effect(() => {
      const map = this.#map();
      const hydrants = this.$hydrants();
      this.#styleVersion();
      if (map) void this.#syncHydrants(map, hydrants);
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
        style: await this.#style((this.#styledDark = this.$dark())),
        center: [center.lng, center.lat],
        zoom: this.$zoom(),
        attributionControl: { compact: true },
      });
      map.addControl(new this.#maplibre.NavigationControl({ showCompass: false }), 'top-right');
      map.on('load', () => this.#map.set(map));
      map.on('click', (event) => {
        if (this.$pickable()) this.$pick.emit({ lat: Number(event.lngLat.lat.toFixed(6)), lng: Number(event.lngLat.lng.toFixed(6)) });
      });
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

  /**
   * Los grifos van como capa GeoJSON (no como botones): con miles de puntos el mapa sigue fluido. Cada estado es una
   * imagen con su forma y los colores del modo; al cambiar de modo se vuelven a dibujar. No cuentan para el encuadre.
   */
  async #syncHydrants(map: MaplibreMap, hydrants: readonly MapHydrant[]) {
    try {
      await this.#applyHydrants(map, hydrants);
    } catch {
      // Mientras carga otro estilo (cambio de modo) no se puede tocar: se reintenta cuando el mapa queda quieto.
      map.once('idle', () => void this.#syncHydrants(map, this.$hydrants()));
    }
  }

  async #applyHydrants(map: MaplibreMap, hydrants: readonly MapHydrant[]) {
    const data: GeoJSON.FeatureCollection = {
      type: 'FeatureCollection',
      features: hydrants.map((hydrant) => ({
        type: 'Feature',
        id: hydrant.id,
        geometry: { type: 'Point', coordinates: [hydrant.point.lng, hydrant.point.lat] },
        properties: { id: hydrant.id, code: hydrant.code, image: `hydrant-${hydrant.status}`, highlighted: !!hydrant.highlighted },
      })),
    };
    const existing = map.getSource(HYDRANT_SOURCE) as GeoJSONSource | undefined;
    if (existing) {
      existing.setData(data);
      return;
    }
    if (!hydrants.length) return;
    await this.#hydrantImages(map);
    if (map.getSource(HYDRANT_SOURCE)) return (map.getSource(HYDRANT_SOURCE) as GeoJSONSource).setData(data);
    map.addSource(HYDRANT_SOURCE, { type: 'geojson', data });
    const styles = getComputedStyle(this.#host.nativeElement);
    map.addLayer({
      id: HYDRANT_SOURCE,
      type: 'symbol',
      source: HYDRANT_SOURCE,
      layout: {
        'icon-image': ['get', 'image'],
        // El zoom solo puede ir arriba del todo: los destacados (cercanos) son más grandes a cualquier zoom.
        'icon-size': ['interpolate', ['linear'], ['zoom'], 12, ['case', ['get', 'highlighted'], 1, 0.6], 15, ['case', ['get', 'highlighted'], 1.35, 1]],
        'icon-allow-overlap': true,
        'symbol-sort-key': ['case', ['get', 'highlighted'], 1, 0],
        'text-field': ['step', ['zoom'], ['case', ['get', 'highlighted'], ['get', 'code'], ''], HYDRANT_CODE_ZOOM, ['get', 'code']],
        'text-font': ['Noto Sans Medium'],
        'text-size': 12,
        'text-offset': [0, 1.3],
        'text-anchor': 'top',
        'text-optional': true,
      },
      paint: {
        'text-color': styles.getPropertyValue('--foreground').trim() || '#161616',
        'text-halo-color': styles.getPropertyValue('--card').trim() || '#FFFFFF',
        'text-halo-width': 1.5,
      },
    });
    if (this.#hydrantEvents) return;
    // Los eventos son del mapa y no de la capa: sobreviven al cambio de estilo y se registran una vez.
    this.#hydrantEvents = true;
    map.on('click', HYDRANT_SOURCE, (event) => {
      const id = event.features?.[0]?.properties?.['id'];
      if (typeof id === 'string') this.$hydrantClick.emit(id);
    });
    map.on('mouseenter', HYDRANT_SOURCE, () => (map.getCanvas().style.cursor = 'pointer'));
    map.on('mouseleave', HYDRANT_SOURCE, () => (map.getCanvas().style.cursor = ''));
  }

  /** Una imagen por estado con los colores del modo actual (las variables de los tokens, ya resueltas). */
  async #hydrantImages(map: MaplibreMap) {
    const styles = getComputedStyle(this.#host.nativeElement);
    const color = (token: string) => styles.getPropertyValue(`--${token}`).trim() || '#808080';
    await Promise.all(
      HYDRANT_STATUSES.map(async (status) => {
        const name = `hydrant-${status}`;
        if (map.hasImage(name)) map.removeImage(name);
        const image = new Image(44, 44);
        image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(hydrantSvg(status, color, 44))}`;
        await image.decode();
        if (!map.hasImage(name)) map.addImage(name, image, { pixelRatio: 2 });
      }),
    );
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
      const marker = new this.#maplibre!.Marker({ element, anchor: data.kind === 'incident' || data.kind === 'pin' ? 'center' : 'bottom' }).setLngLat([data.point.lng, data.point.lat]).addTo(map);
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
