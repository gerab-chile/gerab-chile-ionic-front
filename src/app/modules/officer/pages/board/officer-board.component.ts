import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, input, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { applyPending, BOARD_WARNING_LABELS, BoardEventInput, CommandBoardComponent, CommandBoardStore, PendingBoardEvent } from 'src/app/shared/command-board';
import { PersonnelStore, PersonnelSummaryComponent } from 'src/app/shared/personnel';
import { OfficerMaydayComponent } from '../../ui/officer-mayday.component';
import { ButtonComponent, IconComponent, NoticeComponent, SKELETONS, TopBarComponent } from 'src/ui';
import { COMMAND_REJECTION_LABELS, OfficerPanelStore, stopwatch } from '../../data-access';

const BOARD_TYPES = new Set(['TASK_ASSIGNED', 'TASK_CLEARED', 'REASSESSED', 'COMMAND_TRANSFERRED', 'COMMAND_REQUESTED', 'ORG_POSITION_SET', 'ORG_GROUP_SAVED', 'ORG_GROUP_REMOVED', 'INITIAL_REPORT_SAVED']);

/**
 * «Tablero de mando» del oficial (T-056, contrato 34): el de `tablet-comando-01` apilado en el celular, sin el mapa (va
 * en «Mapa táctico») ni los hitos (van en el panel). Solo quien está a cargo lo cambia; todo sale por su cola sin señal
 * y se ve al instante.
 */
@Component({
  selector: 'app-officer-board',
  imports: [...SKELETONS, ButtonComponent, CommandBoardComponent, IconComponent, NoticeComponent, OfficerMaydayComponent, PersonnelSummaryComponent, RouterLink, TopBarComponent],
  providers: [OfficerPanelStore, CommandBoardStore, PersonnelStore],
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
          (send)="send($event)">
          <app-personnel-summary boardPersonnel [summary]="board.personnel" [now]="$now()" (open)="openPersonnel()" />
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
  protected readonly $rejections = computed(() => this.panel.outbox.$rejections().filter((item) => item.incidentId === this.incidentId() && (item.label === 'Tablero de mando' || item.label === 'MAYDAY')));
  protected readonly $warnings = computed(() =>
    this.panel.outbox
      .$warnings()
      .filter((item) => item.incidentId === this.incidentId() && BOARD_TYPES.has(item.event.type))
      .flatMap((item) => item.warnings.map((code) => BOARD_WARNING_LABELS[code]).filter(Boolean)),
  );

  constructor() {
    effect(() => this.panel.connect(this.incidentId()));
    effect(() => this.store.connect(this.incidentId()));
    const personnel = inject(PersonnelStore);
    effect(() => personnel.connect(this.incidentId()));
    const timer = setInterval(() => this.$now.set(new Date()), 15_000);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  protected send(event: BoardEventInput) {
    if (event.type === 'MILESTONE' || event.type === 'VOID_MILESTONE') return;
    void this.panel.outbox.enqueue(this.incidentId(), event);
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
