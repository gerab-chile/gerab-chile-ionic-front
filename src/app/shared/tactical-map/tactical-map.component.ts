import type { MarkInfo } from 'src/app/shared/task-force/task-force';
import { booleanAttribute, ChangeDetectionStrategy, Component, computed, DestroyRef, inject, input, output, signal } from '@angular/core';
import { Observable } from 'rxjs';
import { ThemeService } from 'src/app/core/services/theme.service';
import { readApiError } from 'src/app/core/utils';
import { clockTime } from 'src/app/modules/dispatch/data-access/dispatch-labels';
import { environment } from 'src/environments/environment';
import {
  ButtonComponent,
  ChoiceChipComponent,
  ConfirmService,
  FieldComponent,
  FormSheetComponent,
  FullscreenDirective,
  FullscreenToggleComponent,
  IconComponent,
  InputComponent,
  MapAed,
  MapComponent,
  MapHydrant,
  MapMarker,
  MapPoint,
  MapShape,
  NoticeComponent,
  TacticalMarkComponent,
  SelectComponent,
  WindBadgeComponent,
} from 'src/ui';
import { AIR_KIND_LABELS, circleRing, liveDropZones, riskyMarkIds, Wildfire } from '../wildfire/wildfire';
import { preplanShapes, zoneShapes } from '../wildfire-prealert/wildfire-prealert';
import { Damage, damageShapes } from '../after-fire/after-fire';
import {
  connectionShapes,
  DrawableGeometryType,
  fromGeoJson,
  GEOMETRY_LABELS,
  geometryFromPoints,
  geometryReady,
  TACTICAL_KIND_ORDER,
  TACTICAL_KINDS,
  TACTICAL_LAYERS,
  tacticalErrorText,
  tacticalSymbol,
  TacticalGeometry,
  TacticalLayer,
  TacticalMap,
  TacticalMark,
  TacticalMarkDraft,
  TacticalMarkKind,
  TacticalWindInput,
  toMapShapes,
  WILDFIRE_KIND_ORDER,
  WILDFIRE_LAYERS,
  WIND_DIRECTIONS,
  windText,
} from './tactical-map';
import { TacticalMarkContext, TacticalMarkSheetComponent } from './tactical-mark-sheet.component';

/**
 * Cómo se guarda lo que se marca: la central y el oficial con la API (contrato 32) y la tablet por la cola sin señal.
 * Cada operación termina cuando quedó guardada (o encolada); un error se muestra en la hoja.
 */
export type TacticalMapWriter = Readonly<{
  save: (draft: TacticalMarkDraft) => Observable<unknown>;
  remove: (mark: TacticalMark) => Observable<unknown>;
  wind: (wind: TacticalWindInput | null) => Observable<unknown>;
  /** «Registrar descarga» de un medio aéreo (contrato 52). La tablet del carro no la tiene. */
  drop?: (airAssetId: string, point: MapPoint) => Observable<unknown>;
}>;

/** Lo que se está dibujando. El perímetro puede tener varios focos: `rings` son las áreas ya cerradas. */
type Picking = Readonly<{ kind: TacticalMarkKind; type: DrawableGeometryType; points: readonly MapPoint[]; rings: readonly (readonly MapPoint[])[]; mark: TacticalMark | null }>;

const LAYERS_KEY = 'gerab-tactical-layers';
const ALL_LAYERS = [...TACTICAL_LAYERS, ...WILDFIRE_LAYERS].map((layer) => layer.key);
const PICK_TEXT: Record<DrawableGeometryType, string> = {
  Point: 'Toca el mapa donde va la marca.',
  LineString: 'Toca el mapa punto por punto para trazar la línea. Mínimo 2.',
  Polygon: 'Toca el mapa punto por punto siguiendo el borde del área. Mínimo 3.',
};

/**
 * Mapa táctico de una emergencia (T-059, contrato 32; columna central de `tablet-comando-01`): la emergencia y los
 * carros, los grifos (con «G-114 · conectado B-2»), los DEA, los lados A-D, accesos y cortes, personas, fuentes de agua,
 * foco y riesgos, notas y el viento, cada capa con su chip. Con `writer` se marca: «Marcar en el mapa» → tipo → tocar el
 * mapa (un punto, una línea o un área) → texto y piso → guardar. Tocar una marca la abre para editarla, moverla o
 * quitarla. Cerrada la emergencia (`frozen`), solo se mira. Lo usan la central, el oficial y la tablet.
 */
