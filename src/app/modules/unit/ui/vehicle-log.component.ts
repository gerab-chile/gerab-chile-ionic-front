import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { catchError, of, startWith, switchMap, timer } from 'rxjs';
import { SectionLabelComponent } from 'src/ui';
import { clockTime, localEventText, UnitOutbox, VehicleLogEntry, VehicleTabletApi } from '../data-access';

type Row = Readonly<{ id: string; at: string; text: string; actor: string | null; critical: boolean; pending: boolean }>;

/**
 * «Bitácora de B-2 · se escribe sola · solo inserción» (`tablet-carro-03`): `GET /vehicle-tablet/dispatches/{id}/log`
 * cada 5 s y, encima, lo que sigue en la cola de la tablet con «Por enviar». La más nueva abajo, como en el mockup.
 */
/** Lo que el backend anota sin texto (por ejemplo, el despacho que hace la central). */
const UNTITLED_LOG_TEXT: Partial<Record<VehicleLogEntry['type'], string>> = {
  INCIDENT_CREATED: 'Emergencia creada',
  VEHICLE_DISPATCHED: 'Alarma de la central',
  PRE_ALERT_SENT: 'Preaviso',
};

@Component({
  selector: 'app-vehicle-log',
  imports: [SectionLabelComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex min-h-0 flex-col gap-2' },
  template: `
    <div class="flex items-baseline justify-between gap-2">
      <app-section-label>Bitácora de {{ $vehicleCode() }}</app-section-label>
      <span class="text-caption text-muted-foreground">Se escribe sola · solo inserción</span>
    </div>
    <ol class="flex min-h-0 flex-1 flex-col overflow-y-auto" aria-live="polite">
      @for (row of $rows(); track row.id; let first = $first) {
        <li class="flex gap-4 py-3" [class.border-t]="!first" [class.border-border]="!first">
          <time class="text-body-lg text-muted-foreground w-14 shrink-0 font-mono" [attr.datetime]="row.at">{{ clock(row.at) }}</time>
          <div class="flex min-w-0 flex-col">
            <p class="text-body-lg" [class.text-accent]="row.critical" [class.font-bold]="row.critical">{{ row.text }}</p>
            <p class="text-caption text-muted-foreground">
              {{ row.actor ?? 'Automático' }}{{ row.pending ? ' · por enviar' : '' }}
            </p>
          </div>
        </li>
      } @empty {
        <li class="text-body text-muted-foreground py-3">Todavía no hay registros.</li>
      }
    </ol>
  `,
})
export class VehicleLogComponent {
  readonly #api = inject(VehicleTabletApi);
  readonly #outbox = inject(UnitOutbox);
  readonly $dispatchId = input.required<string>({ alias: 'dispatchId' });
  readonly $vehicleCode = input.required<string>({ alias: 'vehicleCode' });

  protected readonly clock = clockTime;
  readonly #log = rxResource({
    params: () => this.$dispatchId(),
    stream: ({ params }) =>
      timer(0, 5000).pipe(
        switchMap(() => this.#api.log(params).pipe(catchError(() => of(null)))),
        startWith(null),
      ),
  });
  #last: readonly VehicleLogEntry[] = [];

  protected readonly $rows = computed<Row[]>(() => {
    const fetched = this.#log.value();
    if (fetched) this.#last = fetched;
    const sent: Row[] = this.#last
      .map((entry) => ({ id: entry.id, at: entry.occurredAt, text: entry.text ?? UNTITLED_LOG_TEXT[entry.type] ?? '', actor: entry.actor, critical: entry.category === 'CRITICAL', pending: false }))
      .filter((row) => row.text);
    const ids = new Set(sent.map((row) => row.id));
    // Lo que sigue en la cola («por enviar») y lo recién aceptado que la última lectura todavía no trae.
    const local = [...this.#outbox.$settled().map((entry) => ({ item: entry.item, pending: false })), ...this.#outbox.$queue().map((item) => ({ item, pending: true }))];
    const pending: Row[] = local
      .filter(({ item }) => item.event.dispatchId === this.$dispatchId() && !ids.has(item.event.id))
      .map(({ item: { event }, pending }) => ({ id: event.id, at: event.occurredAt, text: localEventText(event), actor: null, critical: event.type === 'NOTE' && !!event.critical, pending }));
    return [...sent, ...pending].sort((a, b) => a.at.localeCompare(b.at));
  });
}
