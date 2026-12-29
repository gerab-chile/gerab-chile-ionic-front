import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, input, signal } from '@angular/core';
import { IncidentMutualAidComponent } from 'src/app/shared/mutual-aid';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { RealtimeService } from 'src/app/core/services/realtime';
import { VEHICLE_STATUS_LABELS } from 'src/app/modules/alerts/data-access';
import { OfficerMaydayComponent } from 'src/app/modules/officer/ui/officer-mayday.component';
import { IncidentCrewForecastComponent } from 'src/app/shared/crew-forecast';
import { IncidentFirstRespondersComponent } from 'src/app/shared/first-responder';
import { commandModeLabel, commanderTitle } from 'src/app/shared/command';
import { applyPending, BOARD_WARNING_LABELS, BoardEventInput, boardPeople, CommandBoardComponent, CommandBoardStore, PendingBoardEvent, taskText, BoardView } from 'src/app/shared/command-board';
import {
  applyPendingPersonnel,
  PendingPersonnelEvent,
  PERSONNEL_EVENT_TYPES,
  PERSONNEL_WARNING_LABELS,
  PersonnelBoardComponent,
  PersonnelEventInput,
  PersonnelStore,
  PersonnelSummaryComponent,
  PersonnelUnitTask,
} from 'src/app/shared/personnel';
import { IncidentLocationSheetComponent, IncidentLocationTarget, locationTargetOf } from 'src/app/shared/incident-location';
import { ShareLinksSheetComponent } from 'src/app/shared/share-links';
import { CommunityAlertsApi, CommunityAlertsSheetComponent, CommunityAlertsStore } from 'src/app/shared/community-alerts';
import { TacticalMapComponent, TacticalMapStore, TacticalMapWriter } from 'src/app/shared/tactical-map';
import { hectaresText, WildfireApi, WildfirePanelComponent, WildfireStore } from 'src/app/shared/wildfire';
import { MassCasualtyBoardComponent, MassCasualtyModeSheetComponent, MassCasualtyStore } from 'src/app/shared/mass-casualty';
import { ResponderHealthBoardComponent, ResponderHealthStore } from 'src/app/shared/responder-health';
import {
  applyPendingTaskForce,
  labelSectorAreas,
  taskForceMarkInfo,
  PendingTaskForceEvent,
  TASK_FORCE_EVENT_TYPES,
  TASK_FORCE_WARNING_LABELS,
  TaskForceComponent,
  TaskForceEventInput,
  taskForceErrorText,
  TaskForceStore,
} from 'src/app/shared/task-force';
import { applyPendingLogistics, LOGISTICS_EVENT_TYPES, LOGISTICS_WARNING_LABELS, LogisticsComponent, LogisticsEventInput, logisticsPeople, logisticsSectors, LogisticsStore, logisticsVehicles, PendingLogisticsEvent } from 'src/app/shared/logistics';
import { AlarmToneService } from 'src/app/core/services/alarm-tone/alarm-tone.service';
import { tap } from 'rxjs';
import {
  aedMarkState,
  ButtonComponent,
  ConfirmService,
  HeadingComponent,
  IconComponent,
  MapAed,
  MapHydrant,
  MapMarker,
  MapMarkerTone,
  MapPoint,
  IconButtonComponent,
  NoticeComponent,
  SKELETONS,
  ToastService,
  TplTabletUnitComponent,
  UnitHeaderComponent,
} from 'src/ui';
import { COMMAND_REJECTION_LABELS, OfficerPanelStore, stopwatch } from '../../../officer/data-access';
import { CommandDeviceStore, CommandExitReason, CommandTabletApi } from '../../data-access';

const BOARD_TYPES = new Set(['TASK_ASSIGNED', 'TASK_CLEARED', 'REASSESSED', 'COMMAND_TRANSFERRED', 'COMMAND_REQUESTED', 'ORG_POSITION_SET', 'ORG_GROUP_SAVED', 'ORG_GROUP_REMOVED', 'INITIAL_REPORT_SAVED']);
const TONE: Record<string, MapMarkerTone> = { ALERTED: 'warning', EN_ROUTE: 'warning', ON_SCENE: 'alarm', LEAVING_SCENE: 'neutral', IN_STATION: 'success', OUT_OF_SERVICE: 'inactive' };
/** Decisión 5: 30 minutos sin tocar la pantalla, con señal, y vuelve a «¿Quién eres?». */
const INACTIVE_MS = 30 * 60_000;

/**
 * La pantalla de mando de la tablet (T-131 · contrato 37): el tablero de `tablet-comando-01` con el mapa táctico al
 * centro, «Personal en zona» y los hitos; el control de personal de `tablet-comando-02` a pantalla completa; y la
 * franja y la hoja del MAYDAY. Todo por las rutas del oficial con la sesión de quien ingresó y su cola sin señal. Al
 * transferir el mando, la tablet pasa a quien recibe con su PIN.
 */
