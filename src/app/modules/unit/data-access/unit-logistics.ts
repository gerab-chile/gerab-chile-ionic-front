import { computed, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, EMPTY, exhaustMap, tap } from 'rxjs';
import { RealtimeService } from 'src/app/core/services/realtime';
import { applyPendingLogistics, LOGISTICS_EVENT_TYPES, LogisticsEventInput, NEXT_STEP, PendingLogisticsEvent, UnitLogistics } from 'src/app/shared/logistics/logistics';
import { UnitOutbox } from './unit-outbox';
import { UnitStore } from './unit.store';
import { VehicleTabletApi, VehicleTabletLogistics } from './vehicle-tablet.api';

const POLL_MS = 30_000;

/**
 * La logística en la tablet del carro (contrato 54): lo de su carro (la vuelta si es cisterna, sus pedidos y entregas) y,
 * si es el puesto de mando, el panel entero. Se pide con `If-None-Match` al abrir y con cada `logistics.updated`; lo
 * marcado en la tablet se ve encima al instante, también sin señal.
 */
@Injectable()
export class UnitLogisticsStore {
  readonly #api = inject(VehicleTabletApi);
  readonly #outbox = inject(UnitOutbox);
  readonly #store = inject(UnitStore);
  readonly #saved = signal<Readonly<{ incidentId: string; etag: string | null; logistics: VehicleTabletLogistics; at: number }> | null>(null);
  readonly #incidentId = computed(() => this.#store.$dispatch()?.incident.id ?? null);

  readonly $fetchedAt = computed(() => this.#saved()?.at ?? Date.now());
  readonly #pending = computed<PendingLogisticsEvent[]>(() => {
    const dispatchId = this.#store.$dispatch()?.dispatchId;
    return this.#outbox
      .$queue()
      .filter(({ event }) => event.dispatchId === dispatchId && LOGISTICS_EVENT_TYPES.has(event.type))
      .map(({ event }) => ({ id: event.id, occurredAt: event.occurredAt, event: event as unknown as LogisticsEventInput }));
  });
  /** Lo de este carro, con su vuelta y sus pedidos pendientes encima. */
  readonly $unit = computed<UnitLogistics | null>(() => {
    const saved = this.#saved();
    if (!saved || saved.incidentId !== this.#incidentId()) return null;
    const unit = saved.logistics.unit;
    const dispatchId = this.#store.$dispatch()?.dispatchId;
    let tanker = unit.tanker;
    let requests = unit.requests;
    for (const { id, occurredAt, event } of this.#pending()) {
      if (event.type === 'TANKER_CYCLE_MARKED' && tanker && event.logistics.step) {
        const after = { AT_POINT: 'AT_POINT', LOADED: 'LOADED', DELIVERING: 'DELIVERING', EMPTY: 'IDLE' } as const;
        tanker = { ...tanker, state: after[event.logistics.step], since: occurredAt, pointId: event.logistics.pointId ?? tanker.pointId, cycles: tanker.cycles + (event.logistics.step === 'EMPTY' ? 1 : 0) };
      }
      if (event.type === 'LOGISTICS_REQUESTED' && !requests.some((request) => request.id === id))
        requests = [
          { id, kind: (event.logistics.kind ?? 'OTHER') as never, quantity: event.logistics.quantity ?? null, note: event.logistics.note ?? null, status: 'PENDING', requestedAt: occurredAt, updatedAt: occurredAt, requestedBy: 'VEHICLE_TABLET', requestedByName: null, label: this.#store.$state()?.vehicle.code ?? 'Carro', targetKind: 'DISPATCH', dispatchId: dispatchId ?? null, externalUnitId: null, sectorId: null, people: null, institution: null },
          ...requests,
        ];
    }
    return { ...unit, tanker, requests };
  });
  readonly $commandPost = computed(() => this.#saved()?.logistics.commandPost ?? false);
  /** El panel entero (solo el puesto de mando), con lo marcado encima. */
  readonly $panel = computed(() => {
    const panel = this.#saved()?.incidentId === this.#incidentId() ? this.#saved()?.logistics.panel : null;
    return panel ? applyPendingLogistics(panel, this.#pending(), this.#store.$state()?.vehicle.code ?? null) : null;
  });
  readonly $failed = signal(false);

  constructor() {
    inject(RealtimeService)
      .watch({
        rooms: () => [this.#incidentId() ? `incident:${this.#incidentId()}` : ''],
        types: ['logistics.updated', 'task-force.updated', 'dispatch.status-changed', 'attendance.changed'],
        pollMs: POLL_MS,
      })
      .pipe(
        exhaustMap(() => {
          const incidentId = this.#incidentId();
          if (!incidentId) return EMPTY;
          const saved = this.#saved();
          return this.#api.logistics(incidentId, saved?.incidentId === incidentId ? saved.etag : null).pipe(
            tap((result) => {
              if (result && result.logistics.unit.incidentId === this.#incidentId()) this.#saved.set({ incidentId, etag: result.etag, logistics: result.logistics, at: Date.now() });
              this.$failed.set(false);
            }),
            catchError(() => {
              this.$failed.set(!this.#saved());
              return EMPTY;
            }),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe();
  }

  /** Sale por la cola de la tablet (en reposo, solo la carga de combustible). */
  readonly send = async (event: LogisticsEventInput): Promise<string | null> => {
    if (!this.#store.$dispatch()) {
      if (event.type !== 'FUEL_LOADED') return null;
      this.#store.event(event as never);
      return 'queued';
    }
    const id = crypto.randomUUID();
    this.#store.eventWithId(id, event as never);
    return id;
  };

  /** El paso que sigue en la vuelta de la cisterna. */
  readonly $next = computed(() => {
    const tanker = this.$unit()?.tanker;
    return tanker ? NEXT_STEP[tanker.state] : null;
  });
}
