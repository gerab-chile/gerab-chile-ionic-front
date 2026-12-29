import { afterNextRender, booleanAttribute, ChangeDetectionStrategy, Component, DestroyRef, effect, ElementRef, inject, input, output, signal, viewChild } from '@angular/core';
import type { GeoJSONSource, Map as MaplibreMap, Marker, StyleSpecification } from 'maplibre-gl';
import { cx } from 'src/app/shared/utils/classnames';
import { AED_SHAPES, AED_STATE_TEXT, AedMarkComponent, FullscreenDirective, FullscreenToggleComponent, AedMarkState, aedSvg, HYDRANT_SHAPES, HYDRANT_STATUS_TEXT, HydrantMarkComponent, HydrantMarkStatus, hydrantSvg, TACTICAL_SHAPES, TacticalSymbol, tacticalSvg } from '../../atoms';
import { buildVectorContext, MapBounds, MapContextLevel, MapVectorContext } from './map-context';

export type MapPoint = Readonly<{ lat: number; lng: number }>;
export type MapMarkerKind = 'incident' | 'station' | 'vehicle' | 'pin' | 'victim';
/** Los colores del triage START (contrato 68): siempre con su nombre en `title` o `label`, nunca solo el color. */
export type MapTriageTone = 'triage-red' | 'triage-yellow' | 'triage-green' | 'triage-black';
/** Color del marcador: alarma (emergencia o carro en el lugar), en ruta, disponible, inactivo. */
export type MapMarkerTone = 'alarm' | 'warning' | 'success' | 'inactive' | 'neutral' | 'info' | MapTriageTone;
/** `dimmed`: atenuado (una víctima ya trasladada); el estado va también en `title`. */
export type MapMarker = Readonly<{ id: string; kind: MapMarkerKind; point: MapPoint; label: string; title: string; tone: MapMarkerTone; selected?: boolean; dimmed?: boolean }>;
/** Grifo del catastro (contrato 20): `highlighted` para los cercanos a la emergencia, más grandes y siempre con su código. */
export type MapHydrant = Readonly<{ id: string; point: MapPoint; code: string; status: HydrantMarkStatus; highlighted?: boolean }>;
/** Desfibrilador (contrato 31): `name` se lee al acercar; `highlighted` para los cercanos a la emergencia. */
export type MapAed = Readonly<{ id: string; point: MapPoint; name: string; state: AedMarkState; highlighted?: boolean }>;
/** Color de un área: el estado nunca va solo en el color, también en `label` y en la trama. */
export type MapAreaTone = 'success' | 'warning' | 'info' | 'inactive' | 'alarm' | 'accent' | MapTriageTone;
/**
 * Un área del mapa (los sectores de una búsqueda, contrato 24): el anillo exterior, su etiqueta («A1 · Cubierto»), el
 * color y si va rayada (`hatch`), para que el estado se lea sin depender del color.
 */
export type MapArea = Readonly<{ id: string; ring: readonly MapPoint[]; label: string; tone: MapAreaTone; hatch?: boolean; selected?: boolean }>;
/** Un recorrido (por dónde pasó un equipo de búsqueda, contrato 25): línea con su nombre en el extremo. */
export type MapTrack = Readonly<{ id: string; points: readonly MapPoint[]; tone: MapAreaTone }>;
export type MapShapeGeometry =
  | Readonly<{ type: 'Point'; point: MapPoint }>
  | Readonly<{ type: 'LineString'; points: readonly MapPoint[] }>
  | Readonly<{ type: 'Polygon'; ring: readonly MapPoint[] }>;
/**
 * Una marca del mapa táctico (contrato 32): un punto, una línea o un área, con la placa de su tipo (`symbol`) o una
 * letra en un círculo (`letter`, los lados A-D) y su texto. Las líneas `dashed` van punteadas y las áreas `hatch`,
 * rayadas: el tipo nunca se lee solo por el color.
 */
export type MapShape = Readonly<{
  id: string;
  geometry: MapShapeGeometry;
  symbol?: TacticalSymbol;
  letter?: string;
  label?: string;
  tone: MapAreaTone;
  dashed?: boolean;
  hatch?: boolean;
  selected?: boolean;
  /** Un área sin borde (las celdas del mapa de calor de una búsqueda, contrato 59). */
  noOutline?: boolean;
}>;

