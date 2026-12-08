import { ResponderPositionsStore } from 'src/app/shared/responder-positions';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, input, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { CommandBoardStore, taskText } from 'src/app/shared/command-board';
import {
  applyPendingPersonnel,
  PendingPersonnelEvent,
  PERSONNEL_EVENT_TYPES,
  PERSONNEL_WARNING_LABELS,
  PersonnelBoardComponent,
  PersonnelEventInput,
  PersonnelStore,
  PersonnelUnitTask,
} from 'src/app/shared/personnel';
import { ButtonComponent, IconComponent, NoticeComponent, SKELETONS, TopBarComponent } from 'src/ui';
import { COMMAND_REJECTION_LABELS, OfficerPanelStore } from '../../data-access';
import { OfficerMaydayComponent } from '../../ui/officer-mayday.component';

/**
 * «Personal y ERA» del oficial (T-057, contrato 35): `tablet-comando-02` apilado en el celular. Cualquier oficial de la
 * emergencia anota entradas, lecturas y salidas con ERA; el control de personal lo hacen quien está a cargo y, con SCI
 * completo, el oficial de seguridad. Todo sale por su cola sin señal y se ve al instante.
 */
@Component({
  selector: 'app-officer-personnel',
  imports: [...SKELETONS, ButtonComponent, IconComponent, NoticeComponent, OfficerMaydayComponent, PersonnelBoardComponent, TopBarComponent],
  providers: [OfficerPanelStore, PersonnelStore, CommandBoardStore, ResponderPositionsStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'ion-page bg-background' },
  template: `
    <app-top-bar title="Personal y ERA" backLabel="Panel" (back)="back()" />
    <div class="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-4">
      <app-officer-mayday #mayday [incidentId]="incidentId()" />
      @for (rejection of $rejections(); track $index) {
        <app-notice variant="warning" dismissible (dismissed)="panel.outbox.dismissRejections()">«{{ rejection.label }}» no se registró: {{ rejectionText(rejection.code) }}</app-notice>
      }
      @for (warning of $warnings(); track $index) {
        <app-notice variant="info" dismissible (dismissed)="panel.outbox.dismissWarnings()">{{ warning }}</app-notice>
      }
      @if ($personnel(); as personnel) {
        @if (!$canAccount() && !personnel.frozen) {
          <app-notice variant="info">El control de personal lo hace quien está a cargo. Tú puedes anotar entradas, lecturas y salidas con ERA.</app-notice>
        }
        <app-personnel-board layout="stacked" [personnel]="personnel" [now]="$now()" [lastSeen]="positions.$lastSeen()" [tasks]="$tasks()" [canAccount]="$canAccount()" [canEra]="true" [mayday]="true" [inMayday]="mayday.$inMayday()" (send)="send($event)" (declareMayday)="mayday.declare([$event])" />
      } @else if (store.$failed()) {
        <app-notice variant="critical">No pudimos abrir el control de personal. Revisa la conexión.</app-notice>
        <button app-button type="button" variant="tonal" (click)="store.refresh()"><app-icon name="rotate-ccw" [size]="20" />Reintentar</button>
      } @else {
        <div role="status"><span class="sr-only">Cargando el control de personal…</span><app-skeleton size="3xl" shape="card" /></div>
      }
    </div>
  `,
})
export class OfficerPersonnelComponent {
  readonly #router = inject(Router);
  readonly #route = inject(ActivatedRoute);
  protected readonly panel = inject(OfficerPanelStore);
  protected readonly store = inject(PersonnelStore);
  readonly #board = inject(CommandBoardStore);

  readonly incidentId = input.required<string>();

  protected readonly $now = signal(new Date());
  protected readonly $tasks = computed<Record<string, PersonnelUnitTask>>(() =>
    Object.fromEntries((this.#board.$board()?.units ?? []).filter((unit) => unit.task).map((unit) => [unit.dispatchId, { kind: unit.task!.kind, text: taskText(unit.task) }])),
  );
  /** Quien está a cargo o, con SCI completo, el oficial de seguridad del organigrama. */
  protected readonly $canAccount = computed(() => {
    if (this.panel.$isCommander()) return true;
    const board = this.#board.$board();
    const me = this.panel.$panel()?.me.firefighterId;
    return !!me && board?.command.effectiveSci === 'FULL' && board.orgChart.positions.some((item) => item.position === 'SAFETY_OFFICER' && item.firefighterId === me);
  });
  protected readonly $personnel = computed(() => {
    const personnel = this.store.$personnel();
    if (!personnel) return null;
    const id = this.incidentId();
    const updatedAt = personnel.updatedAt ? Date.parse(personnel.updatedAt) : 0;
    const settled = this.panel.outbox.$settled().filter((entry) => entry.at > updatedAt).map((entry) => entry.item);
    const pending: PendingPersonnelEvent[] = [...settled, ...this.panel.outbox.$events()]
      .filter((item) => item.incidentId === id && PERSONNEL_EVENT_TYPES.has(item.event.type))
      .map((item) => ({ id: item.event.id, occurredAt: item.event.occurredAt, event: item.event as unknown as PersonnelEventInput }));
    const tasks = this.$tasks();
    return applyPendingPersonnel(personnel, pending, 'Tú', (dispatchId) => (dispatchId ? (tasks[dispatchId]?.kind ?? null) : null));
  });
  protected readonly $rejections = computed(() => this.panel.outbox.$rejections().filter((item) => item.incidentId === this.incidentId() && (item.label === 'Personal y ERA' || item.label === 'MAYDAY')));
  protected readonly $warnings = computed(() =>
    this.panel.outbox
      .$warnings()
      .filter((item) => item.incidentId === this.incidentId() && PERSONNEL_EVENT_TYPES.has(item.event.type))
      .flatMap((item) => item.warnings.map((code) => PERSONNEL_WARNING_LABELS[code]).filter(Boolean)),
  );

  /** Contrato 57: la última posición de cada uno en el control de personal. */
  protected readonly positions = inject(ResponderPositionsStore);

  constructor() {
    effect(() => this.positions.connect(this.incidentId()));
    effect(() => this.panel.connect(this.incidentId()));
    effect(() => this.store.connect(this.incidentId()));
    effect(() => this.#board.connect(this.incidentId()));
    // La autonomía cambia cada segundo; basta con refrescarla cada 5.
    const timer = setInterval(() => this.$now.set(new Date()), 5_000);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  protected send(event: PersonnelEventInput) {
    void this.panel.outbox.enqueue(this.incidentId(), event);
  }

  protected rejectionText(code: string): string {
    return (COMMAND_REJECTION_LABELS as Record<string, string>)[code] ?? 'el backend lo rechazó.';
  }

  protected back() {
    void this.#router.navigate(['..'], { relativeTo: this.#route });
  }
}
