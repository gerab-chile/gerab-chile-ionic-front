import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { catchError, filter, map, of, switchMap } from 'rxjs';
import { RealtimeService } from 'src/app/core/services/realtime';
import { readApiError } from 'src/app/core/utils';
import { OfficerApi } from './officer.api';
import { CommandPanel, IncidentMilestoneType } from './officer.models';
import { OfficerOutbox, QueuedCommandEvent } from './officer-outbox';

const REFRESH_MS = 5000;

/** Un hito en la grilla: del panel, o marcado en el celular y todavía en camino (`pending`). */
export type MilestoneMark = Readonly<{ occurredAt: string; eventId: string | null; pending: boolean }>;

/**
 * El panel de una emergencia (contrato 11): `GET command-panel` cada 5 s con ETag, más lo que el oficial marcó en el
 * celular y todavía no llega (cola sin señal) o llegó pero el panel aún no lo trae. Así el botón queda verde al tiro,
 * con o sin señal.
 */
@Injectable()
export class OfficerPanelStore {
  readonly #api = inject(OfficerApi);
  readonly outbox = inject(OfficerOutbox);

  readonly $incidentId = signal<string | null>(null);
  readonly $panel = signal<CommandPanel | null>(null);
  /** Hora en que llegó la última respuesta del panel: lo aceptado antes ya viene en él. */
  readonly #panelAt = signal(0);
  readonly $panelAt = this.#panelAt.asReadonly();
  readonly $loadError = signal<'not-found' | 'forbidden' | 'offline' | null>(null);
  /** Segundos desde que se recibió el llamado. */
  readonly $elapsed = signal(0);

  /** Lo de esta emergencia que el panel todavía no refleja: en la cola o recién aceptado. */
  readonly #local = computed<readonly QueuedCommandEvent[]>(() => {
    const id = this.$incidentId();
    const panelAt = this.#panelAt();
    const settled = this.outbox.$settled().filter((entry) => entry.at > panelAt - REFRESH_MS).map((entry) => entry.item);
    return [...settled, ...this.outbox.$events()].filter((item) => item.incidentId === id);
  });

  readonly $isCommander = computed(() => !!this.$panel()?.me.isCommander || this.#local().some((item) => item.event.type === 'TAKE_COMMAND'));

  readonly $milestones = computed(() => {
    const marks = new Map<IncidentMilestoneType, MilestoneMark>();
    for (const milestone of this.$panel()?.milestones ?? []) marks.set(milestone.type, { occurredAt: milestone.occurredAt, eventId: milestone.eventId, pending: false });
    for (const { event } of this.#local()) {
      if (event.type === 'MILESTONE' && event.milestone) {
        const current = marks.get(event.milestone);
        if (!current || current.occurredAt < event.occurredAt) marks.set(event.milestone, { occurredAt: event.occurredAt, eventId: null, pending: true });
      }
      if (event.type === 'VOID_MILESTONE') {
        for (const [type, mark] of marks) if (mark.eventId === event.voidsEventId) marks.delete(type);
      }
    }
    return marks;
  });

  constructor() {
    // Contrato 17: la sala de la emergencia avisa qué cambió; sin conexión, cada 5 s como antes.
    const ticks = inject(RealtimeService).watch({ rooms: () => [this.$incidentId() ? `incident:${this.$incidentId()}` : ''], pollMs: REFRESH_MS });
    toObservable(this.$incidentId)
      .pipe(
        filter((id): id is string => !!id),
        switchMap((id) =>
          ticks.pipe(
            switchMap(() =>
              this.#api.panel(id).pipe(
                map((panel) => ({ panel, error: null })),
                catchError((error: unknown) => of({ panel: null, error })),
              ),
            ),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe(({ panel, error }) => {
        if (panel) {
          this.$panel.set(panel);
          this.#panelAt.set(Date.now());
          this.$loadError.set(null);
          return;
        }
        const { status } = readApiError(error);
        this.$loadError.set(status === 404 ? 'not-found' : status === 403 ? 'forbidden' : 'offline');
      });

    const tick = () => {
      const received = this.$panel()?.incident.receivedAt;
      this.$elapsed.set(received ? Math.max(0, Math.floor((Date.now() - Date.parse(received)) / 1000)) : 0);
    };
    const clock = setInterval(tick, 1000);
    inject(DestroyRef).onDestroy(() => clearInterval(clock));
  }

  connect(incidentId: string) {
    if (incidentId === this.$incidentId()) return;
    this.$panel.set(null);
    this.$incidentId.set(incidentId);
  }

  /** Vuelve a pedir el panel ahora (después de confirmar la clave, por ejemplo). */
  refresh() {
    const id = this.$incidentId();
    if (!id) return;
    this.#api.panel(id).subscribe({
      next: (panel) => {
        this.$panel.set(panel);
        this.#panelAt.set(Date.now());
      },
      error: () => undefined,
    });
  }
}