const HYDRANT_SOURCE = 'gerab-hydrants';
const AED_SOURCE = 'gerab-aeds';
const AED_STATES = Object.keys(AED_SHAPES) as AedMarkState[];
const AREA_SOURCE = 'gerab-areas';
const DRAFT_SOURCE = 'gerab-area-draft';
const TRACK_SOURCE = 'gerab-tracks';
const SHAPE_SOURCE = 'gerab-shapes';
const SHAPE_LAYERS = ['fill', 'hatch', 'line', 'dashed', 'letter', 'icon', 'letter-text'].map((part) => `${SHAPE_SOURCE}-${part}`);
const TACTICAL_SYMBOLS = Object.keys(TACTICAL_SHAPES) as TacticalSymbol[];
/** Desde este zoom se leen los textos de las marcas. */
const SHAPE_LABEL_ZOOM = 16;
const AREA_TONES: readonly MapAreaTone[] = ['success', 'warning', 'info', 'inactive', 'alarm', 'accent', 'triage-red', 'triage-yellow', 'triage-green', 'triage-black'];
/** La variable CSS de cada tono: los del triage son tokens de `@theme` (`--color-triage-red`), los demás del modo (`--success`). */
const toneVar = (tone: MapAreaTone) => (tone.startsWith('triage-') ? `color-${tone}` : tone);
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
  'triage-red': 'bg-triage-red text-triage-red-foreground',
  'triage-yellow': 'bg-triage-yellow text-triage-yellow-foreground',
  'triage-green': 'bg-triage-green text-triage-green-foreground',
  'triage-black': 'bg-triage-black text-triage-black-foreground',
};

