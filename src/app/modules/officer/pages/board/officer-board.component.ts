import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, input, linkedSignal, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { applyPending, BOARD_WARNING_LABELS, BoardView, BoardEventInput, CommandBoardComponent, CommandBoardStore, PendingBoardEvent } from 'src/app/shared/command-board';
import { PersonnelStore, PersonnelSummaryComponent } from 'src/app/shared/personnel';
import { applyPendingTaskForce, PendingTaskForceEvent, TASK_FORCE_EVENT_TYPES, TASK_FORCE_WARNING_LABELS, TaskForceComponent, TaskForceEventInput, TaskForceStore } from 'src/app/shared/task-force';
import { TacticalMapStore, TacticalMapWriter } from 'src/app/shared/tactical-map';
import { applyPendingLogistics, LOGISTICS_EVENT_TYPES, LOGISTICS_WARNING_LABELS, LogisticsComponent, LogisticsEventInput, logisticsPeople, logisticsSectors, LogisticsStore, logisticsVehicles, PendingLogisticsEvent } from 'src/app/shared/logistics';
import { taskForceErrorText } from 'src/app/shared/task-force/task-force';
import { MassCasualtyBoardComponent, MassCasualtyStore } from 'src/app/shared/mass-casualty';
import { ResponderHealthBoardComponent, ResponderHealthStore } from 'src/app/shared/responder-health';
import { OfficerMaydayComponent } from '../../ui/officer-mayday.component';
import { ButtonComponent, IconComponent, NoticeComponent, SKELETONS, ToastService, TopBarComponent } from 'src/ui';
import { COMMAND_REJECTION_LABELS, OfficerPanelStore, stopwatch } from '../../data-access';

const BOARD_TYPES = new Set(['TASK_ASSIGNED', 'TASK_CLEARED', 'REASSESSED', 'COMMAND_TRANSFERRED', 'COMMAND_REQUESTED', 'ORG_POSITION_SET', 'ORG_GROUP_SAVED', 'ORG_GROUP_REMOVED', 'INITIAL_REPORT_SAVED']);

/**
 * «Tablero de mando» del oficial (T-056, contrato 34): el de `tablet-comando-01` apilado en el celular, sin el mapa (va
 * en «Mapa táctico») ni los hitos (van en el panel). Solo quien está a cargo lo cambia; todo sale por su cola sin señal
 * y se ve al instante.
 */