@Component({
  selector: 'app-tactical-map',
  imports: [ButtonComponent, ChoiceChipComponent, FieldComponent, FormSheetComponent, FullscreenToggleComponent, IconComponent, InputComponent, MapComponent, NoticeComponent, SelectComponent, TacticalMarkComponent, TacticalMarkSheetComponent, WindBadgeComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: '@container relative block overflow-hidden' },
  hostDirectives: [FullscreenDirective],
  template: `
    <app-map
      class="absolute! inset-0"
      [fullscreen]="false"
      [tilesUrl]="tilesUrl"
      [dark]="$dark()"
      [center]="$center()"
      [focus]="$focus()"
      [zoom]="$active() ? 14 : 17"
      [fit]="false"
      [label]="$label()"
      [markers]="$markersShown()"
      [hydrants]="$hydrantsShown()"
      [aeds]="$aedsShown()"
      [hydrantLegend]="false"
      [shapes]="$shapes()"
      [pickable]="!!$picking()"
      [draft]="$picking()?.points ?? []"
      [draftClosed]="$picking()?.type === 'Polygon'"
      (shapeClick)="openMark($event)"
      (pick)="pick($event)"
      (markerClick)="$markerClick.emit($event)"
      (hydrantClick)="$hydrantClick.emit($event)"
      (aedClick)="$aedClick.emit($event)" />

    <!-- Las capas en una fila que se desliza (en el celular no caben todas). Al lado, los botones de zoom del mapa. -->
    <div class="absolute top-3 right-14 left-3 flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Capas del mapa">
      @for (layer of $layerList(); track layer.key) {
        <button app-choice-chip class="shrink-0 shadow" [class.bg-card]="!$layers().has(layer.key)" [selected]="$layers().has(layer.key)" (click)="toggle(layer.key)">{{ layer.label }}</button>
      }
    </div>

    @if ($fullscreenButton()) {
      <app-fullscreen-toggle />
    }

    @if ($layers().has('WIND')) {
      @let wind = $wind();
      <button
        app-wind-badge
        class="absolute right-3 bottom-20 @2xl:bottom-10"
        [fromDegrees]="wind?.fromDegrees ?? null"
        [text]="wind ? windText(wind) : 'Viento sin informar'"
        [detail]="wind ? wind.detail : null"
        [disabled]="!$canEdit()"
        [attr.aria-label]="(wind ? windText(wind) : 'Viento sin informar') + ($canEdit() ? '. Toca para informarlo' : '')"
        (click)="openWind()"></button>
    }

    @if ($picking(); as picking) {
      <div class="bg-card text-card-foreground border-border absolute inset-x-3 bottom-3 flex flex-col gap-3 rounded-2xl border p-4 shadow-lg md:right-auto md:max-w-md" role="status">
        <div class="flex items-center gap-3">
          @if (symbolOf(picking.kind); as symbol) {
            <app-tactical-mark [symbol]="symbol" />
          }
          <p class="text-body">
            <strong>{{ kinds[picking.kind].label }}.</strong>
            {{ pickText[picking.type] }}
            @if (picking.type !== 'Point') {
              <span class="text-muted-foreground"> · {{ picking.points.length }} {{ picking.points.length === 1 ? 'punto' : 'puntos' }}</span>
            }
            @if (picking.rings.length) {
              <span class="text-muted-foreground"> · {{ picking.rings.length }} {{ picking.rings.length === 1 ? 'foco listo' : 'focos listos' }}</span>
            }
          </p>
        </div>
        <div class="flex flex-wrap justify-end gap-2">
          <button app-button type="button" variant="text" (click)="cancelPick()">Cancelar</button>
          @if (picking.type !== 'Point') {
            <button app-button type="button" variant="outline" [disabled]="!picking.points.length" (click)="undoPoint()">
              <app-icon name="undo-2" [size]="20" />
              Deshacer
            </button>
            @if (picking.kind === 'PERIMETER') {
              <button app-button type="button" variant="outline" [disabled]="!ready(picking)" (click)="nextRing()">
                <app-icon name="plus" [size]="20" />
                Otro foco
              </button>
            }
            <button app-button type="button" [disabled]="!ready(picking) && !picking.rings.length" (click)="finishPick()">
              <app-icon name="check" [size]="20" />
              Listo
            </button>
          }
        </div>
      </div>
    } @else if ($dropping()) {
      <div class="bg-card text-card-foreground border-border absolute inset-x-3 bottom-3 flex flex-col gap-3 rounded-2xl border p-4 shadow-lg md:right-auto md:max-w-md" role="status">
        <p class="text-body"><strong>Descarga aérea.</strong> Toca el mapa donde cayó el agua.</p>
        <div class="flex justify-end">
          <button app-button type="button" variant="text" (click)="$dropping.set(false)">Cancelar</button>
        </div>
      </div>
    } @else if ($canEdit()) {
      <div class="absolute bottom-3 left-3 flex flex-wrap gap-2">
        <button app-button type="button" size="lg" class="shadow-lg" (click)="$choosing.set(true)">
          <app-icon name="map-pin" [size]="22" />
          Marcar en el mapa
        </button>
        @if ($activeAir().length && $writer()?.drop) {
          <button app-button type="button" size="lg" variant="tonal" class="shadow-lg" (click)="startDrop()">
            <app-icon name="plane" [size]="22" />
            Registrar descarga
          </button>
        }
      </div>
    } @else if ($map()?.frozen) {
      <app-notice class="absolute bottom-3 left-3 max-w-md shadow" variant="info">La emergencia está cerrada: el mapa ya no cambia.</app-notice>
    }

    <app-form-sheet [open]="$choosing()" title="¿Qué quieres marcar?" (dismiss)="$choosing.set(false)">
      <ul class="flex flex-col gap-2">
        @for (kind of $kindOrder(); track kind) {
          <li>
            <div class="border-border flex flex-col gap-2 rounded-xl border p-3">
              <div class="flex items-center gap-3">
                @if (symbolOf(kind); as symbol) {
                  <app-tactical-mark [symbol]="symbol" />
                } @else {
                  <span class="border-warning text-body flex size-8 shrink-0 items-center justify-center rounded-full border-3 font-bold" aria-hidden="true">A</span>
                }
                <div class="flex flex-col">
                  <span class="text-body font-bold">{{ kinds[kind].label }}</span>
                  <span class="text-caption text-muted-foreground">{{ kinds[kind].hint }}</span>
                </div>
              </div>
              <div class="flex flex-wrap gap-2">
                @for (type of kinds[kind].geometries; track type) {
                  <button app-button type="button" [variant]="$first ? 'tonal' : 'outline'" [attr.aria-label]="kinds[kind].label + ': ' + (kind === 'PERIMETER' && $perimeter() ? 'Actualizar' : geometryLabels[type])" (click)="startPick(kind, type)">{{ kind === 'PERIMETER' && $perimeter() ? 'Actualizar' : geometryLabels[type] }}</button>
                }
              </div>
            </div>
          </li>
        }
      </ul>
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$choosing.set(false)">Cancelar</button>
      </ng-container>
    </app-form-sheet>

    <app-tactical-mark-sheet [context]="$context()" [info]="$context()?.mark ? ($markInfo().get($context()!.mark!.id) ?? null) : null" (infoAction)="openInfo()" [alertLabel]="$context()?.mark ? ($communityAlerts().get($context()!.mark!.id) ?? null) : null" [canAlert]="$canAlert()" (alertAction)="openAlert()" [editable]="$canEdit()" [saving]="$saving()" [error]="$error()" [safetyZones]="$safetyZones()" (submitted)="save($event)" (remove)="remove($event)" (move)="move()" (dismiss)="closeMark()" />

    <app-form-sheet [open]="!!$dropPoint()" title="Registrar descarga" description="Queda una zona de no ingreso por unos minutos." (dismiss)="$dropPoint.set(null)">
      <app-field label="Medio aéreo" for="tactical-air-asset">
        <select app-select id="tactical-air-asset" (change)="$dropAsset.set($any($event.target).value)">
          @for (asset of $activeAir(); track asset.id) {
            <option [value]="asset.id" [selected]="$dropAsset() === asset.id">{{ airKind(asset.kind) }} {{ asset.callSign }}</option>
          }
        </select>
      </app-field>
      @if ($error(); as error) {
        <app-notice variant="critical">{{ error }}</app-notice>
      }
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$dropPoint.set(null)">Cancelar</button>
        <button app-button type="button" [loading]="$saving()" [disabled]="!$dropAsset()" (click)="saveDrop()">
          <app-icon name="check" [size]="20" />
          Registrar
        </button>
      </ng-container>
    </app-form-sheet>

    <app-form-sheet [open]="$windOpen()" title="Viento" description="De dónde viene, como lo dice la radio." (dismiss)="$windOpen.set(false)">
      <fieldset class="flex flex-col gap-2">
        <legend class="text-body mb-2 font-bold">Viene del</legend>
        <div class="flex flex-wrap gap-2">
          @for (direction of directions; track direction.degrees) {
            <button app-choice-chip [selected]="$windFrom() === direction.degrees" (click)="$windFrom.set(direction.degrees)">{{ direction.label }}</button>
          }
        </div>
      </fieldset>
      <app-field label="Velocidad (km/h)" for="tactical-wind-speed">
        <input app-input mono id="tactical-wind-speed" type="number" inputmode="numeric" min="0" max="200" [value]="$windSpeed()" (input)="$windSpeed.set($any($event.target).value)" />
      </app-field>
      @if ($active()) {
        <div class="grid grid-cols-3 gap-3">
          <app-field label="Ráfagas (km/h)" for="tactical-wind-gust">
            <input app-input mono id="tactical-wind-gust" type="number" inputmode="numeric" min="0" max="250" [value]="$windGust()" (input)="$windGust.set($any($event.target).value)" />
          </app-field>
          <app-field label="Temperatura (°C)" for="tactical-wind-temp">
            <input app-input mono id="tactical-wind-temp" type="number" inputmode="numeric" min="-20" max="60" [value]="$windTemp()" (input)="$windTemp.set($any($event.target).value)" />
          </app-field>
          <app-field label="Humedad (%)" for="tactical-wind-humidity">
            <input app-input mono id="tactical-wind-humidity" type="number" inputmode="numeric" min="0" max="100" [value]="$windHumidity()" (input)="$windHumidity.set($any($event.target).value)" />
          </app-field>
        </div>
        <p class="text-caption text-muted-foreground">El viento de terreno manda sobre el del servicio del clima por 30 minutos.</p>
      }
      @if ($error(); as error) {
        <app-notice variant="critical">{{ error }}</app-notice>
      }
      @if ($map()?.wind) {
        <button app-button type="button" variant="text" class="text-destructive self-start" (click)="saveWind(null)">
          <app-icon name="trash-2" [size]="20" />
          Quitar el viento
        </button>
      }
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$windOpen.set(false)">Cancelar</button>
        <button app-button type="button" [disabled]="!$windValid()" [loading]="$saving()" (click)="saveWind(windInput())">
          <app-icon name="check" [size]="20" />
          Guardar
        </button>
      </ng-container>
    </app-form-sheet>
  `,
})
export class TacticalMapComponent {
  readonly #theme = inject(ThemeService);
  readonly #confirm = inject(ConfirmService);