const KINDS: Record<MapMarkerKind, string> = {
  incident: 'font-display text-card-title size-11 rounded-full border-3 border-card font-bold shadow-lg',
  station: 'text-caption min-h-8 rounded-lg px-2 font-bold shadow',
  vehicle: 'font-mono text-caption min-h-7 rounded-md px-1.5 shadow',
  /** El punto que se está marcando (un grifo nuevo): `pickable`. */
  pin: 'size-7 rounded-full border-4 border-card shadow-lg',
  /** Una víctima del triage (lámina VictimasMando): un punto de su color con borde, que se toca para abrirla. */
  victim: 'size-5 rounded-full border-2 border-foreground shadow',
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
  imports: [AedMarkComponent, FullscreenToggleComponent, HydrantMarkComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'relative block overflow-hidden bg-muted' },
  hostDirectives: [FullscreenDirective],
  template: `
    <!-- absolute! gana a .maplibregl-map { position: relative } del CSS de MapLibre. -->
    <div #canvas class="absolute! inset-0" role="region" [attr.aria-label]="$label()"></div>
    @if ($fullscreen() && !$problem()) {
      <app-fullscreen-toggle />
    }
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
    @if ($aeds().length && $hydrantLegend()) {
      <details class="bg-card text-card-foreground border-border text-caption group rounded-lg border shadow">
        <summary class="min-h-touch flex cursor-pointer list-none items-center gap-2 px-3 font-bold">
          <app-aed-mark state="OPEN" [size]="16" />
          DEA · {{ $aeds().length }}
        </summary>
        <ul class="flex flex-col gap-1.5 px-3 pb-3">
          @for (state of aedStates; track state) {
            <li class="flex items-center gap-2"><app-aed-mark [state]="state" [size]="16" />{{ aedText[state] }}</li>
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
  /**
   * El ícono «Ver mapa en pantalla completa» (en todos los mapas). Se apaga dentro de una hoja (la hoja no deja crecer al
   * mapa) y cuando quien lo envuelve pone sus propios controles encima y hace la pantalla completa con ellos.
   */
  readonly $fullscreen = input(true, { alias: 'fullscreen', transform: booleanAttribute });
  /** Punto al que se lleva el mapa (por ejemplo, la emergencia elegida). */
  readonly $focus = input<MapPoint | null>(null, { alias: 'focus' });
  readonly $markerClick = output<string>({ alias: 'markerClick' });
  /** Al abrir, encuadrar todos los marcadores. En false se queda en `center` y `zoom` (el mapa táctico). */
  readonly $fit = input<boolean>(true, { alias: 'fit' });
  /** Grifos del cuerpo: una capa del mapa (pueden ser miles), con la forma de su estado y el código al acercar. */
  readonly $hydrants = input<readonly MapHydrant[]>([], { alias: 'hydrants' });
  /** La leyenda de las formas, plegada en la esquina. */
  readonly $hydrantLegend = input<boolean>(true, { alias: 'hydrantLegend' });
  readonly $hydrantClick = output<string>({ alias: 'hydrantClick' });
  /** Desfibriladores (contrato 31): otra capa, encima de los grifos, con un corazón por estado y el nombre al acercar. */
  readonly $aeds = input<readonly MapAed[]>([], { alias: 'aeds' });
  readonly $aedClick = output<string>({ alias: 'aedClick' });
  /** Tocar el mapa marca un punto (`pick`), por ejemplo para ubicar un grifo. */
  readonly $pickable = input<boolean>(false, { alias: 'pickable' });
  readonly $pick = output<MapPoint>({ alias: 'pick' });
  /** Áreas (sectores de una búsqueda), debajo de los grifos y los marcadores. */
  readonly $areas = input<readonly MapArea[]>([], { alias: 'areas' });
  readonly $areaClick = output<string>({ alias: 'areaClick' });
  /** El área que se está dibujando con `pickable`: sus puntos unidos con una línea punteada. */
  readonly $draft = input<readonly MapPoint[]>([], { alias: 'draft' });
  /** Recorridos (los equipos de una búsqueda): debajo de los marcadores. */
  readonly $tracks = input<readonly MapTrack[]>([], { alias: 'tracks' });
  /** El borrador de `draft` se cierra (un área) o queda abierto (una línea). */
  readonly $draftClosed = input<boolean>(true, { alias: 'draftClosed' });
  /** Marcas del mapa táctico (contrato 32): encima de las áreas y los recorridos. */
  readonly $shapes = input<readonly MapShape[]>([], { alias: 'shapes' });
  readonly $shapeClick = output<string>({ alias: 'shapeClick' });

  protected readonly statuses = HYDRANT_STATUSES;
  protected readonly statusText = HYDRANT_STATUS_TEXT;
  protected readonly aedStates = AED_STATES;
  protected readonly aedText = AED_STATE_TEXT;

  protected readonly $problem = signal<string | null>(null);
  private readonly canvas = viewChild.required<ElementRef<HTMLDivElement>>('canvas');
  readonly #host = inject<ElementRef<HTMLElement>>(ElementRef);
  readonly #map = signal<MaplibreMap | null>(null);
  /** Sube cada vez que el estilo terminó de cargar (al cambiar de modo se borran las capas propias). */
  readonly #styleVersion = signal(0);
  #markers = new Map<string, { marker: Marker; key: string }>();
  #fitted = false;
  #hydrantEvents = false;
  #aedEvents = false;
  #areaEvents = false;
  #shapeEvents = false;
  #fittedAreas = false;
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
      const aeds = this.$aeds();
      this.#styleVersion();
      if (map) void this.#syncAeds(map, aeds);
    });
    effect(() => {
      const map = this.#map();
      const areas = this.$areas();
      const draft = this.$draft();
      this.$draftClosed();
      this.#styleVersion();
      if (map) this.#syncAreas(map, areas, draft);
    });
    effect(() => {
      const map = this.#map();
      const shapes = this.$shapes();
      this.#styleVersion();
      if (map) void this.#syncShapes(map, shapes);
    });
    effect(() => {
      const map = this.#map();
      const tracks = this.$tracks();
      this.#styleVersion();
      if (map) this.#syncTracks(map, tracks);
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

  /**
   * Los caminos, el agua y los lugares de una zona en vectores (contrato 27), para un esquema sin teselas. Encuadra la
   * zona sin animación, espera a que carguen sus teselas, junta lo que hay y vuelve a la vista de antes. null sin mapa.
   */
  async vectorContext(bounds: MapBounds, level: MapContextLevel = 1): Promise<MapVectorContext | null> {
    const map = this.#map();
    if (!map) return null;
    const view = { center: map.getCenter(), zoom: map.getZoom(), bearing: map.getBearing(), pitch: map.getPitch() };
    try {
      map.fitBounds([[bounds.minLng, bounds.minLat], [bounds.maxLng, bounds.maxLat]], { duration: 0, padding: 0, maxZoom: 15 });
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, 6000);
        map.once('idle', () => {
          clearTimeout(timer);
          resolve();
        });
      });
      const query = (sourceLayer: string) => map.querySourceFeatures('protomaps', { sourceLayer });
      return buildVectorContext({ roads: query('roads'), water: query('water'), places: query('places') }, bounds, level);
    } catch {
      return null;
    } finally {
      map.jumpTo(view);
    }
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
        // Mientras se marca un punto o se dibuja, tocar un área no la abre.
        if (!this.$pickable() && this.#shapeEvents) {
          const layers = SHAPE_LAYERS.filter((id) => map.getLayer(id));
          const hit = layers.length ? map.queryRenderedFeatures(event.point, { layers })[0] : undefined;
          const id = hit?.properties?.['id'];
          if (typeof id === 'string') return this.$shapeClick.emit(id);
        }
        if (!this.$pickable() && this.#areaEvents) {
          const hit = map.getLayer(`${AREA_SOURCE}-fill`) ? map.queryRenderedFeatures(event.point, { layers: [`${AREA_SOURCE}-fill`] })[0] : undefined;
          const id = hit?.properties?.['id'];
          if (typeof id === 'string') this.$areaClick.emit(id);
        }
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
    }, this.#firstLayer(map, [AED_SOURCE, ...SHAPE_LAYERS]));
    if (this.#hydrantEvents) return;
    // Los eventos son del mapa y no de la capa: sobreviven al cambio de estilo y se registran una vez.
    this.#hydrantEvents = true;
    map.on('click', HYDRANT_SOURCE, (event) => {
      // Marcando, el toque pone el punto (lo hace el clic general del mapa) y no abre la ficha.
      if (this.$pickable()) return;
      const id = event.features?.[0]?.properties?.['id'];
      if (typeof id === 'string') this.$hydrantClick.emit(id);
    });
    map.on('mouseenter', HYDRANT_SOURCE, () => (map.getCanvas().style.cursor = 'pointer'));
    map.on('mouseleave', HYDRANT_SOURCE, () => (map.getCanvas().style.cursor = ''));
  }

  /** Los DEA: como los grifos, una capa GeoJSON con una imagen por estado, encima de ellos. */
  async #syncAeds(map: MaplibreMap, aeds: readonly MapAed[]) {
    try {
      await this.#applyAeds(map, aeds);
    } catch {
      map.once('idle', () => void this.#syncAeds(map, this.$aeds()));
    }
  }

  async #applyAeds(map: MaplibreMap, aeds: readonly MapAed[]) {
    const data: GeoJSON.FeatureCollection = {
      type: 'FeatureCollection',
      features: aeds.map((aed) => ({
        type: 'Feature',
        id: aed.id,
        geometry: { type: 'Point', coordinates: [aed.point.lng, aed.point.lat] },
        properties: { id: aed.id, name: aed.name, image: `aed-${aed.state}`, highlighted: !!aed.highlighted },
      })),
    };
    const existing = map.getSource(AED_SOURCE) as GeoJSONSource | undefined;
    if (existing) {
      existing.setData(data);
      return;
    }
    if (!aeds.length) return;
    const styles = getComputedStyle(this.#host.nativeElement);
    const color = (token: string) => styles.getPropertyValue(`--${token}`).trim() || '#808080';
    await Promise.all(AED_STATES.map((state) => this.#image(map, `aed-${state}`, aedSvg(state, color, 44))));
    if (map.getSource(AED_SOURCE)) return (map.getSource(AED_SOURCE) as GeoJSONSource).setData(data);
    map.addSource(AED_SOURCE, { type: 'geojson', data });
    map.addLayer({
      id: AED_SOURCE,
      type: 'symbol',
      source: AED_SOURCE,
      layout: {
        'icon-image': ['get', 'image'],
        'icon-size': ['interpolate', ['linear'], ['zoom'], 12, ['case', ['get', 'highlighted'], 1, 0.6], 15, ['case', ['get', 'highlighted'], 1.35, 1]],
        'icon-allow-overlap': true,
        'symbol-sort-key': ['case', ['get', 'highlighted'], 1, 0],
        'text-field': ['step', ['zoom'], ['case', ['get', 'highlighted'], ['get', 'name'], ''], HYDRANT_CODE_ZOOM + 1, ['get', 'name']],
        'text-font': ['Noto Sans Medium'],
        'text-size': 12,
        'text-offset': [0, 1.3],
        'text-anchor': 'top',
        'text-optional': true,
      },
      paint: { 'text-color': color('foreground'), 'text-halo-color': color('card'), 'text-halo-width': 1.5 },
    }, this.#firstLayer(map, SHAPE_LAYERS));
    if (this.#aedEvents) return;
    this.#aedEvents = true;
    map.on('click', AED_SOURCE, (event) => {
      // Marcando, el toque pone el punto (lo hace el clic general del mapa) y no abre la ficha.
      if (this.$pickable()) return;
      const id = event.features?.[0]?.properties?.['id'];
      if (typeof id === 'string') this.$aedClick.emit(id);
    });
    map.on('mouseenter', AED_SOURCE, () => (map.getCanvas().style.cursor = 'pointer'));
    map.on('mouseleave', AED_SOURCE, () => (map.getCanvas().style.cursor = ''));
  }

  /** La primera capa de puntos (grifos, DEA o marcas): las áreas y los recorridos van debajo. */
  #pointsLayer(map: MaplibreMap): string | undefined {
    return this.#firstLayer(map, [HYDRANT_SOURCE, AED_SOURCE, ...SHAPE_LAYERS]);
  }

  #firstLayer(map: MaplibreMap, ids: readonly string[]): string | undefined {
    return ids.find((id) => map.getLayer(id));
  }

  /**
   * Las marcas del mapa táctico: áreas con relleno suave (y trama si van rayadas), líneas llenas o punteadas, la placa
   * de cada tipo (en el punto, a la mitad de la línea o al centro del área) con su texto, y las letras de los lados en
   * un círculo. Encima de todo lo demás.
   */
  async #syncShapes(map: MaplibreMap, shapes: readonly MapShape[]) {
    try {
      await this.#applyShapes(map, shapes);
    } catch {
      map.once('idle', () => void this.#syncShapes(map, this.$shapes()));
    }
  }

  async #applyShapes(map: MaplibreMap, shapes: readonly MapShape[]) {
    const features: GeoJSON.Feature[] = [];
    for (const shape of shapes) {
      const properties = { id: shape.id, tone: shape.tone, hatch: !!shape.hatch, dashed: !!shape.dashed, selected: !!shape.selected, noOutline: !!shape.noOutline };
      const geometry = shape.geometry;
      let anchor: [number, number];
      if (geometry.type === 'Point') {
        anchor = [geometry.point.lng, geometry.point.lat];
      } else if (geometry.type === 'LineString') {
        const coordinates = geometry.points.map((p) => [p.lng, p.lat]);
        features.push({ type: 'Feature', geometry: { type: 'LineString', coordinates }, properties });
        const middle = geometry.points[Math.floor((geometry.points.length - 1) / 2)];
        anchor = [middle.lng, middle.lat];
      } else {
        const coordinates = geometry.ring.map((p) => [p.lng, p.lat]);
        if (coordinates.length) coordinates.push(coordinates[0]);
        features.push({ type: 'Feature', geometry: { type: 'Polygon', coordinates: [coordinates] }, properties });
        anchor = centroid(geometry.ring);
      }
      features.push({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: anchor },
        properties: { ...properties, image: shape.symbol ? `tactical-${shape.symbol}` : '', letter: shape.letter ?? '', label: shape.label ?? '' },
      });
    }
    const data: GeoJSON.FeatureCollection = { type: 'FeatureCollection', features };
    const existing = map.getSource(SHAPE_SOURCE) as GeoJSONSource | undefined;
    if (existing) {
      existing.setData(data);
      return;
    }
    if (!shapes.length) return;
    const styles = getComputedStyle(this.#host.nativeElement);
    const color = (token: string) => styles.getPropertyValue(`--${token}`).trim() || '#808080';
    await Promise.all(TACTICAL_SYMBOLS.map((symbol) => this.#image(map, `tactical-${symbol}`, tacticalSvg(symbol, color, 44))));
    if (map.getSource(SHAPE_SOURCE)) return (map.getSource(SHAPE_SOURCE) as GeoJSONSource).setData(data);
    this.#hatchImage(map, color('foreground'));
    const toneColor = ['match', ['get', 'tone'], ...AREA_TONES.flatMap((tone) => [tone, color(toneVar(tone))]), color('info')] as unknown as string;
    const isPolygon = ['==', ['geometry-type'], 'Polygon'];
    const isLine = ['all', ['!=', ['geometry-type'], 'Point'], ['!', ['get', 'noOutline']]];
    map.addSource(SHAPE_SOURCE, { type: 'geojson', data });
    map.addLayer({ id: `${SHAPE_SOURCE}-fill`, type: 'fill', source: SHAPE_SOURCE, filter: isPolygon as never, paint: { 'fill-color': toneColor, 'fill-opacity': ['case', ['get', 'selected'], 0.4, 0.22] } });
    map.addLayer({ id: `${SHAPE_SOURCE}-hatch`, type: 'fill', source: SHAPE_SOURCE, filter: ['all', isPolygon, ['get', 'hatch']] as never, paint: { 'fill-pattern': 'gerab-hatch', 'fill-opacity': 0.45 } });
    const width = ['case', ['get', 'selected'], 6, 4] as unknown as number;
    map.addLayer({ id: `${SHAPE_SOURCE}-line`, type: 'line', source: SHAPE_SOURCE, filter: ['all', isLine, ['!', ['get', 'dashed']]] as never, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': toneColor, 'line-width': width } });
    map.addLayer({ id: `${SHAPE_SOURCE}-dashed`, type: 'line', source: SHAPE_SOURCE, filter: ['all', isLine, ['get', 'dashed']] as never, paint: { 'line-color': toneColor, 'line-width': width, 'line-dasharray': [1.5, 1.2] } });
    map.addLayer({
      id: `${SHAPE_SOURCE}-letter`,
      type: 'circle',
      source: SHAPE_SOURCE,
      filter: ['all', ['==', ['geometry-type'], 'Point'], ['!=', ['get', 'letter'], '']] as never,
      paint: { 'circle-radius': 15, 'circle-color': color('card'), 'circle-stroke-color': color('warning'), 'circle-stroke-width': 3 },
    });
    map.addLayer({
      id: `${SHAPE_SOURCE}-icon`,
      type: 'symbol',
      source: SHAPE_SOURCE,
      filter: ['==', ['geometry-type'], 'Point'] as never,
      layout: {
        'icon-image': ['get', 'image'],
        'icon-size': ['case', ['get', 'selected'], 1.7, 1.35],
        'icon-allow-overlap': true,
        // El texto se lee al acercar; si choca con otro, se oculta (la placa queda).
        'text-field': ['step', ['zoom'], '', SHAPE_LABEL_ZOOM, ['get', 'label']],
        'text-font': ['Noto Sans Medium'],
        'text-size': 13,
        'text-offset': [0, 1.6],
        'text-anchor': 'top',
        'text-optional': true,
      },
      paint: { 'text-color': color('foreground'), 'text-halo-color': color('card'), 'text-halo-width': 2 },
    });
    map.addLayer({
      id: `${SHAPE_SOURCE}-letter-text`,
      type: 'symbol',
      source: SHAPE_SOURCE,
      filter: ['all', ['==', ['geometry-type'], 'Point'], ['!=', ['get', 'letter'], '']] as never,
      layout: { 'text-field': ['get', 'letter'], 'text-font': ['Noto Sans Medium'], 'text-size': 16, 'text-allow-overlap': true, 'text-ignore-placement': true },
      paint: { 'text-color': color('foreground') },
    });
    if (this.#shapeEvents) return;
    this.#shapeEvents = true;
    for (const id of SHAPE_LAYERS) {
      map.on('mouseenter', id, () => {
        if (!this.$pickable()) map.getCanvas().style.cursor = 'pointer';
      });
      map.on('mouseleave', id, () => (map.getCanvas().style.cursor = ''));
    }
  }

  /** Una imagen SVG del mapa, vuelta a dibujar con los colores del modo actual. */
  async #image(map: MaplibreMap, name: string, svg: string) {
    if (map.hasImage(name)) map.removeImage(name);
    const image = new Image(44, 44);
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
    await image.decode();
    if (!map.hasImage(name)) map.addImage(name, image, { pixelRatio: 2 });
  }

  /**
   * Las áreas van como capa GeoJSON con relleno suave, borde y su etiqueta en el centro; las rayadas llevan una trama.
   * Van debajo de los grifos. El borrador (lo que se está dibujando) va encima, punteado.
   */
  #syncAreas(map: MaplibreMap, areas: readonly MapArea[], draft: readonly MapPoint[]) {
    try {
      this.#applyAreas(map, areas, draft);
    } catch {
      map.once('idle', () => this.#syncAreas(map, this.$areas(), this.$draft()));
    }
  }

  #applyAreas(map: MaplibreMap, areas: readonly MapArea[], draft: readonly MapPoint[]) {
    const ring = (points: readonly MapPoint[]) => {
      const coordinates = points.map((p) => [p.lng, p.lat]);
      if (coordinates.length) coordinates.push(coordinates[0]);
      return coordinates;
    };
    const data: GeoJSON.FeatureCollection = {
      type: 'FeatureCollection',
      features: areas.flatMap((area) => [
        {
          type: 'Feature' as const,
          id: area.id,
          geometry: { type: 'Polygon' as const, coordinates: [ring(area.ring)] },
          properties: { id: area.id, tone: area.tone, hatch: !!area.hatch, selected: !!area.selected },
        },
        {
          type: 'Feature' as const,
          geometry: { type: 'Point' as const, coordinates: centroid(area.ring) },
          properties: { id: area.id, label: area.label, tone: area.tone },
        },
      ]),
    };
    const draftData: GeoJSON.FeatureCollection = {
      type: 'FeatureCollection',
      features: [
        ...(draft.length > 1 ? [{ type: 'Feature' as const, geometry: { type: 'LineString' as const, coordinates: draft.length > 2 && this.$draftClosed() ? ring(draft) : draft.map((p) => [p.lng, p.lat]) }, properties: {} }] : []),
        ...draft.map((p) => ({ type: 'Feature' as const, geometry: { type: 'Point' as const, coordinates: [p.lng, p.lat] }, properties: {} })),
      ],
    };
    const existing = map.getSource(AREA_SOURCE) as GeoJSONSource | undefined;
    if (existing) {
      existing.setData(data);
      (map.getSource(DRAFT_SOURCE) as GeoJSONSource | undefined)?.setData(draftData);
      this.#fitAreas(map, areas);
      return;
    }
    if (!areas.length && !draft.length) return;
    const styles = getComputedStyle(this.#host.nativeElement);
    const color = (token: string) => styles.getPropertyValue(`--${token}`).trim() || '#808080';
    const toneColor = ['match', ['get', 'tone'], ...AREA_TONES.flatMap((tone) => [tone, color(toneVar(tone))]), color('info')] as unknown as string;
    this.#hatchImage(map, color('foreground'));
    const below = this.#pointsLayer(map);
    map.addSource(AREA_SOURCE, { type: 'geojson', data });
    map.addLayer({ id: `${AREA_SOURCE}-fill`, type: 'fill', source: AREA_SOURCE, filter: ['==', ['geometry-type'], 'Polygon'], paint: { 'fill-color': toneColor, 'fill-opacity': ['case', ['get', 'selected'], 0.35, 0.18] } }, below);
    map.addLayer({ id: `${AREA_SOURCE}-hatch`, type: 'fill', source: AREA_SOURCE, filter: ['all', ['==', ['geometry-type'], 'Polygon'], ['get', 'hatch']], paint: { 'fill-pattern': 'gerab-hatch', 'fill-opacity': 0.5 } }, below);
    map.addLayer({ id: `${AREA_SOURCE}-line`, type: 'line', source: AREA_SOURCE, filter: ['==', ['geometry-type'], 'Polygon'], paint: { 'line-color': toneColor, 'line-width': ['case', ['get', 'selected'], 4, 2] } }, below);
    map.addLayer({
      id: `${AREA_SOURCE}-label`,
      type: 'symbol',
      source: AREA_SOURCE,
      filter: ['==', ['geometry-type'], 'Point'],
      layout: { 'text-field': ['get', 'label'], 'text-font': ['Noto Sans Medium'], 'text-size': 13, 'text-allow-overlap': false },
      paint: { 'text-color': color('foreground'), 'text-halo-color': color('card'), 'text-halo-width': 2 },
    });
    map.addSource(DRAFT_SOURCE, { type: 'geojson', data: draftData });
    map.addLayer({ id: `${DRAFT_SOURCE}-line`, type: 'line', source: DRAFT_SOURCE, filter: ['==', ['geometry-type'], 'LineString'], paint: { 'line-color': color('accent'), 'line-width': 3, 'line-dasharray': [2, 1.5] } });
    map.addLayer({ id: `${DRAFT_SOURCE}-points`, type: 'circle', source: DRAFT_SOURCE, filter: ['==', ['geometry-type'], 'Point'], paint: { 'circle-radius': 6, 'circle-color': color('accent'), 'circle-stroke-color': color('card'), 'circle-stroke-width': 2 } });
    this.#fitAreas(map, areas);
    if (this.#areaEvents) return;
    this.#areaEvents = true;
    map.on('mouseenter', `${AREA_SOURCE}-fill`, () => {
      if (!this.$pickable()) map.getCanvas().style.cursor = 'pointer';
    });
    map.on('mouseleave', `${AREA_SOURCE}-fill`, () => (map.getCanvas().style.cursor = ''));
  }

  /** Los recorridos: una línea por equipo, con el color de su estado. */
  #syncTracks(map: MaplibreMap, tracks: readonly MapTrack[]) {
    try {
      const data: GeoJSON.FeatureCollection = {
        type: 'FeatureCollection',
        features: tracks
          .filter((track) => track.points.length > 1)
          .map((track) => ({ type: 'Feature' as const, geometry: { type: 'LineString' as const, coordinates: track.points.map((p) => [p.lng, p.lat]) }, properties: { id: track.id, tone: track.tone } })),
      };
      const existing = map.getSource(TRACK_SOURCE) as GeoJSONSource | undefined;
      if (existing) {
        existing.setData(data);
        return;
      }
      if (!data.features.length) return;
      const styles = getComputedStyle(this.#host.nativeElement);
      const color = (token: string) => styles.getPropertyValue(`--${token}`).trim() || '#808080';
      map.addSource(TRACK_SOURCE, { type: 'geojson', data });
      map.addLayer({
        id: TRACK_SOURCE,
        type: 'line',
        source: TRACK_SOURCE,
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': ['match', ['get', 'tone'], ...AREA_TONES.flatMap((tone) => [tone, color(toneVar(tone))]), color('info')] as unknown as string, 'line-width': 3, 'line-opacity': 0.8 },
      }, this.#pointsLayer(map));
    } catch {
      map.once('idle', () => this.#syncTracks(map, this.$tracks()));
    }
  }

  /** La primera vez que hay áreas, el mapa las encuadra todas. */
  #fitAreas(map: MaplibreMap, areas: readonly MapArea[]) {
    if (this.#fittedAreas || !areas.length) return;
    this.#fittedAreas = true;
    const bounds = new this.#maplibre!.LngLatBounds();
    for (const area of areas) for (const p of area.ring) bounds.extend([p.lng, p.lat]);
    map.fitBounds(bounds, { padding: 48, maxZoom: 16, duration: 0 });
  }

  /** Trama diagonal para las áreas rayadas, con el color del texto del modo. */
  #hatchImage(map: MaplibreMap, ink: string) {
    if (map.hasImage('gerab-hatch')) map.removeImage('gerab-hatch');
    const size = 16;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const context = canvas.getContext('2d')!;
    context.strokeStyle = ink;
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(0, size);
    context.lineTo(size, 0);
    context.moveTo(-size / 2, size / 2);
    context.lineTo(size / 2, -size / 2);
    context.moveTo(size / 2, size * 1.5);
    context.lineTo(size * 1.5, size / 2);
    context.stroke();
    map.addImage('gerab-hatch', context.getImageData(0, 0, size, size), { pixelRatio: 2 });
  }

  /** Una imagen por estado con los colores del modo actual (las variables de los tokens, ya resueltas). */
  async #hydrantImages(map: MaplibreMap) {
    const styles = getComputedStyle(this.#host.nativeElement);
    const color = (token: string) => styles.getPropertyValue(`--${token}`).trim() || '#808080';
    await Promise.all(HYDRANT_STATUSES.map((status) => this.#image(map, `hydrant-${status}`, hydrantSvg(status, color, 44))));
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
      const marker = new this.#maplibre!.Marker({ element, anchor: data.kind === 'incident' || data.kind === 'pin' || data.kind === 'victim' ? 'center' : 'bottom' }).setLngLat([data.point.lng, data.point.lat]).addTo(map);
      this.#markers.set(data.id, { marker, key });
    }
    // La primera vez que hay marcadores, el mapa se acomoda para mostrarlos todos.
    if (!this.#fitted && markers.length && this.$fit()) {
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
      data.dimmed ? 'opacity-40' : '',
    );
    button.addEventListener('click', (event) => {
      event.stopPropagation();
      // Marcando (lados A-D, una zona…): tocar la emergencia o un carro pone el punto justo ahí, sin abrirlo.
      if (this.$pickable()) return this.$pick.emit({ lat: Number(data.point.lat.toFixed(6)), lng: Number(data.point.lng.toFixed(6)) });
      this.$markerClick.emit(data.id);
    });
    return button;
  }
}

/** Centro aproximado (promedio de los vértices) para la etiqueta del área. */
function centroid(ring: readonly MapPoint[]): [number, number] {
  if (!ring.length) return [0, 0];
  const sum = ring.reduce((acc, p) => [acc[0] + p.lng, acc[1] + p.lat], [0, 0]);
  return [sum[0] / ring.length, sum[1] / ring.length];
}
