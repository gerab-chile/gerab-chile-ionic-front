import { DamagesStore } from 'src/app/shared/after-fire';
import { ResponderPositionsStore } from 'src/app/shared/responder-positions';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { catchError, EMPTY, exhaustMap, merge, Subject } from 'rxjs';
import { RealtimeService } from 'src/app/core/services/realtime';
import { WhoamiService } from 'src/app/core/services/whoami';
import { VEHICLE_STATUS_LABELS } from 'src/app/modules/alerts/data-access';
import { AedsStore, nearbyAedIds, toMapAeds } from 'src/app/shared/aeds';
import { incidentTitle } from 'src/app/shared/drills';
import { HydrantsStore, nearbyIds, toMapHydrants } from 'src/app/shared/hydrants';
import { TacticalMapComponent, TacticalMapStore, TacticalMapWriter } from 'src/app/shared/tactical-map';
import { WildfireApi, WildfirePanelComponent, WildfireStore } from 'src/app/shared/wildfire';
import { CommunityAlertsApi, CommunityAlertsSheetComponent, CommunityAlertsStore } from 'src/app/shared/community-alerts';
import { firstValueFrom } from 'rxjs';
import { LOGISTICS_REJECTION_LABELS, LOGISTICS_WARNING_LABELS, LogisticsApi, LogisticsComponent, LogisticsEventInput, logisticsErrorText, logisticsPeople, logisticsSectors, LogisticsStore, logisticsVehicles } from 'src/app/shared/logistics';
import { taskForceMarkInfo, labelSectorAreas, rejectionCode, CENTRAL_EVENT_TYPES, TASK_FORCE_REJECTION_LABELS, TASK_FORCE_WARNING_LABELS, TaskForceApi, TaskForceComponent, TaskForceEventInput, taskForceErrorText, TaskForceStore } from 'src/app/shared/task-force';
import { tap } from 'rxjs';
import { ButtonComponent, CentralHeaderComponent, IconComponent, MapAed, MapHydrant, MapMarker, MapMarkerTone, MapPoint, NoticeComponent, SegmentedComponent, SegmentedOption, SKELETONS, ToastService } from 'src/ui';
import { DispatchBoardApi, IncidentDetail } from '../../data-access';

const TONE: Record<string, MapMarkerTone> = { ALERTED: 'warning', EN_ROUTE: 'warning', ON_SCENE: 'alarm', LEAVING_SCENE: 'neutral', IN_STATION: 'success', OUT_OF_SERVICE: 'inactive' };
const POLL_MS = 10_000;

/**
 * Mapa táctico de una emergencia en la central (T-059, contrato 32): se abre desde el detalle («Mapa táctico»). La
 * emergencia, los carros con su posición, grifos y DEA del cuerpo y las marcas compartidas con el viento. La central
 * marca igual que el oficial (`dispatch-center:operate`); lo ven al instante el oficial y las tablets.
 */