  readonly $map = input<TacticalMap | null>(null, { alias: 'map' });
  readonly $center = input.required<MapPoint>({ alias: 'center' });
  /** Contrato 58: lleva el mapa a un punto (la persona de «Ver en el mapa»). */
  readonly $focus = input<MapPoint | null>(null, { alias: 'focus' });
  readonly $label = input('Mapa táctico', { alias: 'label' });
  /** El ícono «Ver mapa en pantalla completa»: el mapa con sus capas y botones cubre la pantalla. */
  readonly $fullscreenButton = input(true, { alias: 'fullscreen', transform: booleanAttribute });
  /** La emergencia (siempre a la vista) y los carros (capa Unidades). */
  readonly $markers = input<readonly MapMarker[]>([], { alias: 'markers' });
  readonly $hydrants = input<readonly MapHydrant[]>([], { alias: 'hydrants' });
  readonly $aeds = input<readonly MapAed[]>([], { alias: 'aeds' });
  /** Dónde está cada carro (por `vehicleId`), para la línea al grifo al que está conectado. */
  readonly $vehiclePoints = input<ReadonlyMap<string, MapPoint>>(new Map(), { alias: 'vehiclePoints' });
  /** Sin `writer` el mapa solo se mira (la tablet en ruta, quien no puede marcar). */
  readonly $writer = input<TacticalMapWriter | null>(null, { alias: 'writer' });
  /** El modo forestal (contrato 52): capas, tipos, viento vigente, cono, zonas de no ingreso y lo que está en riesgo. */
  readonly $wildfire = input<Wildfire | null>(null, { alias: 'wildfire' });
  /** Contrato 56: el catastro de daños, capa «Daños». */
  readonly $damages = input<readonly Damage[]>([], { alias: 'damages' });
  /** Contrato 57: los voluntarios y sus rastros (ya armados con su estado), capa «Voluntarios». */
  readonly $responders = input<readonly MapShape[]>([], { alias: 'responders' });
  /** Una versión pasada del perímetro (línea de tiempo), dibujada aparte. */
  readonly $perimeterPreview = input<TacticalGeometry | null>(null, { alias: 'perimeterPreview' });
  /** Contrato 53: la ficha de las zonas que son de la fuerza de tarea (sectores y zona de espera). */
  readonly $markInfo = input<ReadonlyMap<string, MarkInfo>>(new Map(), { alias: 'markInfo' });
  /** «Abrir en la fuerza de tarea» desde la ficha de una zona: la pantalla decide adónde va. */
  readonly $markInfoAction = output<string>({ alias: 'markInfoAction' });
  /** Contrato 72: las zonas con aviso a la comunidad vigente (markId → «Aviso: Quédese adentro»), en su etiqueta. */
  readonly $communityAlerts = input<ReadonlyMap<string, string>>(new Map(), { alias: 'communityAlerts' });
  /** Quien mira puede avisar a la comunidad (la central o quien tiene el mando): la ficha de una zona lo ofrece. */
  readonly $canAlert = input(false, { alias: 'canAlert', transform: booleanAttribute });
  /** «Avisar a la comunidad» desde la ficha de una zona: la pantalla abre la hoja con esa zona. */
  readonly $communityAlert = output<string>({ alias: 'communityAlert' });
  readonly $markerClick = output<string>({ alias: 'markerClick' });
  readonly $hydrantClick = output<string>({ alias: 'hydrantClick' });
  readonly $aedClick = output<string>({ alias: 'aedClick' });

