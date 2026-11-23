import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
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
  WindBadgeComponent,
} from 'src/ui';
import {
  connectionShapes,
  fromGeoJson,
  GEOMETRY_LABELS,
  geometryFromPoints,
  geometryReady,
  TACTICAL_KIND_ORDER,
  TACTICAL_KINDS,
  TACTICAL_LAYERS,
  tacticalErrorText,
  tacticalSymbol,
  TacticalGeometryType,
  TacticalLayer,
  TacticalMap,
  TacticalMark,
  TacticalMarkDraft,
  TacticalMarkKind,
  TacticalWindInput,
  toMapShapes,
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
}>;

type Picking = Readonly<{ kind: TacticalMarkKind; type: TacticalGeometryType; points: readonly MapPoint[]; mark: TacticalMark | null }>;

const LAYERS_KEY = 'gerab-tactical-layers';
const ALL_LAYERS = TACTICAL_LAYERS.map((layer) => layer.key);
const PICK_TEXT: Record<TacticalGeometryType, string> = {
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
  imports: [ButtonComponent, ChoiceChipComponent, FieldComponent, FormSheetComponent, IconComponent, InputComponent, MapComponent, NoticeComponent, TacticalMarkComponent, TacticalMarkSheetComponent, WindBadgeComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'relative block overflow-hidden' },
  template: `
    <app-map
      class="absolute! inset-0"
      [tilesUrl]="tilesUrl"
      [dark]="$dark()"
      [center]="$center()"
      [zoom]="17"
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
      @for (layer of layers; track layer.key) {
        <button app-choice-chip class="shrink-0 shadow" [class.bg-card]="!$layers().has(layer.key)" [selected]="$layers().has(layer.key)" (click)="toggle(layer.key)">{{ layer.label }}</button>
      }
    </div>

    @if ($layers().has('WIND')) {
      @let wind = $map()?.wind;
      <button
        app-wind-badge
        class="absolute right-3 bottom-10"
        [fromDegrees]="wind?.fromDegrees ?? null"
        [text]="wind ? windText(wind) : 'Viento sin informar'"
        [detail]="wind ? (wind.reportedBy ? wind.reportedBy + ' · ' : '') + clock(wind.observedAt) : null"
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
          </p>
        </div>
        <div class="flex flex-wrap justify-end gap-2">
          <button app-button type="button" variant="text" (click)="cancelPick()">Cancelar</button>
          @if (picking.type !== 'Point') {
            <button app-button type="button" variant="outline" [disabled]="!picking.points.length" (click)="undoPoint()">
              <app-icon name="undo-2" [size]="20" />
              Deshacer
            </button>
            <button app-button type="button" [disabled]="!ready(picking)" (click)="finishPick()">
              <app-icon name="check" [size]="20" />
              Listo
            </button>
          }
        </div>
      </div>
    } @else if ($canEdit()) {
      <button app-button type="button" size="lg" class="absolute bottom-3 left-3 shadow-lg" (click)="$choosing.set(true)">
        <app-icon name="map-pin" [size]="22" />
        Marcar en el mapa
      </button>
    } @else if ($map()?.frozen) {
      <app-notice class="absolute bottom-3 left-3 max-w-md shadow" variant="info">La emergencia está cerrada: el mapa ya no cambia.</app-notice>
    }

    <app-form-sheet [open]="$choosing()" title="¿Qué quieres marcar?" (dismiss)="$choosing.set(false)">
      <ul class="flex flex-col gap-2">
        @for (kind of kindOrder; track kind) {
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
                  <button app-button type="button" [variant]="$first ? 'tonal' : 'outline'" [attr.aria-label]="kinds[kind].label + ': ' + geometryLabels[type]" (click)="startPick(kind, type)">{{ geometryLabels[type] }}</button>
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

    <app-tactical-mark-sheet [context]="$context()" [editable]="$canEdit()" [saving]="$saving()" [error]="$error()" (submitted)="save($event)" (remove)="remove($event)" (move)="move()" (dismiss)="closeMark()" />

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
        <button app-button type="button" [disabled]="!$windValid()" [loading]="$saving()" (click)="saveWind({ fromDegrees: $windFrom()!, speedKmh: +$windSpeed() })">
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
  readonly $label = input('Mapa táctico', { alias: 'label' });
  /** La emergencia (siempre a la vista) y los carros (capa Unidades). */
  readonly $markers = input<readonly MapMarker[]>([], { alias: 'markers' });
  readonly $hydrants = input<readonly MapHydrant[]>([], { alias: 'hydrants' });
  readonly $aeds = input<readonly MapAed[]>([], { alias: 'aeds' });
  /** Dónde está cada carro (por `vehicleId`), para la línea al grifo al que está conectado. */
  readonly $vehiclePoints = input<ReadonlyMap<string, MapPoint>>(new Map(), { alias: 'vehiclePoints' });
  /** Sin `writer` el mapa solo se mira (la tablet en ruta, quien no puede marcar). */
  readonly $writer = input<TacticalMapWriter | null>(null, { alias: 'writer' });
  readonly $markerClick = output<string>({ alias: 'markerClick' });
  readonly $hydrantClick = output<string>({ alias: 'hydrantClick' });
  readonly $aedClick = output<string>({ alias: 'aedClick' });

  protected readonly tilesUrl = environment.mapTilesUrl;
  protected readonly layers = TACTICAL_LAYERS;
  protected readonly kinds = TACTICAL_KINDS;
  protected readonly kindOrder = TACTICAL_KIND_ORDER;
  protected readonly geometryLabels = GEOMETRY_LABELS;
  protected readonly pickText = PICK_TEXT;
  protected readonly directions = WIND_DIRECTIONS;
  protected readonly windText = windText;
  protected readonly clock = clockTime;
  protected readonly ready = (picking: Picking) => geometryReady(picking.type, picking.points);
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
    const shapes = toMapShapes(map.marks, this.$layers(), this.$selectedId());
    if (!this.$layers().has('HYDRANTS')) return shapes;
    const hydrants = new Map(this.$hydrants().map((hydrant) => [hydrant.id, hydrant.point]));
    const connections = connectionShapes(
      map.connections,
      (connection) => this.$vehiclePoints().get(connection.vehicleId) ?? null,
      (connection) => (connection.hydrantId ? (hydrants.get(connection.hydrantId) ?? null) : null),
    );
    return [...connections, ...shapes];
  });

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

  protected startPick(kind: TacticalMarkKind, type: TacticalGeometryType) {
    this.$choosing.set(false);
    this.$error.set(null);
    // La capa de lo que se marca se enciende: si no, la marca nueva no se vería.
    if (!this.$layers().has(TACTICAL_KINDS[kind].layer)) this.toggle(TACTICAL_KINDS[kind].layer);
    this.$picking.set({ kind, type, points: [], mark: null });
  }

  protected pick(point: MapPoint) {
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
    if (!picking || !geometryReady(picking.type, picking.points)) return;
    this.$picking.set(null);
    this.$context.set({ kind: picking.kind, geometry: geometryFromPoints(picking.type, picking.points), mark: picking.mark });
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
    this.$picking.set({ kind: context.kind, type: context.geometry.type, points: [], mark: context.mark });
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
