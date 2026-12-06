import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, input, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { applyPending, BOARD_WARNING_LABELS, BoardEventInput, CommandBoardComponent, CommandBoardStore, PendingBoardEvent } from 'src/app/shared/command-board';
import { PersonnelStore, PersonnelSummaryComponent } from 'src/app/shared/personnel';
import { applyPendingTaskForce, PendingTaskForceEvent, TASK_FORCE_EVENT_TYPES, TASK_FORCE_WARNING_LABELS, TaskForceComponent, TaskForceEventInput, TaskForceStore } from 'src/app/shared/task-force';
import { TacticalMapStore } from 'src/app/shared/tactical-map';
import { taskForceErrorText } from 'src/app/shared/task-force/task-force';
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
  imports: [...SKELETONS, ButtonComponent, CommandBoardComponent, IconComponent, NoticeComponent, OfficerMaydayComponent, PersonnelSummaryComponent, RouterLink, TaskForceComponent, TopBarComponent],
  providers: [OfficerPanelStore, CommandBoardStore, PersonnelStore, TaskForceStore, TacticalMapStore],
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
          (send)="send($event)">
          <app-personnel-summary boardPersonnel [summary]="board.personnel" [now]="$now()" (open)="openPersonnel()" />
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
              [areas]="$areas()"
              [send]="sendTaskForce"
              (checkIn)="checkIn($event)"
              (unitPage)="unitPage($event.unitId, $event.open)" />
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
  readonly #tactical = inject(TacticalMapStore);
  readonly #toast = inject(ToastService);

  readonly incidentId = input.required<string>();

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
  /** Las zonas de trabajo del mapa táctico: el área de un sector. */
  protected readonly $areas = computed(() => (this.#tactical.$map()?.marks ?? []).filter((mark) => mark.kind === 'AREA').map((mark) => ({ id: mark.id, label: mark.label || 'Zona de trabajo' })));
  protected readonly $rejections = computed(() => this.panel.outbox.$rejections().filter((item) => item.incidentId === this.incidentId() && (item.label === 'Tablero de mando' || item.label === 'MAYDAY' || item.label === 'Fuerza de tarea')));
  protected readonly $warnings = computed(() =>
    this.panel.outbox
      .$warnings()
      .filter((item) => item.incidentId === this.incidentId() && (BOARD_TYPES.has(item.event.type) || TASK_FORCE_EVENT_TYPES.has(item.event.type)))
      .flatMap((item) => item.warnings.map((code) => (TASK_FORCE_EVENT_TYPES.has(item.event.type) ? TASK_FORCE_WARNING_LABELS[code] : BOARD_WARNING_LABELS[code])).filter(Boolean)),
  );

  constructor() {
    effect(() => this.panel.connect(this.incidentId()));
    effect(() => this.store.connect(this.incidentId()));
    const personnel = inject(PersonnelStore);
    effect(() => personnel.connect(this.incidentId()));
    effect(() => this.taskForceStore.connect(this.incidentId()));
    effect(() => this.#tactical.connect(this.incidentId()));
    const timer = setInterval(() => this.$now.set(new Date()), 15_000);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  protected send(event: BoardEventInput) {
    if (event.type === 'MILESTONE' || event.type === 'VOID_MILESTONE') return;
    void this.panel.outbox.enqueue(this.incidentId(), event);
  }

  /** La fuerza de tarea sale por la misma cola sin señal; devuelve el id del evento (para recordar un descanso). */
  protected readonly sendTaskForce = async (event: TaskForceEventInput): Promise<string | null> => (await this.panel.outbox.enqueue(this.incidentId(), event)).id;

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