@Component({
  selector: 'app-central-tactical-map',
  imports: [...SKELETONS, ButtonComponent, CentralHeaderComponent, CommunityAlertsSheetComponent, IconComponent, NoticeComponent, SegmentedComponent, LogisticsComponent, TacticalMapComponent, TaskForceComponent, WildfirePanelComponent],
  providers: [CommunityAlertsApi, CommunityAlertsStore, HydrantsStore, AedsStore, TacticalMapStore, WildfireStore, TaskForceStore, LogisticsStore, DamagesStore, ResponderPositionsStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'bg-background text-foreground flex h-dvh flex-col' },
  template: `
    <app-central-header [tenantName]="$tenantName()" [crestUrl]="$crestUrl()" [subtitle]="$subtitle()" homeLink="/dispatch">
      <ng-container centralStatus>
        <button app-button type="button" variant="tonal" (click)="back()">
          <app-icon name="arrow-left" [size]="18" />
          Central
        </button>
      </ng-container>
    </app-central-header>
    <main class="flex min-h-0 flex-1 flex-col gap-4 p-4 lg:flex-row">
      @if ($incident(); as incident) {
        @if (incident.location; as location) {
          <app-tactical-map
            [damages]="damages.$items()"
            [responders]="responders.$shapes()"
            [focus]="responders.$focus()"
            class="rounded-card border-border min-h-96 flex-1 border"
            [label]="'Mapa táctico de la ' + title(incident)"
            [center]="location"
            [map]="$map()"
            [markers]="$markers()"
            [hydrants]="$hydrants()"
            [aeds]="$aeds()"
            [vehiclePoints]="$vehiclePoints()"
            [wildfire]="wildfire.$wildfire()"
            [perimeterPreview]="wildfire.$preview()"
            [writer]="writer"
            [markInfo]="$markInfo()"
            (markInfoAction)="selectPanel(aside, 'task-force')"
            [communityAlerts]="alerts.$byMark()"
            [canAlert]="$alertable()"
            (communityAlert)="$alertMarkId.set($event); $alertOpen.set(true)" />
          <!-- Contrato 52: el panel forestal al lado del mapa. Contrato 53: la fuerza de tarea, en la otra pestaña. -->
          <aside #aside class="bg-card border-border rounded-card flex shrink-0 flex-col gap-4 overflow-y-auto border p-4" [class]="$panel() === 'wildfire' ? 'lg:w-96' : 'lg:w-1/2'" [attr.aria-label]="$panel() === 'task-force' ? 'Fuerza de tarea' : $panel() === 'logistics' ? 'Logística' : 'Modo forestal'">
            <!-- Queda fijo arriba: con la fuerza de tarea o la logística largas, se cambia de panel sin volver a subir. -->
            <div class="bg-card sticky -top-4 z-10 -mx-4 -mt-4 px-4 pt-4 pb-2">
              <app-segmented label="Panel" [options]="panels" [value]="$panel()" (valueChange)="selectPanel(aside, $event)" />
            </div>
            @if ($panel() === 'task-force') {
              @if (taskForce.$taskForce(); as tf) {
                <app-task-force
                  layout="stacked"
                  [taskForce]="tf"
                  [incidentId]="incidentId()"
                  [fetchedAt]="taskForce.$fetchedAt()"
                  [now]="$now()"
                  [editable]="incident.status !== 'CLOSED'"
                  [central]="true"
                  [marks]="tactical.$map()?.marks ?? []"
                  [center]="incident.location"
                  [areaWriter]="writer"
                  [send]="sendTaskForce"
                  (checkIn)="checkIn($event)"
                  (unitPage)="unitPage($event.unitId, $event.open)" />
              } @else if (taskForce.$failed()) {
                <app-notice variant="critical">No pudimos abrir la fuerza de tarea. Revisa la conexión.</app-notice>
              } @else {
                <div role="status"><span class="sr-only">Cargando la fuerza de tarea…</span><app-skeleton size="3xl" shape="card" /></div>
              }
            } @else if ($panel() === 'logistics') {
              @if (logistics.$logistics(); as lg) {
                <app-logistics
                  [logistics]="lg"
                  [incidentId]="incidentId()"
                  [now]="$now().getTime()"
                  [editable]="!lg.frozen"
                  [canAppoint]="true"
                  [send]="sendLogistics"
                  [vehicles]="$logisticsVehicles()"
                  [sectors]="$logisticsSectors()"
                  [people]="$logisticsPeople()"
                  [waterSources]="$waterSources()"
                  [center]="incident.location" />
              } @else if (logistics.$failed()) {
                <app-notice variant="critical">No pudimos abrir la logística. Revisa la conexión.</app-notice>
              } @else {
                <div role="status"><span class="sr-only">Cargando la logística…</span><app-skeleton size="3xl" shape="card" /></div>
              }
            } @else {
              <app-wildfire-panel editable />
            }
          </aside>
        } @else {
          <app-notice variant="info">Esta emergencia no tiene un punto en el mapa.</app-notice>
        }
      } @else if ($failed()) {
        <app-notice variant="critical">No pudimos abrir la emergencia. Revisa la conexión y vuelve a intentarlo.</app-notice>
      } @else {
        <div class="flex-1" role="status"><span class="sr-only">Cargando el mapa…</span><app-skeleton size="3xl" shape="card" /></div>
      }
    </main>
    <!-- T-151 · contrato 72: el aviso a los vecinos de una zona dibujada. -->
    <app-community-alerts-sheet [incidentId]="$alertOpen() ? incidentId() : null" [markId]="$alertMarkId()" [drill]="!!$incident()?.isDrill" (dismiss)="$alertOpen.set(false)" />
  `,
})
export class CentralTacticalMapComponent {
  readonly #router = inject(Router);
  readonly #api = inject(DispatchBoardApi);
  readonly #whoami = inject(WhoamiService);
  readonly #hydrants = inject(HydrantsStore);
  readonly #aedCatalog = inject(AedsStore);
  protected readonly tactical = inject(TacticalMapStore);
  protected readonly alerts = inject(CommunityAlertsStore);
  protected readonly $alertOpen = signal(false);
  protected readonly $alertMarkId = signal<string | null>(null);
  /** Se avisa mientras la emergencia sigue en curso: el cierre operativo termina los avisos. */
  protected readonly $alertable = computed(() => ['ACTIVE', 'CONTROLLED', 'WITHDRAWING'].includes(this.$incident()?.status ?? ''));
  protected readonly wildfire = inject(WildfireStore);
  readonly #wildfireApi = inject(WildfireApi);
  protected readonly taskForce = inject(TaskForceStore);
  readonly #taskForceApi = inject(TaskForceApi);
  readonly #toast = inject(ToastService);

