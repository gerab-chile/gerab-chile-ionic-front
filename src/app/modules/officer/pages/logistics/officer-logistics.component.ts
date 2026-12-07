import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, input, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { applyPendingLogistics, LOGISTICS_EVENT_TYPES, LOGISTICS_REJECTION_LABELS, LOGISTICS_WARNING_LABELS, LogisticsComponent, LogisticsEventInput, LogisticsStore, LogisticsTab, PendingLogisticsEvent } from 'src/app/shared/logistics';
import { ButtonComponent, IconComponent, NoticeComponent, SKELETONS, TopBarComponent } from 'src/ui';
import { OfficerOutbox } from '../../data-access/officer-outbox';

/**
 * «Logística» en el celular (contrato 54): para el jefe de logística nombrado, quien está a cargo y los voluntarios con
 * una tarea de logística (ellos ven la versión LIMITED). Lo marcado sale por la cola sin señal del oficial. El push
 * `LOGISTICS` abre aquí.
 */
@Component({
  selector: 'app-officer-logistics',
  imports: [...SKELETONS, ButtonComponent, IconComponent, LogisticsComponent, NoticeComponent, TopBarComponent],
  providers: [LogisticsStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'ion-page bg-background' },
  template: `
    <app-top-bar title="Logística" backLabel="Volver" (back)="back()" />
    <div class="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-4">
      @if (outbox.$offline() && $pending()) {
        <app-notice variant="warning" icon="wifi-off">Sin señal. {{ $pending() === 1 ? 'Queda 1 dato' : 'Quedan ' + $pending() + ' datos' }} por enviar; se envían solos al recuperarla.</app-notice>
      }
      @for (rejection of $rejections(); track $index) {
        <app-notice variant="warning" dismissible (dismissed)="outbox.dismissRejections()">No se registró: {{ rejectionText(rejection.code) }}</app-notice>
      }
      @for (warning of $warnings(); track $index) {
        <app-notice variant="info" dismissible (dismissed)="outbox.dismissWarnings()">{{ warning }}</app-notice>
      }
      @if ($logistics(); as logistics) {
        <app-logistics [logistics]="logistics" [incidentId]="incidentId()" [now]="$now()" [editable]="!logistics.frozen" [tab]="$tab()" [send]="send" />
      } @else if (store.$failed()) {
        <app-notice variant="critical">No pudimos abrir la logística. Revisa la conexión o pide acceso a quien está a cargo.</app-notice>
        <button app-button type="button" variant="tonal" class="self-start" (click)="store.refresh()"><app-icon name="rotate-ccw" [size]="20" />Reintentar</button>
      } @else {
        <div role="status"><span class="sr-only">Cargando la logística…</span><app-skeleton size="3xl" shape="card" /></div>
      }
    </div>
  `,
})
export class OfficerLogisticsComponent {
  readonly #router = inject(Router);
  readonly #route = inject(ActivatedRoute);
  protected readonly store = inject(LogisticsStore);
  protected readonly outbox = inject(OfficerOutbox);

  readonly incidentId = input.required<string>();
  /** `?tab=tasks` abre una pestaña (desde el push o el inicio). */
  readonly tab = input<string | undefined>();

  protected readonly $now = signal(Date.now());
  protected readonly $tab = computed(() => (['summary', 'water', 'supply', 'fuel', 'material', 'donations', 'tasks'].includes(this.tab() ?? '') ? (this.tab() as LogisticsTab) : 'summary'));
  protected readonly $logistics = computed(() => {
    const logistics = this.store.$logistics();
    if (!logistics) return null;
    const fetchedAt = this.store.$fetchedAt();
    const settled = this.outbox.$settled().filter((entry) => entry.at > fetchedAt - 5_000).map((entry) => entry.item);
    const pending: PendingLogisticsEvent[] = [...settled, ...this.outbox.$events()]
      .filter((item) => item.incidentId === this.incidentId() && LOGISTICS_EVENT_TYPES.has(item.event.type))
      .map((item) => ({ id: item.event.id, occurredAt: item.event.occurredAt, event: item.event as unknown as LogisticsEventInput }));
    return applyPendingLogistics(logistics, pending, 'Tú');
  });
  protected readonly $pending = computed(() => this.outbox.$events().filter((item) => item.incidentId === this.incidentId() && LOGISTICS_EVENT_TYPES.has(item.event.type)).length);
  protected readonly $rejections = computed(() => this.outbox.$rejections().filter((item) => item.incidentId === this.incidentId() && item.label === 'Logística'));
  protected readonly $warnings = computed(() =>
    this.outbox
      .$warnings()
      .filter((item) => item.incidentId === this.incidentId() && LOGISTICS_EVENT_TYPES.has(item.event.type))
      .flatMap((item) => item.warnings.map((code) => (LOGISTICS_WARNING_LABELS as Record<string, string>)[code]).filter(Boolean)),
  );

  constructor() {
    effect(() => this.store.connect(this.incidentId()));
    const timer = setInterval(() => this.$now.set(Date.now()), 30_000);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  protected readonly send = async (event: LogisticsEventInput): Promise<string | null> => (await this.outbox.enqueue(this.incidentId(), event)).id;

  protected rejectionText(code: string): string {
    return LOGISTICS_REJECTION_LABELS[code] ?? 'el backend lo rechazó.';
  }

  protected back() {
    if (history.length > 1) history.back();
    else void this.#router.navigate(['..'], { relativeTo: this.#route });
  }
}