  protected readonly tilesUrl = environment.mapTilesUrl;
  protected readonly kinds = TACTICAL_KINDS;
  protected readonly airKind = (kind: keyof typeof AIR_KIND_LABELS) => AIR_KIND_LABELS[kind];
  protected readonly geometryLabels = GEOMETRY_LABELS;
  protected readonly pickText = PICK_TEXT;
  protected readonly directions = WIND_DIRECTIONS;
  protected readonly windText = windText;
  protected readonly clock = clockTime;
  protected readonly ready = (picking: Picking) => geometryReady(picking.type, picking.points);
  protected readonly $now = signal(Date.now());
  protected readonly $active = computed(() => !!this.$wildfire()?.mode.active);
  protected readonly $layerList = computed(() => {
    const layers = TACTICAL_LAYERS.filter((layer) => (layer.key !== 'INTERFACE' || !!this.$map()?.interfaceZones?.length) && (layer.key !== 'DAMAGES' || this.$damages().length > 0) && (layer.key !== 'RESPONDERS' || this.$responders().length > 0));
    return this.$active() ? [...layers, ...WILDFIRE_LAYERS] : layers;
  });
  protected readonly $kindOrder = computed(() => (this.$active() ? WILDFIRE_KIND_ORDER : TACTICAL_KIND_ORDER.filter((kind) => !TACTICAL_KINDS[kind].wildfire)));
  protected readonly $perimeter = computed(() => this.$map()?.marks.find((mark) => mark.kind === 'PERIMETER') ?? null);
  protected readonly $safetyZones = computed(() => (this.$map()?.marks ?? []).filter((mark) => mark.kind === 'SAFETY_ZONE').map((mark) => ({ id: mark.id, label: mark.label ?? 'Zona segura' })));
  protected readonly $activeAir = computed(() => (this.$wildfire()?.airAssets ?? []).filter((asset) => !asset.releasedAt));
  /** El viento que se muestra: con el modo forestal, el vigente (terreno o servicio del clima); si no, el de terreno. */
  protected readonly $wind = computed(() => {
    const effective = this.$active() ? this.$wildfire()?.weather.effective : null;
    if (effective) {
      const source = effective.source === 'FIELD' ? 'Terreno' : 'Servicio del clima';
      return { ...effective, detail: `${source} · ${clockTime(effective.observedAt)}` };
    }
    const wind = this.$map()?.wind;
    return wind ? { ...wind, detail: (wind.reportedBy ? wind.reportedBy + ' · ' : '') + clockTime(wind.observedAt) } : null;
  });
  protected readonly $dropping = signal(false);
  protected readonly $dropPoint = signal<MapPoint | null>(null);
  protected readonly $dropAsset = signal('');
  protected readonly $windGust = signal('');
  protected readonly $windTemp = signal('');
  protected readonly $windHumidity = signal('');
  protected readonly symbolOf = (kind: TacticalMarkKind) => tacticalSymbol(kind, 'POSSIBLE');