@Component({
  selector: 'app-command-home',
  imports: [
    IncidentMutualAidComponent,
    ShareLinksSheetComponent,
    CommunityAlertsSheetComponent,
    IncidentLocationSheetComponent,
    ...SKELETONS,
    ButtonComponent,
    CommandBoardComponent,
    HeadingComponent,
    IconComponent,
    IconButtonComponent,
    NoticeComponent,
    OfficerMaydayComponent,
    IncidentCrewForecastComponent,
    IncidentFirstRespondersComponent,
    PersonnelBoardComponent,
    PersonnelSummaryComponent,
    TacticalMapComponent,
    TplTabletUnitComponent,
    UnitHeaderComponent,
    WildfirePanelComponent,
    TaskForceComponent,
    LogisticsComponent,
    MassCasualtyBoardComponent,
    MassCasualtyModeSheetComponent,
    ResponderHealthBoardComponent,
  ],
  providers: [CommunityAlertsApi, CommunityAlertsStore, OfficerPanelStore, CommandBoardStore, PersonnelStore, TacticalMapStore, WildfireStore, TaskForceStore, LogisticsStore, MassCasualtyStore, ResponderHealthStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    @let session = device.$session();
    <app-tpl-tablet-unit>
      <app-unit-header
        tplHeader
        [tenantName]="device.$pairing()?.tenantName ?? 'el cuerpo'"
        code="Mando"
        [title]="$heading()"
        [detail]="$address()"
        [status]="$commanderStatus().label"
        [statusVariant]="$commanderStatus().variant">
        <ng-container unitHeaderEnd>
          <span class="text-body-lg text-muted-foreground font-mono whitespace-nowrap">{{ $elapsed() }}</span>
          @if (outbox.$pendingCount() || outbox.$offline()) {
            <span class="text-body text-warning flex items-center gap-1.5 whitespace-nowrap" role="status">
              <app-icon [name]="outbox.$offline() ? 'wifi-off' : 'clock'" [size]="18" />
              {{ outbox.$offline() ? 'Sin señal' : 'Enviando' }}{{ outbox.$pendingCount() ? ' · ' + outbox.$pendingCount() + ' por enviar' : '' }}
            </span>
          }
          <button app-button type="button" variant="outline" (click)="logout()">
            <app-icon name="log-out" [size]="20" />
            {{ session?.officer?.name ?? 'Oficial' }} · Salir
          </button>
          <!-- T-067 · contrato 43: quien tiene el mando le pasa el enlace a Carabineros en el lugar. -->
          @if (panel.$isCommander() && panel.$panel()?.incident?.isDrill === false) {
            <button app-button type="button" variant="tonal" (click)="$shareOpen.set(true)">
              <app-icon name="share-2" [size]="20" />
              Compartir
            </button>
          }
          <!-- T-151 · contrato 72: el aviso a los vecinos de una zona dibujada. -->
          @if ($alertable()) {
            <button app-button type="button" variant="tonal" (click)="$alertMarkId.set(null); $alertOpen.set(true)">
              <app-icon name="megaphone" [size]="20" />
              Avisar
            </button>
          }
          <!-- Contrato 52: el modo forestal. -->
          <button app-button type="button" [variant]="wildfire.$active() ? 'tonal' : 'text'" (click)="$wildfireOpen.set(true)">
            <app-icon name="flame" [size]="20" />
            {{ wildfire.$active() ? 'Forestal · ' + $hectares() : 'Modo forestal' }}
          </button>
          <!-- Contrato 68: víctimas múltiples (triage START). Quien tiene el mando lo activa; activo, abre la vista del tablero. -->
          @if ($victims() !== null || panel.$isCommander()) {
            <!-- Solo ícono: la cabecera de la tablet ya va llena. El número son las víctimas registradas. -->
            <button
              app-icon-button
              type="button"
              icon="ambulance"
              [variant]="massCasualty.$active() ? 'tonal' : 'ghost'"
              [badge]="massCasualty.$active() ? (massCasualty.$view()?.counts?.total ?? 0) : null"
              [label]="massCasualty.$active() ? 'Víctimas múltiples activo: ' + (massCasualty.$view()?.counts?.total ?? 0) + ' víctimas. Ver víctimas' : 'Activar víctimas múltiples'"
              [title]="massCasualty.$active() ? 'Ver víctimas' : 'Activar víctimas múltiples'"
              (click)="openVictims()"></button>
          }
          <button app-button type="button" variant="text" (click)="toIncidents()">Emergencias</button>
        </ng-container>
      </app-unit-header>

      <app-officer-mayday [incidentId]="incidentId()" [alerts]="true" [canLocate]="false" />

      @if (wildfire.$pending()[0]; as alert) {
        <app-notice variant="critical" icon="triangle-alert" title="Alerta forestal">
          <span class="flex flex-wrap items-center justify-between gap-3">
            {{ alert.text }}
            <button app-button type="button" variant="outline" (click)="acknowledgeWildfire(alert.id)">
              <app-icon name="check" [size]="20" />
              Visto
            </button>
          </span>
        </app-notice>
      }

      @for (rejection of $rejections(); track $index) {
        <app-notice variant="warning" dismissible (dismissed)="outbox.dismissRejections()">«{{ rejection.label }}» no se registró: {{ rejectionText(rejection.code) }}</app-notice>
      }
      @for (warning of $warnings(); track $index) {
        <app-notice variant="info" dismissible (dismissed)="outbox.dismissWarnings()">{{ warning }}</app-notice>
      }
      @if ($handover(); as handover) {
        <app-notice variant="warning" icon="wifi-off">
          <span class="flex flex-wrap items-center justify-between gap-3">
            Sin señal: lo que marques queda a nombre de {{ session?.officer?.name }} hasta que {{ handover.name }} ingrese.
            <button app-button type="button" (click)="handOver()">{{ handover.name }} ingresa ahora</button>
          </span>
        </app-notice>
      }

      @if (panel.$panel(); as data) {
        @if (!panel.$isCommander()) {
          <app-notice variant="info" icon="flag">
            <span class="flex flex-wrap items-center justify-between gap-3">
              {{ data.commander ? 'A cargo: ' + data.commander.name + '. Ves el tablero; para cambiarlo, toma el mando.' : 'Nadie está a cargo de esta emergencia.' }}
              <button app-button type="button" (click)="takeCommand()">
                <app-icon name="flag" [size]="20" />
                Tomar el mando (7-0)
              </button>
            </span>
          </app-notice>
        }
      }

      @if ($board(); as board) {
        <!-- Con un MAYDAY arriba, el tablero conserva su alto y la pantalla baja (no se aplasta). -->
        <app-command-board
          class="flex-1"
          [class.min-h-svh]="$hasMayday()"
          [board]="board"
          [heading]="$heading()"
          [subheading]="$address()"
          [elapsed]="$elapsed()"
          [now]="$now()"
          [editable]="$editable()"
          [milestones]="$editable()"
          [taskForce]="!!$taskForce()"
          [logistics]="!!$logistics()"
          [victims]="$victims()"
          [health]="$health()"
          [support]="true"
          [compactHeader]="true"
          [(view)]="$boardView"
          (send)="send($event)">
          <!-- La dotación prevista (contrato 66), los primeros respondedores (60) y el apoyo de otros cuerpos (61), en su pestaña. -->
          <div boardSupport class="flex flex-col gap-4">
            <app-incident-crew-forecast [incidentId]="incidentId()" [editable]="false" />
            <app-incident-first-responders [incidentId]="incidentId()" [editable]="$open()" />
            <app-incident-mutual-aid [incidentId]="incidentId()" [search]="!!panel.$panel()?.incident?.isSearch" [editable]="$open()" />
          </div>
          <app-personnel-summary boardPersonnel [summary]="board.personnel" [now]="$now()" (open)="$personnelOpen.set(true)" />
          <!-- Contrato 68: el conteo, el mapa de víctimas y la lista para trasladar, por la cola del triage de la tablet. -->
          @if ($victims() !== null) {
            <app-mass-casualty-board boardVictims class="flex-1" [center]="$center()" [marks]="tactical.$map()?.marks ?? []" [editable]="$unsigned()" [canSetMode]="panel.$isCommander() && $unsigned()" />
          }
          <!-- Contrato 70: trabajo continuo, rehabilitación y contención, por la cola de rehabilitación de la tablet. -->
          @if ($health() !== null) {
            <app-responder-health-board boardHealth [open]="$unsigned()" />
          }
          <!-- Contrato 53: la fuerza de tarea, por la misma cola sin señal. -->
          @if ($taskForce(); as taskForce) {
            <app-task-force
              boardTaskForce
              [taskForce]="taskForce"
              [incidentId]="incidentId()"
              [fetchedAt]="taskForceStore.$fetchedAt()"
              [now]="$now()"
              [editable]="$editable()"
              [myFirefighterId]="panel.$panel()?.me?.firefighterId ?? null"
              [marks]="tactical.$map()?.marks ?? []"
              [center]="$center()"
              [areaWriter]="writer"
              [send]="sendTaskForce"
              (checkIn)="checkIn($event)"
              (unitPage)="unitPage($event.unitId, $event.open)" />
          }
          <!-- Contrato 54: la logística, por la misma cola sin señal (sale por su lote). -->
          @if ($logistics(); as logistics) {
            <app-logistics
              boardLogistics
              [logistics]="logistics"
              [incidentId]="incidentId()"
              [now]="$now().getTime()"
              [editable]="!logistics.frozen"
              [canAppoint]="panel.$isCommander()"
              [send]="sendLogistics"
              [vehicles]="$logisticsVehicles()"
              [sectors]="$logisticsSectors()"
              [people]="$logisticsPeople()"
              [waterSources]="$waterSources()"
              [center]="$center()" />
          }
          @if ($center(); as center) {
            <app-tactical-map
              boardMap
              class="rounded-card border-border h-full min-h-96 border"
              [label]="'Mapa táctico de la ' + $heading()"
              [center]="center"
              [map]="$map()"
              [markers]="$markers()"
              [hydrants]="$hydrants()"
              [aeds]="$aeds()"
              [vehiclePoints]="$vehiclePoints()"
              [wildfire]="wildfire.$wildfire()"
              [perimeterPreview]="wildfire.$preview()"
              [writer]="writer"
              [markInfo]="$markInfo()"
              (markInfoAction)="$boardView.set('taskForce')"
              [communityAlerts]="alerts.$byMark()"
              [canAlert]="$alertable()"
              (communityAlert)="$alertMarkId.set($event); $alertOpen.set(true)" />
          } @else {
            <app-notice boardMap variant="warning" icon="map-pin-off">
              Esta emergencia no tiene un punto en el mapa.
              @if (panel.$isCommander() && panel.$panel(); as current) {
                <button actions app-button type="button" variant="tonal" (click)="$locationTarget.set(locationTargetOf(current.incident))">Marcar ubicación</button>
              }
            </app-notice>
          }
        </app-command-board>
      } @else if (board.$failed() || panel.$loadError()) {
        <app-notice variant="critical">No pudimos abrir el tablero. La tablet sigue intentando; lo que marques se guarda y se enviará al recuperar la señal.</app-notice>
        <button app-button type="button" variant="tonal" class="self-start" (click)="board.refresh()"><app-icon name="rotate-ccw" [size]="20" />Reintentar</button>
      } @else {
        <div role="status"><span class="sr-only">Cargando el tablero de mando…</span><app-skeleton size="3xl" shape="card" /></div>
      }
    </app-tpl-tablet-unit>

    @if ($personnelOpen()) {
      <div class="bg-background fixed inset-0 z-40 flex flex-col" role="dialog" aria-modal="true" aria-labelledby="command-personnel-title">
        <header class="border-border flex items-center gap-3 border-b px-4 py-2">
          <h2 id="command-personnel-title" app-heading level="card-title" class="grow">Personal y ERA · {{ $heading() }}</h2>
          <button app-button type="button" variant="outline" (click)="$personnelOpen.set(false)">
            <app-icon name="x" [size]="20" />
            Cerrar
          </button>
        </header>
        <div class="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-4">
          <app-officer-mayday #personnelMayday compact [sound]="false" [button]="false" [incidentId]="incidentId()" />
          @if ($personnel(); as data) {
            @if (!$canAccount() && !data.frozen) {
              <app-notice variant="info">El control de personal lo hace quien está a cargo. Puedes anotar entradas, lecturas y salidas con ERA.</app-notice>
            }
            <app-personnel-board
              [personnel]="data"
              [now]="$now()"
              [tasks]="$tasks()"
              [canAccount]="$canAccount()"
              [canEra]="true"
              [mayday]="true"
              [inMayday]="personnelMayday.$inMayday()"
              (send)="send($event)"
              (declareMayday)="personnelMayday.declare([$event])" />
          } @else {
            <div role="status"><span class="sr-only">Cargando el control de personal…</span><app-skeleton size="3xl" shape="card" /></div>
          }
        </div>
      </div>
    }
    @if ($wildfireOpen()) {
      <div class="bg-background fixed inset-0 z-40 flex flex-col" role="dialog" aria-modal="true" aria-labelledby="command-wildfire-title">
        <header class="border-border flex items-center gap-3 border-b px-4 py-2">
          <h2 id="command-wildfire-title" app-heading level="card-title" class="grow">Modo forestal · {{ $heading() }}</h2>
          <button app-button type="button" variant="outline" (click)="$wildfireOpen.set(false)">
            <app-icon name="x" [size]="20" />
            Cerrar
          </button>
        </header>
        <div class="mx-auto flex min-h-0 w-full max-w-3xl flex-1 flex-col overflow-y-auto p-4">
          <app-wildfire-panel [editable]="panel.$isCommander()" />
        </div>
      </div>
    }
    <app-incident-location-sheet [target]="$locationTarget()" (saved)="$locationTarget.set(null); panel.refresh()" (dismiss)="$locationTarget.set(null)" />
    <app-share-links-sheet [incidentId]="$shareOpen() ? incidentId() : null" (dismiss)="$shareOpen.set(false)" />
    <app-community-alerts-sheet [incidentId]="$alertOpen() ? incidentId() : null" [markId]="$alertMarkId()" [drill]="!!panel.$panel()?.incident?.isDrill" (dismiss)="$alertOpen.set(false)" />
    <app-mass-casualty-mode-sheet [open]="$massCasualtyModeOpen()" [incidentId]="incidentId()" [active]="massCasualty.$active()" (changed)="$boardView.set('victims')" (dismiss)="$massCasualtyModeOpen.set(false)" />
  `,
})
export class CommandHomeComponent {
  readonly #router = inject(Router);
  readonly #api = inject(CommandTabletApi);
  readonly #confirm = inject(ConfirmService);
  readonly #toast = inject(ToastService);
  readonly #realtime = inject(RealtimeService);
  protected readonly device = inject(CommandDeviceStore);
  protected readonly panel = inject(OfficerPanelStore);
  /** Contrato 41: marcar la ubicación desde la tablet de mando (con la sesión del oficial). */
  protected readonly $locationTarget = signal<IncidentLocationTarget | null>(null);
  protected readonly locationTargetOf = locationTargetOf;
  protected readonly outbox = this.panel.outbox;
  protected readonly board = inject(CommandBoardStore);
  readonly #personnel = inject(PersonnelStore);
  protected readonly tactical = inject(TacticalMapStore);
  protected readonly alerts = inject(CommunityAlertsStore);
  protected readonly $alertOpen = signal(false);
  protected readonly $alertMarkId = signal<string | null>(null);
  /** Avisa quien tiene el mando, mientras la emergencia sigue en curso (el cierre operativo termina los avisos). */
  protected readonly $alertable = computed(() => this.panel.$isCommander() && ['ACTIVE', 'CONTROLLED', 'WITHDRAWING'].includes(this.panel.$panel()?.incident.status ?? ''));
  protected readonly wildfire = inject(WildfireStore);
  protected readonly taskForceStore = inject(TaskForceStore);
  protected readonly logisticsStore = inject(LogisticsStore);
  readonly #wildfireApi = inject(WildfireApi);
  readonly #tone = inject(AlarmToneService);
  protected readonly $wildfireOpen = signal(false);
  /** Contrato 68: víctimas múltiples, con la cola del triage de la tablet (sesión del oficial ingresado). */
  protected readonly massCasualty = inject(MassCasualtyStore);
  protected readonly $massCasualtyModeOpen = signal(false);
  /** Víctimas múltiples sirve hasta la firma del parte (después, 409 INCIDENT_CLOSED). */
  protected readonly $unsigned = computed(() => {
    const status = this.panel.$panel()?.incident.status;
    return !!status && status !== 'CLOSED';
  });
  /** La vista «Víctimas» del tablero, con el modo activo o con víctimas: las rojas por trasladar. `null`, sin la vista. */
  protected readonly $victims = computed(() => {
    const data = this.massCasualty.$view();
    if (!data || (!data.active && !data.counts.total)) return null;
    return data.counts.byColor.find((entry) => entry.color === 'RED')?.onScene ?? 0;
  });
  /** Contrato 70: «Salud» con la rehabilitación activa o con la tarjeta de alto impacto; `null`, sin la vista. */
  protected readonly health = inject(ResponderHealthStore);
  protected readonly $health = computed(() => {
    const data = this.health.$view();
    return data && (data.enabled || data.highImpact) ? this.health.$alerts() : null;
  });
  protected readonly $hectares = computed(() => hectaresText(this.wildfire.$wildfire()?.perimeter?.hectares ?? null));

  readonly incidentId = input.required<string>();

  protected readonly $now = signal(new Date());
  protected readonly $personnelOpen = signal(false);
  /** Contrato 43: «Compartir con una institución». */
  protected readonly $shareOpen = signal(false);
  /** Transferencia sin señal: la tablet sigue a nombre de quien entregó hasta que quien recibe ingrese. */
  protected readonly $handover = signal<Readonly<{ firefighterId: string; name: string }> | null>(null);

  protected readonly $elapsed = computed(() => stopwatch(this.panel.$elapsed()));
  protected readonly $heading = computed(() => {
    const incident = this.panel.$panel()?.incident;
    const session = this.device.$session();
    const type = incident?.confirmedType ?? incident?.type ?? incident?.preliminaryType;
    if (type) return `${type.code} ${type.name}`;
    const drill = incident?.isDrill ?? session?.isDrill;
    const number = incident?.number ?? session?.incidentNumber;
    return number === undefined ? 'Emergencia' : drill ? `Simulacro S-${number}` : `Emergencia N° ${number}`;
  });
  protected readonly $address = computed(() => this.panel.$panel()?.incident?.address?.label ?? null);
  protected readonly $commanderStatus = computed(() => {
    const panel = this.panel.$panel();
    const title = commanderTitle(panel?.command?.effectiveSci);
    const mode = commandModeLabel(panel?.command?.effectiveSci, panel?.incident?.isDrill);
    if (this.panel.$isCommander()) return { label: `${title}: tú${mode ? ' · ' + mode : ''}`, variant: 'success' as const };
    return panel?.commander ? { label: `${title}: ${panel.commander.name}`, variant: 'neutral' as const } : { label: 'Sin nadie a cargo', variant: 'warning' as const };
  });
  protected readonly $editable = computed(() => this.panel.$isCommander() && !this.board.$board()?.frozen);
  /** La emergencia sigue activa: se puede avisar a primeros respondedores. */
  protected readonly $open = computed(() => {
    const status = this.panel.$panel()?.incident.status;
    return status !== 'CLOSED' && status !== 'OPERATIONALLY_CLOSED';
  });
  protected readonly $hasMayday = computed(() => !!this.panel.$panel()?.maydays?.some((mayday) => mayday.status === 'ACTIVE'));

  /** Lo del tablero que se marcó en la tablet y todavía no llega (o llegó y el tablero aún no lo trae). */
  protected readonly $board = computed(() => {
    const board = this.board.$board();
    if (!board) return null;
    const id = this.incidentId();
    const updatedAt = board.updatedAt ? Date.parse(board.updatedAt) : 0;
    const settled = this.outbox.$settled().filter((entry) => entry.at > updatedAt).map((entry) => entry.item);
    const pending: PendingBoardEvent[] = [...settled, ...this.outbox.$events()]
      .filter((item) => item.incidentId === id && BOARD_TYPES.has(item.event.type))
      .map((item) => ({ id: item.event.id, occurredAt: item.event.occurredAt, event: item.event as unknown as BoardEventInput }));
    return applyPending(board, pending, this.device.$session()?.officer.name ?? 'Tú');
  });

  protected readonly $tasks = computed<Record<string, PersonnelUnitTask>>(() =>
    Object.fromEntries((this.board.$board()?.units ?? []).filter((unit) => unit.task).map((unit) => [unit.dispatchId, { kind: unit.task!.kind, text: taskText(unit.task) }])),
  );
  /** Quien está a cargo o, con SCI completo, el oficial de seguridad del organigrama. */
  protected readonly $canAccount = computed(() => {
    if (this.panel.$isCommander()) return true;
    const board = this.board.$board();
    const me = this.panel.$panel()?.me.firefighterId;
    return !!me && board?.command.effectiveSci === 'FULL' && board.orgChart.positions.some((item) => item.position === 'SAFETY_OFFICER' && item.firefighterId === me);
  });
  protected readonly $personnel = computed(() => {
    const personnel = this.#personnel.$personnel();
    if (!personnel) return null;
    const id = this.incidentId();
    const updatedAt = personnel.updatedAt ? Date.parse(personnel.updatedAt) : 0;
    const settled = this.outbox.$settled().filter((entry) => entry.at > updatedAt).map((entry) => entry.item);
    const pending: PendingPersonnelEvent[] = [...settled, ...this.outbox.$events()]
      .filter((item) => item.incidentId === id && PERSONNEL_EVENT_TYPES.has(item.event.type))
      .map((item) => ({ id: item.event.id, occurredAt: item.event.occurredAt, event: item.event as unknown as PersonnelEventInput }));
    const tasks = this.$tasks();
    return applyPendingPersonnel(personnel, pending, this.device.$session()?.officer.name ?? 'Tú', (dispatchId) => (dispatchId ? (tasks[dispatchId]?.kind ?? null) : null));
  });

  /** Contrato 53: la fuerza de tarea con lo marcado en la tablet encima, también sin señal. */
  protected readonly $taskForce = computed(() => {
    const taskForce = this.taskForceStore.$taskForce();
    if (!taskForce) return null;
    const updatedAt = taskForce.updatedAt ? Date.parse(taskForce.updatedAt) : 0;
    const settled = this.outbox.$settled().filter((entry) => entry.at > updatedAt).map((entry) => entry.item);
    const pending: PendingTaskForceEvent[] = [...settled, ...this.outbox.$events()]
      .filter((item) => item.incidentId === this.incidentId() && TASK_FORCE_EVENT_TYPES.has(item.event.type))
      .map((item) => ({ id: item.event.id, occurredAt: item.event.occurredAt, event: item.event as unknown as TaskForceEventInput }));
    return applyPendingTaskForce(taskForce, pending);
  });
  protected readonly $map = computed(() => labelSectorAreas(this.tactical.$map(), this.$taskForce()));
  /** Contrato 53: la ficha de las zonas de la fuerza de tarea al tocarlas; «Abrir en la fuerza de tarea» cambia la vista. */
  protected readonly $markInfo = computed(() => taskForceMarkInfo(this.$taskForce(), this.tactical.$map()?.marks ?? []));
  protected readonly $boardView = signal<BoardView>('board');
  /** Contrato 54: la logística con lo marcado en esta tablet encima (vueltas, pedidos y entregas). */
  protected readonly $logistics = computed(() => {
    const logistics = this.logisticsStore.$logistics();
    if (!logistics) return null;
    const fetchedAt = this.logisticsStore.$fetchedAt();
    const settled = this.outbox.$settled().filter((entry) => entry.at > fetchedAt - 5_000).map((entry) => entry.item);
    const pending: PendingLogisticsEvent[] = [...settled, ...this.outbox.$events()]
      .filter((item) => item.incidentId === this.incidentId() && LOGISTICS_EVENT_TYPES.has(item.event.type))
      .map((item) => ({ id: item.event.id, occurredAt: item.event.occurredAt, event: item.event as unknown as LogisticsEventInput }));
    return applyPendingLogistics(logistics, pending, 'Tablet de mando');
  });
  protected readonly $logisticsVehicles = computed(() => logisticsVehicles(this.panel.$panel()?.incident?.dispatches));
  protected readonly $logisticsSectors = computed(() => logisticsSectors(this.taskForceStore.$taskForce()?.sectors));
  protected readonly $logisticsPeople = computed(() => logisticsPeople(this.taskForceStore.$taskForce()?.people));
  protected readonly $waterSources = computed(() => (this.wildfire.$wildfire()?.waterSources ?? []).filter((source) => !source.archived).map((source) => ({ id: source.id, label: source.name })));
  protected readonly $rejections = computed(() => this.outbox.$rejections().filter((item) => item.incidentId === this.incidentId()));
  protected readonly $warnings = computed(() =>
    this.outbox
      .$warnings()
      .filter((item) => item.incidentId === this.incidentId())
      .flatMap((item) =>
        item.warnings
          .map((code) =>
            LOGISTICS_EVENT_TYPES.has(item.event.type)
              ? (LOGISTICS_WARNING_LABELS as Record<string, string>)[code]
              : TASK_FORCE_EVENT_TYPES.has(item.event.type)
                ? TASK_FORCE_WARNING_LABELS[code]
                : (BOARD_WARNING_LABELS[code] ?? PERSONNEL_WARNING_LABELS[code]),
          )
          .filter(Boolean),
      ),
  );

  // ---------- Mapa táctico: las marcas por la API del oficial; grifos y DEA, los cercanos que trae la emergencia ----------

  protected acknowledgeWildfire(alertId: string) {
    this.wildfire.acknowledge(alertId).subscribe({ error: () => undefined });
  }

  protected readonly writer: TacticalMapWriter = {
    save: (draft) => this.tactical.save(draft),
    remove: (mark) => this.tactical.remove(mark.id),
    wind: (wind) => this.tactical.wind(wind),
    drop: (airAssetId, point) => this.#wildfireApi.drop(this.incidentId(), airAssetId, point).pipe(tap(() => this.wildfire.reload())),
  };
  protected readonly $center = computed(() => this.panel.$panel()?.incident.location ?? null);
  protected readonly $hydrants = computed<MapHydrant[]>(() => {
    const nearby = this.panel.$panel()?.incident.nearbyHydrants;
    return [...(nearby?.hydrants ?? []), ...(nearby?.nearestOutside ? [nearby.nearestOutside] : [])].map((hydrant) => ({ id: hydrant.id, point: hydrant.location, code: hydrant.code, status: hydrant.status, highlighted: true }));
  });
  protected readonly $aeds = computed<MapAed[]>(() => {
    const nearby = this.panel.$panel()?.incident.nearbyAeds;
    return [...(nearby?.aeds ?? []), ...(nearby?.nearestOutside ? [nearby.nearestOutside] : [])].map((aed) => ({ id: aed.id, point: aed.location, name: aed.name, state: aedMarkState(aed), highlighted: true }));
  });
  protected readonly $markers = computed<MapMarker[]>(() => {
    const incident = this.panel.$panel()?.incident;
    if (!incident?.location) return [];
    const markers: MapMarker[] = [{ id: incident.id, kind: 'incident', point: incident.location, label: '!', title: this.$heading(), tone: 'alarm' }];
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
  protected readonly $vehiclePoints = computed(() => {
    const points = new Map<string, MapPoint>();
    for (const dispatch of this.panel.$panel()?.incident.dispatches ?? []) if (dispatch.position) points.set(dispatch.vehicleId, { lat: dispatch.position.lat, lng: dispatch.position.lng });
    return points;
  });

  constructor() {
    effect(() => this.panel.connect(this.incidentId()));
    effect(() => this.board.connect(this.incidentId()));
    effect(() => this.#personnel.connect(this.incidentId()));
    effect(() => this.tactical.connect(this.incidentId()));
    effect(() => this.alerts.connect(this.incidentId()));
    effect(() => this.wildfire.connect(this.incidentId()));
    effect(() => this.taskForceStore.connect(this.incidentId()));
    effect(() => this.logisticsStore.connect(this.incidentId()));
    effect(() => this.massCasualty.connect(this.incidentId()));
    effect(() => this.health.connect(this.incidentId()));
    // Sin el modo ni víctimas, la vista «Víctimas» no existe: el tablero vuelve a su vista.
    effect(() => {
      if (this.$victims() === null && this.$boardView() === 'victims') this.$boardView.set('board');
    });
    // Contrato 52: cada alerta forestal nueva suena una vez (dos pitidos, distinto del MAYDAY).
    const heard = new Set<string>();
    effect(() => {
      const fresh = this.wildfire.$pending().filter((alert) => !heard.has(alert.id));
      if (!fresh.length) return;
      fresh.forEach((alert) => heard.add(alert.id));
      void this.#tone.play('DOUBLE', { repeat: false });
    });
    // Sin señal no se cierra sola: no habría cómo verificar el PIN para volver a entrar.
    let lastUse = Date.now();
    const used = () => (lastUse = Date.now());
    for (const type of ['pointerdown', 'keydown'] as const) document.addEventListener(type, used, { passive: true });
    const timer = setInterval(() => {
      this.$now.set(new Date());
      if (Date.now() - lastUse >= INACTIVE_MS && navigator.onLine && !this.outbox.$offline()) void this.#end('INACTIVE');
    }, 5_000);
    // Volvió la señal después de una transferencia: quien recibe ingresa con su PIN.
    effect(() => {
      const handover = this.$handover();
      if (handover && !this.outbox.$offline() && !this.outbox.$pendingCount()) this.handOver();
    });
    inject(DestroyRef).onDestroy(() => {
      clearInterval(timer);
      for (const type of ['pointerdown', 'keydown'] as const) document.removeEventListener(type, used);
    });
  }

  /** «Víctimas múltiples»: activo (o con víctimas) abre su vista; si no, quien tiene el mando lo activa. */
  protected openVictims() {
    if (this.$victims() !== null) this.$boardView.set('victims');
    else this.$massCasualtyModeOpen.set(true);
  }

  protected readonly sendLogistics = async (event: LogisticsEventInput): Promise<string | null> => (await this.outbox.enqueue(this.incidentId(), event)).id;
  protected readonly sendTaskForce = async (event: TaskForceEventInput): Promise<string | null> => (await this.outbox.enqueue(this.incidentId(), event)).id;

  protected checkIn(action: 'create' | 'close') {
    this.taskForceStore.checkIn(action).subscribe({ error: (error: unknown) => this.#toast.show(taskForceErrorText(error), 'error') });
  }

  protected unitPage(unitId: string, open: boolean) {
    this.taskForceStore.unitPage(unitId, open).subscribe({ error: (error: unknown) => this.#toast.show(taskForceErrorText(error), 'error') });
  }

  protected send(event: BoardEventInput | PersonnelEventInput) {
    void this.outbox.enqueue(this.incidentId(), event);
    if (event.type !== 'COMMAND_TRANSFERRED') return;
    // Decisión 4: la tablet pasa a quien recibe el mando, con su PIN.
    const board = this.board.$board();
    const name = (board ? boardPeople(board).find((person) => person.firefighterId === event.toFirefighterId)?.name : null) ?? 'quien recibe';
    this.$handover.set({ firefighterId: event.toFirefighterId, name });
    if (!this.outbox.$offline()) this.handOver();
  }

  protected async takeCommand() {
    const other = this.panel.$panel()?.commander;
    if (other && !this.panel.$isCommander()) {
      const ok = await this.#confirm.ask({
        title: 'Tomar el mando',
        message: `Hoy está a cargo ${other.name}. Si tomas el mando, la transferencia queda en la bitácora y la central la ve.`,
        confirmText: 'Tomar el mando',
      });
      if (!ok) return;
    }
    await this.outbox.enqueue(this.incidentId(), { type: 'TAKE_COMMAND' });
    this.#toast.show('Tomaste el mando (7-0) desde la tablet de mando. La central lo ve en la emergencia.', 'success');
  }

  /** «Entrega la tablet a …»: la sesión actual sigue hasta que quien recibe escriba su PIN. */
  protected handOver() {
    const handover = this.$handover();
    if (!handover) return;
    this.$handover.set(null);
    void this.#router.navigate(['/command', this.incidentId(), 'who'], { state: { handTo: handover.firefighterId, handName: handover.name } });
  }

  protected logout() {
    void this.#end('LOGGED_OUT');
  }

  protected toIncidents() {
    void this.#router.navigate(['/command'], { state: { stay: true } });
  }

  async #end(reason: CommandExitReason) {
    const session = this.device.$session();
    if (!session) return;
    // Lo pendiente de la cola sale igual con su sesión: el backend lo acepta si se marcó mientras estaba abierta.
    await firstValueFrom(this.#api.endSession(reason, session.sessionToken)).catch(() => undefined);
    this.device.clearSession();
    this.#realtime.reconnect();
    void this.#router.navigate(['/command', this.incidentId(), 'who'], { replaceUrl: true, state: { ended: reason } });
  }

  protected rejectionText(code: string): string {
    return (COMMAND_REJECTION_LABELS as Record<string, string>)[code] ?? 'el backend lo rechazó.';
  }
}
