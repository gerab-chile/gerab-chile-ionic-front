import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { catchError, finalize, firstValueFrom, forkJoin, map, of } from 'rxjs';
import { AccessService, PREMISES_MANAGE } from 'src/app/core/permissions';
import { FilesService } from 'src/app/core/services/files';
import { RealtimeService } from 'src/app/core/services/realtime';
import { ThemeService } from 'src/app/core/services/theme.service';
import {
  errorCode,
  InterfaceZone,
  InterfaceZoneKind,
  InterfaceZoneSummary,
  populationText,
  prealertErrorText,
  preplanShapes,
  WildfirePrealertApi,
  ZONE_KIND_LABELS,
  zoneCountsText,
  zoneRings,
  zoneShapes,
} from 'src/app/shared/wildfire-prealert';
import { environment } from 'src/environments/environment';
import {
  ButtonComponent,
  ChipComponent,
  ConfirmService,
  EmptyStateComponent,
  FieldComponent,
  HeadingComponent,
  IconComponent,
  InputComponent,
  MapComponent,
  MapPoint,
  MapShape,
  NoticeComponent,
  SectionLabelComponent,
  SegmentedComponent,
  SegmentedOption,
  SelectComponent,
  ToastService,
  TplAdminMasterDetailComponent,
} from 'src/ui';

type Tool = 'AREA' | 'ACCESS' | 'GATE' | 'ROUTE' | 'MEETING';
interface Access { id: string; point: MapPoint; note: string; maxWeightTons: string }
interface Gate { id: string; point: MapPoint; keyHolder: string; phone: string; note: string }
interface Contact { id: string; name: string; role: string; phone: string }
interface Route { id: string; name: string; points: MapPoint[] }
interface Meeting { id: string; name: string; point: MapPoint }
interface Draft {
  id: string | null;
  version: number;
  name: string;
  kind: InterfaceZoneKind;
  communeId: number | null;
  homes: string;
  people: string;
  notes: string;
  /** El anillo dibujado (sin repetir el primer punto); null = se conserva el área que ya tenía. */
  ring: MapPoint[] | null;
  original: InterfaceZone['area'] | null;
  accesses: Access[];
  gates: Gate[];
  contacts: Contact[];
  routes: Route[];
  meetingPoints: Meeting[];
  waterSourceIds: string[];
  files: InterfaceZone['files'];
}

const FILE_TYPES = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
const FILE_MAX_BYTES = 20 * 1024 * 1024;
const MAX_ITEMS = 50;

/**
 * Administración › «Zonas de interfaz» (T-137 · contrato 55): la capa permanente del cuerpo donde el bosque toca las
 * casas. Cada zona con su área dibujada, tipo, población y pre-plan (accesos para carros pesados, portones con llave,
 * contactos, rutas de evacuación, puntos de encuentro, notas y archivos). Escriben `premises:manage` y
 * `tenant-settings:manage`; la central y el mando la ven en sus mapas. Se dibuja tocando el mapa con la herramienta
 * elegida.
 */