  readonly incidentId = input.required<string>();
  /** Contrato 58: `?responder=` de «Ver en el mapa». */
  readonly responder = input<string>();
  /** `?view=task-force` abre la fuerza de tarea (desde «Mando en terreno» de la central). */
  readonly view = input<string | undefined>();

  protected readonly panels: SegmentedOption<'wildfire' | 'task-force' | 'logistics'>[] = [
    { value: 'wildfire', label: 'Modo forestal' },
    { value: 'task-force', label: 'Fuerza de tarea' },
    { value: 'logistics', label: 'Logística' },
  ];
  protected readonly $panel = signal<'wildfire' | 'task-force' | 'logistics'>('wildfire');
  protected readonly logistics = inject(LogisticsStore);
  readonly #logisticsApi = inject(LogisticsApi);
  protected readonly $logisticsVehicles = computed(() => logisticsVehicles(this.$incident()?.dispatches));
  protected readonly $logisticsSectors = computed(() => logisticsSectors(this.taskForce.$taskForce()?.sectors));
  protected readonly $logisticsPeople = computed(() => logisticsPeople(this.taskForce.$taskForce()?.people));
  protected readonly $waterSources = computed(() => (this.wildfire.$wildfire()?.waterSources ?? []).filter((source) => !source.archived).map((source) => ({ id: source.id, label: source.name })));
  protected readonly $now = signal(new Date());
  protected readonly $map = computed(() => labelSectorAreas(this.tactical.$map(), this.taskForce.$taskForce()));
  /** Contrato 53: la ficha de las zonas de la fuerza de tarea al tocarlas en el mapa. */
  protected readonly $markInfo = computed(() => taskForceMarkInfo(this.taskForce.$taskForce(), this.tactical.$map()?.marks ?? []));