@Component({
  selector: 'app-officer-board',
  imports: [...SKELETONS, ButtonComponent, CommandBoardComponent, IconComponent, MassCasualtyBoardComponent, NoticeComponent, OfficerMaydayComponent, PersonnelSummaryComponent, LogisticsComponent, ResponderHealthBoardComponent, RouterLink, TaskForceComponent, TopBarComponent],
  providers: [OfficerPanelStore, CommandBoardStore, PersonnelStore, TaskForceStore, TacticalMapStore, LogisticsStore, MassCasualtyStore, ResponderHealthStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'ion-page bg-background' },
  template: `
    <app-top-bar title="Tablero de mando" backLabel="Panel" (back)="back()">
      <a action class="flex min-h-touch items-center px-2" routerLink="../map">Mapa táctico</a>
    </app-top-bar>
    <div class="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-4">
      <app-officer-mayday [incidentId]="incidentId()" />
      @for (rejection of $rejections(); track $index) {
        <app-notice variant="warning" dismissible (dismissed)="panel.outbox.dismissRejections()">«{{ rejection.label }}» no se registró: {{ rejectionText(rejection.code) }}</app-notice>
      }
      @for (warning of $warnings(); track $index) {
        <app-notice variant="info" dismissible (dismissed)="panel.outbox.dismissWarnings()">{{ warning }}</app-notice>
      }
      @if ($board(); as board) {
        @if (!$editable() && !board.frozen) {
          <app-notice variant="info">Solo quien está a cargo cambia el tablero. Para hacerlo, toma el mando desde el panel.</app-notice>
        }
        <app-command-board
          layout="stacked"
          [board]="board"
          [heading]="$heading()"
          [subheading]="panel.$panel()?.incident?.address?.label ?? null"
          [elapsed]="$elapsed()"
          [now]="$now()"
          [editable]="$editable()"
          [taskForce]="!!$taskForce()"
          [logistics]="!!$logistics()"
          [victims]="$victims()"
          [health]="$health()"
          [(view)]="$view"
          (send)="send($event)">
          <app-personnel-summary boardPersonnel [summary]="board.personnel" [now]="$now()" (open)="openPersonnel()" />
          <!-- Contrato 68: víctimas múltiples (conteo, mapa y lista para trasladar), por la cola del triage. -->
          @if ($victims() !== null) {
            <app-mass-casualty-board
              boardVictims
              layout="stacked"
              [center]="panel.$panel()?.incident?.location ?? null"
              [marks]="$marks()"
              [editable]="$open()"
              [canSetMode]="panel.$isCommander() && $open()" />
          }
          <!-- Contrato 70: trabajo continuo, rehabilitación y contención, por la cola de rehabilitación. -->
          @if ($health() !== null) {
            <app-responder-health-board boardHealth [open]="$open()" [myFirefighterId]="panel.$panel()?.me?.firefighterId ?? null" [startAfter]="view() === 'after'" />
          }
          @if ($taskForce(); as taskForce) {
            <app-task-force
              boardTaskForce
              layout="stacked"
              [taskForce]="taskForce"
              [incidentId]="incidentId()"
              [fetchedAt]="taskForceStore.$fetchedAt()"
              [now]="$now()"
              [editable]="$editable()"
              [myFirefighterId]="panel.$panel()?.me?.firefighterId ?? null"
              [marks]="$marks()"
              [center]="panel.$panel()?.incident?.location ?? null"
              [areaWriter]="areaWriter"
              [send]="sendTaskForce"
              (checkIn)="checkIn($event)"
              (unitPage)="unitPage($event.unitId, $event.open)" />
          }
          @if ($logistics(); as logistics) {
            <app-logistics
              boardLogistics
              [logistics]="logistics"
              [incidentId]="incidentId()"
              [now]="$now().getTime()"
              [editable]="!logistics.frozen"
              [canAppoint]="panel.$isCommander()"
              [send]="sendLogistics"
              [vehicles]="$vehicles()"
              [sectors]="$sectors()"
              [people]="$people()"
              [center]="panel.$panel()?.incident?.location ?? null" />
          }
        </app-command-board>
      } @else if (store.$failed()) {
        <app-notice variant="critical">No pudimos abrir el tablero. Revisa la conexión.</app-notice>
        <button app-button type="button" variant="tonal" (click)="store.refresh()"><app-icon name="rotate-ccw" [size]="20" />Reintentar</button>
      } @else {
        <div role="status"><span class="sr-only">Cargando el tablero…</span><app-skeleton size="3xl" shape="card" /></div>
      }
    </div>
  `,
})
export class OfficerBoardComponent {
  readonly #router = inject(Router);
  readonly #route = inject(ActivatedRoute);
  protected readonly panel = inject(OfficerPanelStore);
  protected readonly store = inject(CommandBoardStore);
  protected readonly taskForceStore = inject(TaskForceStore);
  protected readonly logisticsStore = inject(LogisticsStore);
  readonly #tactical = inject(TacticalMapStore);
  readonly #toast = inject(ToastService);