@Component({
  selector: 'app-interface-zones',
  imports: [
    ButtonComponent,
    ChipComponent,
    EmptyStateComponent,
    FieldComponent,
    HeadingComponent,
    IconComponent,
    InputComponent,
    MapComponent,
    NoticeComponent,
    SectionLabelComponent,
    SegmentedComponent,
    SelectComponent,
    TplAdminMasterDetailComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let draft = $draft();
    <app-tpl-admin-master-detail [detailOpen]="!!draft" (back)="close()">
      <h1 app-heading tplTitle>Zonas de interfaz @if ($active().length) {<span class="text-muted-foreground">· {{ $active().length }}</span>}</h1>
      @if ($canManage()) {
        <ng-container tplActions>
          <button app-button type="button" (click)="startNew()"><app-icon name="plus" [size]="18" />Nueva zona</button>
        </ng-container>
      }

      <div tplMaster class="flex flex-col gap-3">
        <app-map
          class="rounded-card border-border h-80 border @5xl:h-112"
          label="Mapa de las zonas de interfaz"
          [tilesUrl]="tilesUrl"
          [dark]="$dark()"
          [center]="$center()"
          [zoom]="14"
          [shapes]="$listShapes()"
          (shapeClick)="openFromMap($event)" />
        <app-segmented label="Mostrar" [options]="listOptions" [value]="$showArchived() ? 'archived' : 'active'" (valueChange)="$showArchived.set($event === 'archived')" />
        <ul class="bg-card border-border rounded-card material:border-0 material:shadow-xs flex flex-col border">
          @for (zone of $list(); track zone.id; let first = $first) {
            <li class="flex flex-wrap items-center gap-2 px-4 py-2" [class.border-t]="!first" [class.border-border]="!first">
              <button type="button" class="min-h-touch flex min-w-0 grow flex-col text-left" (click)="open(zone)">
                <b class="text-body">{{ zone.name }}</b>
                <span class="text-caption text-muted-foreground">{{ summary(zone) }}</span>
              </button>
              @if (!zone.watched) {
                <app-chip variant="warning"><app-icon name="triangle-alert" [size]="14" />Comuna sin vigilar</app-chip>
              }
              <app-chip>{{ kinds[zone.kind] }}</app-chip>
            </li>
          } @empty {
            <li class="px-4 py-3">
              @if ($showArchived()) {
                <p class="text-body text-muted-foreground">No hay zonas archivadas.</p>
              } @else {
                <app-empty-state
                  icon="house"
                  title="Sin zonas de interfaz"
                  description="Dibuja los sectores donde el bosque toca las casas: poblaciones, escuelas, hogares de ancianos. Un foco de calor cerca de una zona avisa a la central." />
              }
            </li>
          }
        </ul>
      </div>

      <div tplDetail class="flex flex-col gap-5">
        @if (draft) {
          <form class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); save()">
            <h2 app-heading level="card-title">{{ draft.id ? (editable() ? 'Editar zona' : draft.name) : 'Nueva zona de interfaz' }}</h2>
            @if ($archived()) {
              <app-notice variant="info" icon="archive">Zona archivada: no se ve en los mapas ni avisa focos.</app-notice>
            }
            <fieldset class="flex flex-col gap-4" [disabled]="!editable()">
              <app-field label="Nombre" for="zone-name" hint="Por ejemplo: Villa Los Pinos.">
                <input app-input id="zone-name" maxlength="120" autocomplete="off" enterkeyhint="next" [value]="draft.name" (input)="patch({ name: $any($event.target).value })" />
              </app-field>
              <app-segmented label="Tipo" [options]="kindOptions" [value]="draft.kind" (valueChange)="patch({ kind: $event })" />
              <app-field label="Comuna" for="zone-commune" [hint]="$communes().length ? null : 'Primero suma comunas en «Modo forestal» › «Prealerta».'">
                <select app-select id="zone-commune" [value]="draft.communeId ?? ''" (change)="patch({ communeId: +$any($event.target).value || null })">
                  <option value="">Elegir comuna…</option>
                  @for (commune of $communeOptions(); track commune.id) {
                    <option [value]="commune.id">{{ commune.name }}</option>
                  }
                </select>
              </app-field>
              <div class="grid grid-cols-2 gap-3">
                <app-field label="Viviendas (aprox.)" for="zone-homes">
                  <input app-input mono id="zone-homes" type="number" inputmode="numeric" min="0" [value]="draft.homes" (input)="patch({ homes: $any($event.target).value })" />
                </app-field>
                <app-field label="Personas (aprox.)" for="zone-people">
                  <input app-input mono id="zone-people" type="number" inputmode="numeric" min="0" [value]="draft.people" (input)="patch({ people: $any($event.target).value })" />
                </app-field>
              </div>

              <section class="flex flex-col gap-2" aria-labelledby="zone-draw">
                <app-section-label id="zone-draw">Dibujar en el mapa</app-section-label>
                <app-segmented label="Qué marcas al tocar el mapa" [options]="toolOptions" [value]="$tool()" (valueChange)="setTool($event)" />
                <app-map
                  class="rounded-card border-border h-80 border"
                  label="Dibuja la zona tocando el mapa"
                  [tilesUrl]="tilesUrl"
                  [dark]="$dark()"
                  [center]="$center()"
                  [zoom]="15"
                  [fit]="false"
                  [shapes]="$shapes()"
                  [draft]="$tool() === 'AREA' && draft.ring ? draft.ring : []"
                  [draftClosed]="true"
                  [pickable]="editable()"
                  (pick)="pick($event)" />
                <p class="text-body text-muted-foreground" role="status">{{ toolHint() }}</p>
                @if ($tool() === 'AREA') {
                  <p class="text-body">{{ areaText(draft) }}</p>
                  <div class="flex flex-wrap gap-2">
                    <button app-button type="button" variant="tonal" [disabled]="!draft.ring?.length" (click)="undoArea()"><app-icon name="undo-2" [size]="18" />Deshacer punto</button>
                    <button app-button type="button" variant="text" [disabled]="!draft.ring?.length && !draft.original" (click)="clearArea()">Dibujar de nuevo</button>
                  </div>
                }
                @if ($tool() === 'ROUTE' && $routeDraft().length) {
                  <div class="flex flex-wrap gap-2">
                    <button app-button type="button" variant="tonal" [disabled]="$routeDraft().length < 2" (click)="finishRoute()"><app-icon name="circle-check" [size]="18" />Terminar ruta ({{ $routeDraft().length }} puntos)</button>
                    <button app-button type="button" variant="text" (click)="$routeDraft.set([])">Descartar</button>
                  </div>
                }
              </section>

              @if (draft.accesses.length) {
                <section class="flex flex-col gap-2" aria-labelledby="zone-accesses">
                  <app-section-label id="zone-accesses">Accesos para carros pesados</app-section-label>
                  @for (access of draft.accesses; track access.id; let i = $index) {
                    <div class="bg-background rounded-tile grid grid-cols-[1fr_6rem_auto] items-end gap-2 p-2">
                      <app-field label="Nota" [for]="'acc-note-' + i"><input app-input [id]="'acc-note-' + i" maxlength="200" placeholder="Puente aguanta 12 t" [value]="access.note" (input)="setItem('accesses', i, { note: $any($event.target).value })" /></app-field>
                      <app-field label="Máx. (t)" [for]="'acc-t-' + i"><input app-input mono [id]="'acc-t-' + i" type="number" inputmode="decimal" min="0" [value]="access.maxWeightTons" (input)="setItem('accesses', i, { maxWeightTons: $any($event.target).value })" /></app-field>
                      <button app-button type="button" variant="text" [attr.aria-label]="'Quitar acceso ' + (i + 1)" (click)="removeItem('accesses', i)"><app-icon name="trash-2" [size]="18" /></button>
                    </div>
                  }
                </section>
              }
              @if (draft.gates.length) {
                <section class="flex flex-col gap-2" aria-labelledby="zone-gates">
                  <app-section-label id="zone-gates">Portones con llave</app-section-label>
                  @for (gate of draft.gates; track gate.id; let i = $index) {
                    <div class="bg-background rounded-tile grid grid-cols-2 items-end gap-2 p-2">
                      <app-field label="Quién tiene la llave" [for]="'gate-holder-' + i"><input app-input [id]="'gate-holder-' + i" maxlength="120" [value]="gate.keyHolder" (input)="setItem('gates', i, { keyHolder: $any($event.target).value })" /></app-field>
                      <app-field label="Teléfono" [for]="'gate-phone-' + i"><input app-input [id]="'gate-phone-' + i" type="tel" inputmode="tel" [value]="gate.phone" (input)="setItem('gates', i, { phone: $any($event.target).value })" /></app-field>
                      <app-field label="Nota" [for]="'gate-note-' + i"><input app-input [id]="'gate-note-' + i" maxlength="200" [value]="gate.note" (input)="setItem('gates', i, { note: $any($event.target).value })" /></app-field>
                      <button app-button type="button" variant="text" class="justify-self-start" (click)="removeItem('gates', i)"><app-icon name="trash-2" [size]="18" />Quitar portón</button>
                    </div>
                  }
                </section>
              }
              @if (draft.routes.length) {
                <section class="flex flex-col gap-2" aria-labelledby="zone-routes">
                  <app-section-label id="zone-routes">Rutas de evacuación</app-section-label>
                  @for (route of draft.routes; track route.id; let i = $index) {
                    <div class="bg-background rounded-tile grid grid-cols-[1fr_auto] items-end gap-2 p-2">
                      <app-field [label]="'Nombre · ' + route.points.length + ' puntos'" [for]="'route-name-' + i"><input app-input [id]="'route-name-' + i" maxlength="120" placeholder="Por Camino Los Robles" [value]="route.name" (input)="setItem('routes', i, { name: $any($event.target).value })" /></app-field>
                      <button app-button type="button" variant="text" [attr.aria-label]="'Quitar ruta ' + (i + 1)" (click)="removeItem('routes', i)"><app-icon name="trash-2" [size]="18" /></button>
                    </div>
                  }
                </section>
              }
              @if (draft.meetingPoints.length) {
                <section class="flex flex-col gap-2" aria-labelledby="zone-meetings">
                  <app-section-label id="zone-meetings">Puntos de encuentro</app-section-label>
                  @for (meeting of draft.meetingPoints; track meeting.id; let i = $index) {
                    <div class="bg-background rounded-tile grid grid-cols-[1fr_auto] items-end gap-2 p-2">
                      <app-field label="Nombre" [for]="'meet-name-' + i"><input app-input [id]="'meet-name-' + i" maxlength="120" placeholder="Cancha de la villa" [value]="meeting.name" (input)="setItem('meetingPoints', i, { name: $any($event.target).value })" /></app-field>
                      <button app-button type="button" variant="text" [attr.aria-label]="'Quitar punto de encuentro ' + (i + 1)" (click)="removeItem('meetingPoints', i)"><app-icon name="trash-2" [size]="18" /></button>
                    </div>
                  }
                </section>
              }

              <section class="flex flex-col gap-2" aria-labelledby="zone-contacts">
                <app-section-label id="zone-contacts">Contactos</app-section-label>
                @for (contact of draft.contacts; track contact.id; let i = $index) {
                  <div class="bg-background rounded-tile grid grid-cols-2 items-end gap-2 p-2">
                    <app-field label="Nombre" [for]="'contact-name-' + i"><input app-input [id]="'contact-name-' + i" maxlength="120" [value]="contact.name" (input)="setItem('contacts', i, { name: $any($event.target).value })" /></app-field>
                    <app-field label="Rol" [for]="'contact-role-' + i"><input app-input [id]="'contact-role-' + i" maxlength="80" placeholder="Junta de vecinos" [value]="contact.role" (input)="setItem('contacts', i, { role: $any($event.target).value })" /></app-field>
                    <app-field label="Teléfono" [for]="'contact-phone-' + i"><input app-input [id]="'contact-phone-' + i" type="tel" inputmode="tel" [value]="contact.phone" (input)="setItem('contacts', i, { phone: $any($event.target).value })" /></app-field>
                    <button app-button type="button" variant="text" class="justify-self-start" (click)="removeItem('contacts', i)"><app-icon name="trash-2" [size]="18" />Quitar</button>
                  </div>
                }
                <button app-button type="button" variant="tonal" class="self-start" [disabled]="draft.contacts.length >= maxItems" (click)="addContact()"><app-icon name="plus" [size]="18" />Agregar contacto</button>
              </section>

              <app-field label="Notas (opcional)" for="zone-notes">
                <textarea app-input id="zone-notes" rows="3" class="py-3" maxlength="2000" [value]="draft.notes" (input)="patch({ notes: $any($event.target).value })"></textarea>
              </app-field>
            </fieldset>

            @if (draft.id) {
              <section class="flex flex-col gap-2" aria-labelledby="zone-files">
                <app-section-label id="zone-files">Planos y fotos</app-section-label>
                @for (file of draft.files; track file.fileId) {
                  <button app-button type="button" variant="text" class="justify-start" (click)="openFile(file)"><app-icon name="file-text" [size]="18" />{{ file.name }}</button>
                }
                @if (editable()) {
                  <label app-button variant="tonal" class="self-start" [attr.aria-disabled]="$uploading()">
                    <app-icon name="upload" [size]="18" />{{ $uploading() ? 'Subiendo…' : 'Subir PDF o imagen' }}
                    <input type="file" class="sr-only" accept="application/pdf,image/jpeg,image/png,image/webp" [disabled]="$uploading()" (change)="upload($any($event.target))" />
                  </label>
                }
              </section>
            }

            @if ($error(); as error) {
              <app-notice variant="warning">{{ error }}</app-notice>
            }
            <div class="flex flex-wrap gap-2">
              @if (editable()) {
                <button app-button type="submit" [loading]="$busy() === 'save'"><app-icon name="save" [size]="18" />Guardar zona</button>
              }
              @if (draft.id && $canManage()) {
                <button app-button type="button" variant="outline" [loading]="$busy() === 'archive'" (click)="archive()">{{ $archived() ? 'Restaurar' : 'Archivar' }}</button>
              }
              <button app-button type="button" variant="text" (click)="close()">Cerrar</button>
            </div>
          </form>
        }
      </div>
    </app-tpl-admin-master-detail>
  `,
})
export class InterfaceZonesComponent {
  readonly #api = inject(WildfirePrealertApi);
  readonly #toast = inject(ToastService);
  readonly #confirm = inject(ConfirmService);
  readonly #files = inject(FilesService);
  readonly #theme = inject(ThemeService);
  readonly #access = inject(AccessService);

  readonly tilesUrl = environment.mapTilesUrl;
  readonly kinds = ZONE_KIND_LABELS;
  readonly maxItems = MAX_ITEMS;
  readonly kindOptions: SegmentedOption<InterfaceZoneKind>[] = (Object.keys(ZONE_KIND_LABELS) as InterfaceZoneKind[]).map((value) => ({ value, label: ZONE_KIND_LABELS[value] }));
  readonly toolOptions: SegmentedOption<Tool>[] = [
    { value: 'AREA', label: 'Área' },
    { value: 'ACCESS', label: 'Acceso' },
    { value: 'GATE', label: 'Portón' },
    { value: 'ROUTE', label: 'Evacuación' },
    { value: 'MEETING', label: 'Encuentro' },
  ];
  readonly listOptions: SegmentedOption<'active' | 'archived'>[] = [
    { value: 'active', label: 'Vigentes' },
    { value: 'archived', label: 'Archivadas' },
  ];

  protected readonly $dark = computed(() => this.#theme.$resolvedMode() === 'dark');
  protected readonly $canManage = computed(() => this.#access.can(PREMISES_MANAGE));
  protected readonly $zones = signal<readonly InterfaceZoneSummary[]>([]);
  protected readonly $showArchived = signal(false);
  protected readonly $active = computed(() => this.$zones().filter((zone) => !zone.archived));
  protected readonly $list = computed(() => this.$zones().filter((zone) => zone.archived === this.$showArchived()));
  protected readonly $draft = signal<Draft | null>(null);
  protected readonly $archived = signal(false);
  protected readonly $tool = signal<Tool>('AREA');
  protected readonly $routeDraft = signal<MapPoint[]>([]);
  protected readonly $busy = signal<'save' | 'archive' | null>(null);
  protected readonly $uploading = signal(false);
  protected readonly $error = signal<string | null>(null);
  /** Las comunas vigiladas (ajustes de la prealerta); sin permiso para leerlas, solo la de la zona abierta. */
  protected readonly $communes = toSignal(
    this.#api.settings().pipe(
      map((settings) => settings.communes.map((c) => ({ id: c.communeId, name: c.name }))),
      catchError(() => of([] as { id: number; name: string }[])),
    ),
    { initialValue: [] as { id: number; name: string }[] },
  );
  readonly #openCommune = signal<{ id: number; name: string } | null>(null);
  protected readonly $communeOptions = computed(() => {
    const list = this.$communes();
    const open = this.#openCommune();
    return open && !list.some((c) => c.id === open.id) ? [...list, open] : list;
  });

  protected readonly editable = computed(() => this.$canManage() && !this.$archived());

  protected readonly $center = computed<MapPoint>(() => {
    const draft = this.$draft();
    const ring = draft?.ring?.[0] ?? (draft?.original ? zoneRings(draft.original)[0]?.[0] : null);
    return ring ?? this.#firstZonePoint() ?? environment.mapDefaultCenter;
  });

  /** El mapa de la lista: todas las zonas vigentes; la abierta, destacada. */
  protected readonly $listShapes = computed<MapShape[]>(() => zoneShapes(this.$active(), this.$draft()?.id ?? null));

  protected readonly $shapes = computed<MapShape[]>(() => {
    const draft = this.$draft();
    const others = this.$active().filter((zone) => zone.id !== draft?.id);
    const shapes: MapShape[] = zoneShapes(others).map((shape) => ({ ...shape, tone: draft ? 'inactive' : shape.tone }));
    if (!draft) return shapes;
    if (draft.ring === null && draft.original) shapes.push(...zoneShapes([{ id: draft.id ?? 'new', name: draft.name || 'Zona', kind: draft.kind, area: draft.original }], draft.id));
    if (draft.ring && this.$tool() !== 'AREA' && draft.ring.length >= 3)
      shapes.push({ id: 'zone-draft', geometry: { type: 'Polygon', ring: [...draft.ring, draft.ring[0]] }, tone: 'warning', hatch: true, label: draft.name });
    shapes.push(
      ...preplanShapes({
        id: draft.id ?? 'new',
        accesses: draft.accesses.map((a) => ({ id: a.id, point: a.point, note: a.note || null, maxWeightTons: null })),
        gates: draft.gates.map((g) => ({ id: g.id, point: g.point, keyHolder: g.keyHolder || null, phone: null, note: null })),
        evacuationRoutes: draft.routes.map((r) => ({ id: r.id, name: r.name || null, line: { type: 'LineString', coordinates: r.points.map((p) => [p.lng, p.lat]) } })),
        meetingPoints: draft.meetingPoints.map((m) => ({ id: m.id, name: m.name || 'Punto de encuentro', point: m.point })),
      }),
    );
    const route = this.$routeDraft();
    if (route.length) shapes.push({ id: 'route-draft', geometry: route.length > 1 ? { type: 'LineString', points: route } : { type: 'Point', point: route[0] }, tone: 'accent', dashed: true });
    return shapes;
  });

  constructor() {
    this.#loadList();
    const realtime = inject(RealtimeService);
    realtime
      .watch({ rooms: () => [realtime.tenantRoom()], types: ['interface-zones.updated'], pollMs: 120_000 })
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.#loadList());
  }

  protected summary(zone: InterfaceZoneSummary): string {
    return [zone.communeName, populationText(zone), zoneCountsText(zone.counts)].filter(Boolean).join(' · ');
  }

  protected toolHint(): string {
    switch (this.$tool()) {
      case 'AREA':
        return 'Toca el mapa para marcar cada esquina del área. Se cierra sola.';
      case 'ACCESS':
        return 'Toca dónde entra un carro pesado.';
      case 'GATE':
        return 'Toca dónde hay un portón con llave.';
      case 'ROUTE':
        return 'Toca los puntos de la ruta de evacuación y aprieta «Terminar ruta».';
      default:
        return 'Toca el punto de encuentro.';
    }
  }

  protected areaText(draft: Draft): string {
    if (draft.ring === null) return draft.original ? 'El área ya está dibujada. «Dibujar de nuevo» para cambiarla.' : 'Toca el mapa para marcar el área.';
    if (draft.ring.length < 3) return `Faltan ${3 - draft.ring.length} ${3 - draft.ring.length === 1 ? 'punto' : 'puntos'} para cerrar el área.`;
    return `Área de ${draft.ring.length} puntos.`;
  }

  // ---------- Lista ----------
  #loadList() {
    // `archived: true` trae solo las archivadas: se piden las dos listas.
    forkJoin([this.#api.zones(), this.#api.zones({ archived: true }).pipe(catchError(() => of([])))]).subscribe({
      next: ([active, archived]) => this.$zones.set([...active, ...archived]),
      error: () => undefined,
    });
  }

  #firstZonePoint(): MapPoint | null {
    const zone = this.$active()[0];
    return zone ? (zoneRings(zone.area)[0]?.[0] ?? null) : null;
  }

  protected openFromMap(shapeId: string) {
    if (this.$draft()) return;
    const id = shapeId.startsWith('zone:') ? shapeId.split(':')[1] : null;
    const zone = id ? this.$zones().find((z) => z.id === id) : null;
    if (zone) this.open(zone);
  }

  protected startNew() {
    this.$archived.set(false);
    this.#openCommune.set(null);
    this.$error.set(null);
    this.$tool.set('AREA');
    this.$routeDraft.set([]);
    this.$draft.set({
      id: null,
      version: 0,
      name: '',
      kind: 'POPULATION',
      communeId: this.$communes().length === 1 ? this.$communes()[0].id : null,
      homes: '',
      people: '',
      notes: '',
      ring: [],
      original: null,
      accesses: [],
      gates: [],
      contacts: [],
      routes: [],
      meetingPoints: [],
      waterSourceIds: [],
      files: [],
    });
  }

  protected open(zone: InterfaceZoneSummary) {
    this.$error.set(null);
    this.#api.zone(zone.id).subscribe({
      next: (full) => this.#edit(full),
      error: (error: unknown) => this.#toast.show(prealertErrorText(error, 'No se pudo abrir la zona.'), 'error'),
    });
  }

  #edit(zone: InterfaceZone) {
    this.$archived.set(zone.archived);
    this.#openCommune.set({ id: zone.communeId, name: zone.communeName });
    this.$tool.set('AREA');
    this.$routeDraft.set([]);
    this.$draft.set({
      id: zone.id,
      version: zone.version,
      name: zone.name,
      kind: zone.kind,
      communeId: zone.communeId,
      homes: zone.homes?.toString() ?? '',
      people: zone.people?.toString() ?? '',
      notes: zone.notes ?? '',
      ring: null,
      original: zone.area,
      accesses: zone.accesses.map((a) => ({ id: a.id, point: a.point, note: a.note ?? '', maxWeightTons: a.maxWeightTons?.toString() ?? '' })),
      gates: zone.gates.map((g) => ({ id: g.id, point: g.point, keyHolder: g.keyHolder ?? '', phone: g.phone ?? '', note: g.note ?? '' })),
      contacts: zone.contacts.map((c) => ({ id: c.id, name: c.name, role: c.role ?? '', phone: c.phone ?? '' })),
      routes: zone.evacuationRoutes.map((r) => ({ id: r.id, name: r.name ?? '', points: r.line.coordinates.map(([lng, lat]) => ({ lat, lng })) })),
      meetingPoints: zone.meetingPoints.map((m) => ({ id: m.id, name: m.name, point: m.point })),
      waterSourceIds: [...zone.waterSourceIds],
      files: zone.files,
    });
  }

  protected close() {
    this.$draft.set(null);
    this.$routeDraft.set([]);
  }

  // ---------- Dibujo ----------
  protected patch(change: Partial<Draft>) {
    this.$draft.update((draft) => draft && { ...draft, ...change });
    this.$error.set(null);
  }

  protected setTool(tool: Tool) {
    if (this.$tool() === 'ROUTE' && this.$routeDraft().length >= 2) this.finishRoute();
    this.$routeDraft.set([]);
    this.$tool.set(tool);
  }

  protected pick(point: MapPoint) {
    const draft = this.$draft();
    if (!draft || !this.editable()) return;
    const id = crypto.randomUUID();
    const full = (list: readonly unknown[]) => {
      if (list.length < MAX_ITEMS) return false;
      this.#toast.show(`Hasta ${MAX_ITEMS} por zona.`, 'warning');
      return true;
    };
    switch (this.$tool()) {
      case 'AREA':
        return this.patch({ ring: [...(draft.ring ?? []), point] });
      case 'ACCESS':
        return full(draft.accesses) || this.patch({ accesses: [...draft.accesses, { id, point, note: '', maxWeightTons: '' }] });
      case 'GATE':
        return full(draft.gates) || this.patch({ gates: [...draft.gates, { id, point, keyHolder: '', phone: '', note: '' }] });
      case 'MEETING':
        return full(draft.meetingPoints) || this.patch({ meetingPoints: [...draft.meetingPoints, { id, name: '', point }] });
      case 'ROUTE':
        return this.$routeDraft.update((points) => [...points, point]);
    }
  }

  protected undoArea() {
    this.$draft.update((draft) => draft && { ...draft, ring: (draft.ring ?? []).slice(0, -1) });
  }

  protected clearArea() {
    this.patch({ ring: [] });
  }

  protected finishRoute() {
    const points = this.$routeDraft();
    const draft = this.$draft();
    if (!draft || points.length < 2) return;
    this.$routeDraft.set([]);
    this.patch({ routes: [...draft.routes, { id: crypto.randomUUID(), name: '', points }] });
  }

  protected addContact() {
    const draft = this.$draft();
    if (draft) this.patch({ contacts: [...draft.contacts, { id: crypto.randomUUID(), name: '', role: '', phone: '' }] });
  }

  protected setItem<K extends 'accesses' | 'gates' | 'contacts' | 'routes' | 'meetingPoints'>(key: K, index: number, change: Partial<Draft[K][number]>) {
    this.$draft.update((draft) => draft && { ...draft, [key]: (draft[key] as Draft[K][number][]).map((item, i) => (i === index ? { ...item, ...change } : item)) });
  }

  protected removeItem(key: 'accesses' | 'gates' | 'contacts' | 'routes' | 'meetingPoints', index: number) {
    this.$draft.update((draft) => draft && { ...draft, [key]: (draft[key] as unknown[]).filter((_, i) => i !== index) });
  }

  // ---------- Guardar ----------
  protected save() {
    const draft = this.$draft();
    if (!draft || this.$busy()) return;
    if (this.$tool() === 'ROUTE' && this.$routeDraft().length >= 2) this.finishRoute();
    const current = this.$draft()!;
    if (!current.name.trim()) return this.$error.set('Escribe el nombre de la zona.');
    if (!current.communeId) return this.$error.set('Elige la comuna.');
    if (current.ring !== null && current.ring.length < 3) return this.$error.set('Dibuja el área: toca el mapa en al menos 3 puntos.');
    if (current.contacts.some((c) => !c.name.trim())) return this.$error.set('Cada contacto necesita un nombre.');
    const area = current.ring !== null ? { type: 'Polygon' as const, coordinates: [[...current.ring, current.ring[0]].map((p) => [p.lng, p.lat])] } : current.original!;
    const count = (value: string) => (value.trim() === '' ? null : Math.max(0, Math.round(Number(value))));
    const body = {
      name: current.name.trim(),
      kind: current.kind,
      communeId: current.communeId,
      area,
      homes: count(current.homes),
      people: count(current.people),
      notes: current.notes.trim() || null,
      accesses: current.accesses.map((a) => ({ id: a.id, point: a.point, note: a.note.trim() || null, maxWeightTons: a.maxWeightTons.trim() ? Number(a.maxWeightTons.replace(',', '.')) : null })),
      gates: current.gates.map((g) => ({ id: g.id, point: g.point, keyHolder: g.keyHolder.trim() || null, phone: g.phone.trim() || null, note: g.note.trim() || null })),
      contacts: current.contacts.map((c) => ({ id: c.id, name: c.name.trim(), role: c.role.trim() || null, phone: c.phone.trim() || null })),
      evacuationRoutes: current.routes.map((r) => ({ id: r.id, name: r.name.trim() || null, line: { type: 'LineString' as const, coordinates: r.points.map((p) => [p.lng, p.lat]) } })),
      meetingPoints: current.meetingPoints.map((m) => ({ id: m.id, name: m.name.trim() || 'Punto de encuentro', point: m.point })),
      waterSourceIds: current.waterSourceIds,
    };
    this.$busy.set('save');
    const call = current.id ? this.#api.updateZone(current.id, { ...body, version: current.version }) : this.#api.createZone(body);
    call.pipe(finalize(() => this.$busy.set(null))).subscribe({
      next: (zone) => {
        this.#toast.show(current.id ? 'Zona guardada.' : `Zona «${zone.name}» creada. Ya se ve en los mapas.`, 'success');
        this.#edit(zone);
        this.#loadList();
      },
      error: (error: unknown) => {
        const text = prealertErrorText(error);
        const field = (error as { error?: { details?: { field?: string } } })?.error?.details?.field;
        this.$error.set(field ? `${text} (${field})` : text);
        if (errorCode(error) === 'STALE_INTERFACE_ZONE' && current.id) this.#api.zone(current.id).subscribe({ next: (zone) => this.#edit(zone) });
      },
    });
  }

  protected async archive() {
    const draft = this.$draft();
    if (!draft?.id || this.$busy()) return;
    const archiving = !this.$archived();
    if (archiving) {
      const ok = await this.#confirm.ask({ title: `Archivar «${draft.name}»`, message: 'Deja de verse en los mapas y los focos cercanos ya no avisan por ella. Se puede restaurar.', confirmText: 'Archivar', destructive: true });
      if (!ok) return;
    }
    this.$busy.set('archive');
    this.#api
      .archiveZone(draft.id, archiving)
      .pipe(finalize(() => this.$busy.set(null)))
      .subscribe({
        next: (zone) => {
          this.#toast.show(archiving ? 'Zona archivada.' : 'Zona restaurada.', 'success');
          this.#edit(zone);
          this.#loadList();
        },
        error: (error: unknown) => this.#toast.show(prealertErrorText(error), 'error'),
      });
  }

  // ---------- Archivos ----------
  async upload(input: HTMLInputElement) {
    const file = input.files?.[0];
    input.value = '';
    const draft = this.$draft();
    if (!file || !draft?.id) return;
    if (!FILE_TYPES.includes(file.type)) return this.#toast.show('Sube un PDF o una imagen JPEG, PNG o WEBP.', 'warning');
    if (file.size > FILE_MAX_BYTES) return this.#toast.show('El archivo pesa más de 20 MB.', 'warning');
    this.$uploading.set(true);
    try {
      const upload = await firstValueFrom(this.#api.startZoneFile(draft.id, { name: file.name.slice(0, 150), contentType: file.type, sizeBytes: file.size }));
      if (upload.uploadUrl) await this.#files.put(upload.uploadUrl, upload.uploadHeaders as Record<string, string>, file);
      const saved = await firstValueFrom(this.#api.confirmZoneFile(draft.id, upload.fileId));
      this.$draft.update((current) => current && { ...current, files: saved.files, version: saved.version });
      this.#toast.show(`«${file.name}» agregado a la zona.`, 'success');
    } catch (error) {
      this.#toast.show(prealertErrorText(error, 'No pudimos subir el archivo. Inténtalo de nuevo.'), 'error');
    } finally {
      this.$uploading.set(false);
    }
  }

  protected openFile(file: InterfaceZone['files'][number]) {
    const target = window.open('', '_blank');
    void this.#files.freshUrl(file.url, file.urlExpiresAt, file.fileId).then((url) => {
      if (url && target) target.location.href = url;
      else {
        target?.close();
        this.#toast.show('El archivo ya no está disponible.', 'warning');
      }
    });
  }
}