  protected readonly $incident = signal<IncidentDetail | null>(null);
  protected readonly $failed = signal(false);
  protected readonly $tenantName = computed(() => this.#whoami.$whoami()?.user.tenantName ?? '');
  protected readonly $crestUrl = computed(() => this.#whoami.$whoami()?.user.tenantLogoUrl ?? null);
  protected readonly $subtitle = computed(() => {
    const incident = this.$incident();
    return incident ? `Mapa táctico · ${this.title(incident)}` : 'Mapa táctico';
  });
  protected readonly writer: TacticalMapWriter = {
    save: (draft) => this.tactical.save(draft),
    remove: (mark) => this.tactical.remove(mark.id),
    wind: (wind) => this.tactical.wind(wind),
    drop: (airAssetId, point) => this.#wildfireApi.drop(this.incidentId(), airAssetId, point).pipe(tap(() => this.wildfire.reload())),
  };

  protected readonly $hydrants = computed<MapHydrant[]>(() => toMapHydrants(this.#hydrants.$hydrants(), nearbyIds(this.$incident()?.nearbyHydrants)));
  protected readonly $aeds = computed<MapAed[]>(() => toMapAeds(this.#aedCatalog.$aeds(), null, nearbyAedIds(this.$incident()?.nearbyAeds)));
  protected readonly $vehiclePoints = computed(() => {
    const points = new Map<string, MapPoint>();
    for (const dispatch of this.$incident()?.dispatches ?? []) if (dispatch.position) points.set(dispatch.vehicleId, { lat: dispatch.position.lat, lng: dispatch.position.lng });
    return points;
  });
  protected readonly $markers = computed<MapMarker[]>(() => {
    const incident = this.$incident();
    if (!incident?.location) return [];
    const markers: MapMarker[] = [{ id: incident.id, kind: 'incident', point: incident.location, label: '!', title: this.title(incident), tone: 'alarm' }];
    for (const dispatch of incident.dispatches) {
      if (!dispatch.position) continue;
      markers.push({
        id: dispatch.id,
        kind: 'vehicle',
        point: { lat: dispatch.position.lat, lng: dispatch.position.lng },
        label: dispatch.vehicleCode,
        title: `${dispatch.vehicleCode} ${VEHICLE_STATUS_LABELS[dispatch.vehicleStatus] ?? ''}`.trim(),
        tone: TONE[dispatch.vehicleStatus] ?? 'neutral',
      });
    }
    return markers;
  });

  /** Contrato 56: la capa «Daños». */
  protected readonly damages = inject(DamagesStore);
  /** Contrato 57: la capa «Voluntarios». */
  protected readonly responders = inject(ResponderPositionsStore);

  constructor() {
    effect(() => this.tactical.connect(this.incidentId()));
    effect(() => this.alerts.connect(this.incidentId()));
    effect(() => this.wildfire.connect(this.incidentId()));
    effect(() => this.damages.connect(this.incidentId()));
    effect(() => this.responders.connect(this.incidentId()));
    effect(() => this.responders.$selectedId.set(this.responder() ?? null));
    effect(() => this.taskForce.connect(this.incidentId()));
    effect(() => this.logistics.connect(this.incidentId()));
    effect(() => {
      if (this.view() === 'task-force') this.$panel.set('task-force');
      if (this.view() === 'logistics') this.$panel.set('logistics');
    });
    const clock = setInterval(() => this.$now.set(new Date()), 30_000);
    inject(DestroyRef).onDestroy(() => clearInterval(clock));
    // La emergencia (carros y su posición) se vuelve a pedir con cada aviso de su sala.
    // El input se lee después de crearse la pantalla: el primer pedido sale cuando ya se conoce la emergencia.
    const id = signal<string | null>(null);
    const opened = new Subject<void>();
    effect(() => {
      id.set(this.incidentId());
      opened.next();
    });
    merge(inject(RealtimeService).watch({ rooms: () => [id() ? `incident:${id()}` : ''], types: ['vehicle.location-updated', 'dispatch.status-changed', 'dispatch.created', 'incident.updated'], pollMs: POLL_MS }), opened)
      .pipe(
        exhaustMap(() => {
          const incidentId = id();
          if (!incidentId) return EMPTY;
          return this.#api.incident(incidentId).pipe(
            catchError(() => {
              this.$failed.set(!this.$incident());
              return EMPTY;
            }),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe((incident) => this.$incident.set(incident));
  }

  /** La central manda por su propio lote, en línea; lo rechazado se avisa (sin relevos ni cambio de turno). */
  protected readonly sendTaskForce = async (event: TaskForceEventInput): Promise<string | null> => {
    if (!CENTRAL_EVENT_TYPES.has(event.type)) return null;
    const id = crypto.randomUUID();
    try {
      const [result] = await firstValueFrom(this.#taskForceApi.events(this.incidentId(), [{ id, occurredAt: new Date().toISOString(), event }]));
      if (result?.status === 'REJECTED') this.#toast.show(`No se registró: ${TASK_FORCE_REJECTION_LABELS[rejectionCode(result.code, result.details)] ?? 'el backend lo rechazó'}.`, 'error');
      for (const warning of result?.warnings ?? []) if (TASK_FORCE_WARNING_LABELS[warning]) this.#toast.show(TASK_FORCE_WARNING_LABELS[warning], 'warning');
      this.taskForce.refresh();
      return result?.status === 'REJECTED' ? null : id;
    } catch (error) {
      this.#toast.show(taskForceErrorText(error), 'error');
      return null;
    }
  };

  /** Al cambiar de panel, vuelve arriba (cada panel empieza por su encabezado). */
  protected selectPanel(aside: HTMLElement, panel: 'wildfire' | 'task-force' | 'logistics') {
    this.$panel.set(panel);
    aside.scrollTop = 0;
  }

  /** Contrato 54: la central manda la logística por el mismo lote del mando, en línea; avisa lo rechazado. */
  protected readonly sendLogistics = async (event: LogisticsEventInput): Promise<string | null> => {
    const id = crypto.randomUUID();
    try {
      const [result] = await firstValueFrom(this.#logisticsApi.events(this.incidentId(), [{ id, occurredAt: new Date().toISOString(), event }]));
      if (result?.status === 'REJECTED') this.#toast.show(`No se registró: ${LOGISTICS_REJECTION_LABELS[result.code ?? ''] ?? 'el backend lo rechazó.'}`, 'error');
      for (const warning of result?.warnings ?? []) this.#toast.show(LOGISTICS_WARNING_LABELS[warning], 'warning');
      this.logistics.refresh();
      return result?.status === 'REJECTED' ? null : id;
    } catch (error) {
      this.#toast.show(logisticsErrorText(error), 'error');
      return null;
    }
  };

  protected checkIn(action: 'create' | 'close') {
    this.taskForce.checkIn(action).subscribe({ error: (error: unknown) => this.#toast.show(taskForceErrorText(error), 'error') });
  }

  protected unitPage(unitId: string, open: boolean) {
    this.taskForce.unitPage(unitId, open).subscribe({ error: (error: unknown) => this.#toast.show(taskForceErrorText(error), 'error') });
  }

  protected title(incident: IncidentDetail): string {
    return incidentTitle(incident.number, incident.isDrill);
  }

  protected back() {
    void this.#router.navigate(['/dispatch']);
  }
}