  protected readonly $dark = computed(() => this.#theme.$resolvedMode() === 'dark');
  protected readonly $canEdit = computed(() => !!this.$writer() && !!this.$map() && !this.$map()!.frozen);
  protected readonly $layers = signal<ReadonlySet<TacticalLayer>>(readLayers());
  protected readonly $choosing = signal(false);
  protected readonly $picking = signal<Picking | null>(null);
  protected readonly $context = signal<TacticalMarkContext | null>(null);
  protected readonly $selectedId = signal<string | null>(null);
  protected readonly $saving = signal(false);
  protected readonly $error = signal<string | null>(null);
  protected readonly $windOpen = signal(false);
  protected readonly $windFrom = signal<number | null>(null);
  protected readonly $windSpeed = signal('');
  protected readonly $windValid = computed(() => {
    const speed = Number(this.$windSpeed());
    return this.$windFrom() !== null && this.$windSpeed() !== '' && Number.isInteger(speed) && speed >= 0 && speed <= 200;
  });

  protected readonly $markersShown = computed(() => (this.$layers().has('UNITS') ? this.$markers() : this.$markers().filter((marker) => marker.kind === 'incident')));
  protected readonly $hydrantsShown = computed(() => (this.$layers().has('HYDRANTS') ? this.$hydrants() : []));
  protected readonly $aedsShown = computed(() => (this.$layers().has('AEDS') ? this.$aeds() : []));
  protected readonly $shapes = computed<MapShape[]>(() => {
    const map = this.$map();
    if (!map) return [];
    const wildfire = this.$active() ? this.$wildfire() : null;
    // Contrato 55: la zona de interfaz (rayada) y su pre-plan, debajo de las marcas de la emergencia.
    const zones = this.$layers().has('INTERFACE') ? (map.interfaceZones ?? []) : [];
    const interfaceShapes = [...zoneShapes(zones.map((zone) => ({ ...zone, area: zone.area as { type: string; coordinates: unknown } }))), ...zones.flatMap((zone) => preplanShapes(zone))];
    const damages = this.$layers().has('DAMAGES') ? damageShapes(this.$damages()) : [];
    const responders = this.$layers().has('RESPONDERS') ? this.$responders() : [];
    const shapes = [...interfaceShapes, ...damages, ...this.#wildfireShapes(wildfire), ...this.#withAlerts(toMapShapes(map.marks, this.$layers(), this.$selectedId(), riskyMarkIds(wildfire, this.$now()))), ...responders];
    // Los focos ya cerrados del perímetro que se está dibujando.
    (this.$picking()?.rings ?? []).forEach((ring, index) => shapes.push({ id: `draft-ring-${index}`, geometry: { type: 'Polygon', ring }, tone: 'accent', dashed: true }));
    if (!this.$layers().has('HYDRANTS')) return shapes;
    const hydrants = new Map(this.$hydrants().map((hydrant) => [hydrant.id, hydrant.point]));
    const connections = connectionShapes(
      map.connections,
      (connection) => this.$vehiclePoints().get(connection.vehicleId) ?? null,
      (connection) => (connection.hydrantId ? (hydrants.get(connection.hydrantId) ?? null) : null),
    );
    return [...connections, ...shapes];
  });

  constructor() {
    const timer = setInterval(() => this.$now.set(Date.now()), 30_000);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  /** Lo del modo forestal que no son marcas: el cono de avance, las zonas de no ingreso, las fuentes permanentes y la línea de tiempo. */
  #wildfireShapes(wildfire: Wildfire | null): MapShape[] {
    if (!wildfire) return [];
    const layers = this.$layers();
    const shapes: MapShape[] = [];
    if (layers.has('WIND'))
      for (const cone of wildfire.spreadCones) {
        const geometry = fromGeoJson(cone.geometry);
        if (geometry.type === 'Polygon') shapes.push({ id: `cone-${cone.fromMarkId}`, geometry, tone: 'warning', dashed: true, label: 'Avance según el viento · ayuda visual, no es una predicción' });
      }
    if (layers.has('AIR'))
      for (const zone of liveDropZones(wildfire, this.$now())) {
        const center = { lng: zone.point.coordinates[0], lat: zone.point.coordinates[1] };
        shapes.push({ id: `drop-${zone.id}`, geometry: { type: 'Polygon', ring: circleRing(center, zone.radiusM) }, tone: 'info', hatch: true, symbol: 'DROP_ZONE', label: `Descarga ${zone.callSign} · no ingresar hasta las ${clockTime(zone.until)}` });
      }
    if (layers.has('WATER'))
      for (const source of wildfire.waterSources)
        shapes.push({ id: `water-${source.id}`, geometry: { type: 'Point', point: { lng: source.point.coordinates[0], lat: source.point.coordinates[1] } }, tone: 'info', symbol: 'WATER_SOURCE', label: source.name });
    const preview = this.$perimeterPreview();
    if (preview && (preview.type === 'Polygon' || preview.type === 'MultiPolygon'))
      for (const [index, ring] of (preview.type === 'Polygon' ? [preview.ring] : preview.rings).entries())
        shapes.push({ id: `preview-${index}`, geometry: { type: 'Polygon', ring }, tone: 'inactive', dashed: true, label: index === 0 ? 'Perímetro anterior' : undefined });
    return shapes;
  }

  protected toggle(layer: TacticalLayer) {
    this.$layers.update((current) => {
      const next = new Set(current);
      if (!next.delete(layer)) next.add(layer);
      try {
        localStorage.setItem(LAYERS_KEY, JSON.stringify(ALL_LAYERS.filter((key) => !next.has(key))));
      } catch {
        // Sin almacenamiento: las capas vuelven a encenderse al abrir.
      }
      return next;
    });
  }

  protected startPick(kind: TacticalMarkKind, type: DrawableGeometryType) {
    this.$choosing.set(false);
    this.$error.set(null);
    // La capa de lo que se marca se enciende: si no, la marca nueva no se vería.
    if (!this.$layers().has(TACTICAL_KINDS[kind].layer)) this.toggle(TACTICAL_KINDS[kind].layer);
    // Hay un solo perímetro: se vuelve a dibujar el que está (queda su historia).
    const perimeter = kind === 'PERIMETER' ? this.$perimeter() : null;
    this.$picking.set({ kind, type, points: [], rings: [], mark: perimeter });
  }

  protected startDrop() {
    this.$error.set(null);
    if (!this.$layers().has('AIR')) this.toggle('AIR');
    this.$dropAsset.set(this.$activeAir()[0]?.id ?? '');
    this.$dropping.set(true);
  }

  protected saveDrop() {
    const point = this.$dropPoint();
    const drop = this.$writer()?.drop;
    if (!point || !drop || !this.$dropAsset()) return;
    this.#run(() => drop(this.$dropAsset(), point), () => this.$dropPoint.set(null));
  }

  protected windInput(): TacticalWindInput {
    const optional = (value: string) => (value.trim() === '' ? null : Number(value));
    return { fromDegrees: this.$windFrom()!, speedKmh: +this.$windSpeed(), gustKmh: optional(this.$windGust()), temperatureC: optional(this.$windTemp()), humidityPct: optional(this.$windHumidity()) };
  }

  /** El perímetro con varios focos: cierra el área que se dibuja y empieza otra. */
  protected nextRing() {
    this.$picking.update((picking) => (picking && geometryReady(picking.type, picking.points) ? { ...picking, rings: [...picking.rings, picking.points], points: [] } : picking));
  }

  protected pick(point: MapPoint) {
    if (this.$dropping()) {
      this.$dropping.set(false);
      this.$dropPoint.set(point);
      return;
    }
    const picking = this.$picking();
    if (!picking) return;
    const next = { ...picking, points: [...picking.points, point] };
    if (picking.type === 'Point') {
      this.$picking.set(null);
      this.$context.set({ kind: picking.kind, geometry: geometryFromPoints('Point', [point]), mark: picking.mark });
      return;
    }
    if (next.points.length <= 100) this.$picking.set(next);
  }

  protected undoPoint() {
    this.$picking.update((picking) => picking && { ...picking, points: picking.points.slice(0, -1) });
  }

  protected finishPick() {
    const picking = this.$picking();
    if (!picking) return;
    const rings = geometryReady(picking.type, picking.points) ? [...picking.rings, picking.points] : picking.rings;
    if (!rings.length && !geometryReady(picking.type, picking.points)) return;
    this.$picking.set(null);
    const geometry: TacticalGeometry = rings.length > 1 ? { type: 'MultiPolygon', rings } : geometryFromPoints(picking.type, rings[0] ?? picking.points);
    this.$context.set({ kind: picking.kind, geometry, mark: picking.mark });
  }

  protected cancelPick() {
    const picking = this.$picking();
    this.$picking.set(null);
    // Al cancelar un «Mover», vuelve a la ficha de la marca.
    if (picking?.mark) this.$context.set({ kind: picking.mark.kind, geometry: fromGeoJson(picking.mark.geometry), mark: picking.mark });
    else this.$selectedId.set(null);
  }

  protected openMark(id: string) {
    const mark = this.$map()?.marks.find((item) => item.id === id);
    if (!mark) return;
    this.$error.set(null);
    this.$selectedId.set(mark.id);
    this.$context.set({ kind: mark.kind, geometry: fromGeoJson(mark.geometry), mark });
  }

  /** La etiqueta de las zonas con aviso vigente suma «· Aviso: Quédese adentro» (el estado no va solo en el color). */
  #withAlerts(shapes: MapShape[]): MapShape[] {
    const alerts = this.$communityAlerts();
    if (!alerts.size) return shapes;
    return shapes.map((shape) => (shape.label && alerts.has(shape.id) ? { ...shape, label: `${shape.label} · ${alerts.get(shape.id)}` } : shape));
  }

  protected openAlert() {
    const id = this.$context()?.mark?.id;
    this.closeMark();
    if (id) this.$communityAlert.emit(id);
  }

  protected openInfo() {
    const id = this.$context()?.mark?.id;
    this.closeMark();
    if (id) this.$markInfoAction.emit(id);
  }

  protected closeMark() {
    this.$context.set(null);
    this.$selectedId.set(null);
    this.$error.set(null);
  }

  /** «Mover»: se vuelve a ubicar con la misma forma (un punto, una línea o un área). */
  protected move() {
    const context = this.$context();
    if (!context?.mark) return;
    this.$context.set(null);
    const type: DrawableGeometryType = context.geometry.type === 'MultiPolygon' ? 'Polygon' : context.geometry.type;
    this.$picking.set({ kind: context.kind, type, points: [], rings: [], mark: context.mark });
  }

  protected save(draft: TacticalMarkDraft) {
    this.#run((writer) => writer.save(draft), () => this.closeMark());
  }

  protected async remove(mark: TacticalMark) {
    const ok = await this.#confirm.ask({ title: 'Quitar la marca', message: `¿Quitar «${mark.label ?? TACTICAL_KINDS[mark.kind].label}» del mapa? Queda en la bitácora quién la quitó.`, confirmText: 'Quitar', destructive: true });
    if (ok) this.#run((writer) => writer.remove(mark), () => this.closeMark());
  }

  protected openWind() {
    if (!this.$canEdit()) return;
    const wind = this.$map()?.wind;
    this.$error.set(null);
    this.$windFrom.set(wind ? Math.round(wind.fromDegrees / 45) * 45 % 360 : null);
    this.$windSpeed.set(wind ? String(wind.speedKmh) : '');
    this.$windGust.set(wind?.gustKmh ? String(wind.gustKmh) : '');
    this.$windTemp.set(wind?.temperatureC !== null && wind?.temperatureC !== undefined ? String(wind.temperatureC) : '');
    this.$windHumidity.set(wind?.humidityPct !== null && wind?.humidityPct !== undefined ? String(wind.humidityPct) : '');
    this.$windOpen.set(true);
  }

  protected saveWind(wind: TacticalWindInput | null) {
    this.#run((writer) => writer.wind(wind), () => this.$windOpen.set(false));
  }

  #run(action: (writer: TacticalMapWriter) => Observable<unknown>, done: () => void) {
    const writer = this.$writer();
    if (!writer || this.$saving()) return;
    this.$saving.set(true);
    this.$error.set(null);
    action(writer).subscribe({
      complete: () => {
        this.$saving.set(false);
        done();
      },
      error: (error) => {
        this.$saving.set(false);
        const { status, code, details } = readApiError(error);
        this.$error.set(status === 0 ? 'No hay conexión. Revisa tu internet e inténtalo de nuevo.' : tacticalErrorText(code, details));
        // Otra persona la cambió: la hoja se recarga con la versión nueva para revisar y volver a guardar.
        if (code === 'STALE_TACTICAL_MARK' && details['mark']) {
          const mark = details['mark'] as TacticalMark;
          this.$context.set({ kind: mark.kind, geometry: fromGeoJson(mark.geometry), mark });
        }
      },
    });
  }
}

function readLayers(): ReadonlySet<TacticalLayer> {
  try {
    const hidden = JSON.parse(localStorage.getItem(LAYERS_KEY) ?? '[]') as string[];
    return new Set(ALL_LAYERS.filter((key) => !hidden.includes(key)));
  } catch {
    return new Set(ALL_LAYERS);
  }
}