  readonly incidentId = input.required<string>();
  /** `?view=taskForce` (desde el mapa táctico) abre esa vista del tablero. */
  readonly view = input<string | undefined>();
  protected readonly $view = linkedSignal<BoardView>(() => (['taskForce', 'logistics', 'org', 'victims', 'health'].includes(this.view() ?? '') ? (this.view() as BoardView) : this.view() === 'after' ? 'health' : 'board'));
  /** Contrato 68: víctimas múltiples, con el modo activo o con víctimas (las rojas por trasladar); `null`, sin la vista. */
  readonly #massCasualty = inject(MassCasualtyStore);
  protected readonly $victims = computed(() => {
    const data = this.#massCasualty.$view();
    if (!data || (!data.active && !data.counts.total)) return null;
    return data.counts.byColor.find((entry) => entry.color === 'RED')?.onScene ?? 0;
  });
  /** Contrato 70: «Salud» con la rehabilitación activa o con la tarjeta de alto impacto; `null`, sin la vista. */
  readonly #health = inject(ResponderHealthStore);
  protected readonly $health = computed(() => {
    const data = this.#health.$view();
    return data && (data.enabled || data.highImpact) ? this.#health.$alerts() : null;
  });
  /** La emergencia sigue abierta: se traslada y se cambia el color. */
  protected readonly $open = computed(() => {
    const status = this.panel.$panel()?.incident.status;
    return !!status && status !== 'CLOSED';
  });
  protected readonly $marks = computed(() => this.#tactical.$map()?.marks ?? []);
  /** Contrato 53: el área de un sector se dibuja en su hoja y queda como «Zona» del mapa táctico. */
  protected readonly areaWriter: TacticalMapWriter = {
    save: (draft) => this.#tactical.save(draft),
    remove: (mark) => this.#tactical.remove(mark.id),
    wind: (wind) => this.#tactical.wind(wind),
  };

  protected readonly $now = signal(new Date());
  protected readonly $elapsed = computed(() => stopwatch(this.panel.$elapsed()));
  protected readonly $heading = computed(() => {
    const incident = this.panel.$panel()?.incident;
    const type = incident?.confirmedType ?? incident?.type ?? incident?.preliminaryType;
    if (!incident) return 'Tablero de mando';
    return type ? `${type.code} ${type.name}` : incident.isDrill ? `Simulacro S-${incident.number}` : `Emergencia N° ${incident.number}`;
  });
  protected readonly $editable = computed(() => this.panel.$isCommander() && !this.store.$board()?.frozen);
  /** Lo del tablero que el oficial marcó y todavía no llega (o llegó y el tablero aún no lo trae). */
  protected readonly $board = computed(() => {
    const board = this.store.$board();
    if (!board) return null;
    const id = this.incidentId();
    // Lo recién aceptado solo si el tablero es anterior: si no, ya viene en él.
    const updatedAt = board.updatedAt ? Date.parse(board.updatedAt) : 0;
    const settled = this.panel.outbox.$settled().filter((entry) => entry.at > updatedAt).map((entry) => entry.item);
    const pending: PendingBoardEvent[] = [...settled, ...this.panel.outbox.$events()]
      .filter((item) => item.incidentId === id && BOARD_TYPES.has(item.event.type))
      .map((item) => ({ id: item.event.id, occurredAt: item.event.occurredAt, event: item.event as unknown as BoardEventInput }));
    return applyPending(board, pending, this.panel.$panel() ? 'Tú' : null);
  });
  /** Contrato 53: la fuerza de tarea con lo que el oficial marcó encima, también sin señal. */
  protected readonly $taskForce = computed(() => {
    const taskForce = this.taskForceStore.$taskForce();
    if (!taskForce) return null;
    const updatedAt = taskForce.updatedAt ? Date.parse(taskForce.updatedAt) : 0;
    const settled = this.panel.outbox.$settled().filter((entry) => entry.at > updatedAt).map((entry) => entry.item);
    const pending: PendingTaskForceEvent[] = [...settled, ...this.panel.outbox.$events()]
      .filter((item) => item.incidentId === this.incidentId() && TASK_FORCE_EVENT_TYPES.has(item.event.type))
      .map((item) => ({ id: item.event.id, occurredAt: item.event.occurredAt, event: item.event as unknown as TaskForceEventInput }));
    return applyPendingTaskForce(taskForce, pending);
  });
  /** Contrato 54: la logística con lo que el oficial marcó encima (vueltas, pedidos y entregas), también sin señal. */
  protected readonly $logistics = computed(() => {
    const logistics = this.logisticsStore.$logistics();
    if (!logistics) return null;
    const fetchedAt = this.logisticsStore.$fetchedAt();
    const settled = this.panel.outbox.$settled().filter((entry) => entry.at > fetchedAt - 5_000).map((entry) => entry.item);
    const pending: PendingLogisticsEvent[] = [...settled, ...this.panel.outbox.$events()]
      .filter((item) => item.incidentId === this.incidentId() && LOGISTICS_EVENT_TYPES.has(item.event.type))
      .map((item) => ({ id: item.event.id, occurredAt: item.event.occurredAt, event: item.event as unknown as LogisticsEventInput }));
    return applyPendingLogistics(logistics, pending, 'Tú');
  });
  protected readonly $vehicles = computed(() => logisticsVehicles(this.panel.$panel()?.incident?.dispatches));
  protected readonly $sectors = computed(() => logisticsSectors(this.taskForceStore.$taskForce()?.sectors));
  protected readonly $people = computed(() => logisticsPeople(this.taskForceStore.$taskForce()?.people));
  /** Las zonas de trabajo del mapa táctico: el área de un sector. */
  protected readonly $rejections = computed(() => this.panel.outbox.$rejections().filter((item) => item.incidentId === this.incidentId() && (item.label === 'Tablero de mando' || item.label === 'MAYDAY' || item.label === 'Fuerza de tarea' || item.label === 'Logística')));
  protected readonly $warnings = computed(() =>
    this.panel.outbox
      .$warnings()
      .filter((item) => item.incidentId === this.incidentId() && (BOARD_TYPES.has(item.event.type) || TASK_FORCE_EVENT_TYPES.has(item.event.type) || LOGISTICS_EVENT_TYPES.has(item.event.type)))
      .flatMap((item) =>
        item.warnings
          .map((code) =>
            LOGISTICS_EVENT_TYPES.has(item.event.type)
              ? (LOGISTICS_WARNING_LABELS as Record<string, string>)[code]
              : TASK_FORCE_EVENT_TYPES.has(item.event.type)
                ? TASK_FORCE_WARNING_LABELS[code]
                : BOARD_WARNING_LABELS[code],
          )
          .filter(Boolean),
      ),
  );

  constructor() {
    effect(() => this.panel.connect(this.incidentId()));
    effect(() => this.store.connect(this.incidentId()));
    const personnel = inject(PersonnelStore);
    effect(() => personnel.connect(this.incidentId()));
    effect(() => this.taskForceStore.connect(this.incidentId()));
    effect(() => this.logisticsStore.connect(this.incidentId()));
    effect(() => this.#tactical.connect(this.incidentId()));
    effect(() => this.#massCasualty.connect(this.incidentId()));
    effect(() => this.#health.connect(this.incidentId()));
    const timer = setInterval(() => this.$now.set(new Date()), 15_000);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  protected send(event: BoardEventInput) {
    if (event.type === 'MILESTONE' || event.type === 'VOID_MILESTONE') return;
    void this.panel.outbox.enqueue(this.incidentId(), event);
  }

  /** La fuerza de tarea sale por la misma cola sin señal; devuelve el id del evento (para recordar un descanso). */
  protected readonly sendTaskForce = async (event: TaskForceEventInput): Promise<string | null> => (await this.panel.outbox.enqueue(this.incidentId(), event)).id;

  /** La logística entra a la misma cola sin señal y sale por su lote (contrato 54). */
  protected readonly sendLogistics = async (event: LogisticsEventInput): Promise<string | null> => (await this.panel.outbox.enqueue(this.incidentId(), event)).id;

  protected checkIn(action: 'create' | 'close') {
    this.taskForceStore.checkIn(action).subscribe({ error: (error: unknown) => this.#toast.show(taskForceErrorText(error), 'error') });
  }

  protected unitPage(unitId: string, open: boolean) {
    this.taskForceStore.unitPage(unitId, open).subscribe({ error: (error: unknown) => this.#toast.show(taskForceErrorText(error), 'error') });
  }

  protected rejectionText(code: string): string {
    return (COMMAND_REJECTION_LABELS as Record<string, string>)[code] ?? 'el backend lo rechazó.';
  }

  protected openPersonnel() {
    void this.#router.navigate(['../personnel'], { relativeTo: this.#route });
  }

  protected back() {
    void this.#router.navigate(['..'], { relativeTo: this.#route });
  }
}
