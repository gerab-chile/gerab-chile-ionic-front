import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, EMPTY, exhaustMap, merge, Observable, Subject, tap } from 'rxjs';
import { RealtimeService } from 'src/app/core/services/realtime';
import { applyPendingRehab, HealthRow, healthAlerts, healthRow, HighImpact, HighImpactReason, RehabEventInput, ResponderHealth, sortRows, WellbeingOffer } from './responder-health';
import { ResponderHealthApi } from './responder-health.api';
import { ResponderHealthOutbox } from './responder-health.outbox';

const POLL_MS = 30_000;
const TICK_MS = 15_000;

/**
 * La salud del bombero de una emergencia (contrato 70) para el mando, la tablet de mando, la central y el encargado de
 * rehabilitación: se pide al abrir y con cada `responder-health.updated` (como mucho uno cada 2 s) o
 * `tactical-map.updated` (los lugares de rehabilitación). `$rows` es la lista con el reloj corriendo en el equipo y lo que
 * sigue en la cola encima. Se provee en la pantalla y se conecta con `connect(id)`.
 */
@Injectable()
export class ResponderHealthStore {
  readonly #api = inject(ResponderHealthApi);
  readonly #realtime = inject(RealtimeService);
  readonly outbox = inject(ResponderHealthOutbox);
  readonly #incidentId = signal<string | null>(null);
  readonly #reload = new Subject<void>();
  readonly #fetchedAt = signal(Date.now());
  #lastKey = '';
  readonly $now = signal(Date.now());
  readonly $data = signal<ResponderHealth | null>(null);
  readonly $failed = signal(false);
  readonly $forbidden = signal(false);

  readonly $enabled = computed(() => !!this.$data()?.enabled);
  /** Lo del backend con lo pendiente de este equipo encima. */
  readonly $view = computed<ResponderHealth | null>(() => {
    const data = this.$data();
    const id = this.#incidentId();
    if (!data?.enabled || !data.settings || !id) return data;
    return applyPendingRehab(
      data,
      this.outbox.$pending().filter((item) => item.incidentId === id),
      data.settings.minRestMinutes,
    );
  });
  readonly $rows = computed<readonly HealthRow[]>(() => {
    const data = this.$view();
    if (!data?.enabled || !data.settings) return [];
    const pending = new Set(this.outbox.$pending().map((item) => item.firefighterId));
    return sortRows(data.people.map((person) => healthRow(person, data.settings!, this.$now(), this.#fetchedAt(), data.frozenAt, pending.has(person.firefighterId))));
  });
  /** «Salud · 2»: quien tiene que rotar o no puede volver. */
  readonly $alerts = computed(() => healthAlerts(this.$rows()));
  readonly $highImpact = computed(() => this.$data()?.highImpact ?? null);

  constructor() {
    const ticks = this.#realtime.watch({
      rooms: () => [this.#incidentId() ? `incident:${this.#incidentId()}` : ''],
      types: ['responder-health.updated', 'tactical-map.updated'],
      pollMs: POLL_MS,
    });
    merge(ticks, this.#reload)
      .pipe(
        exhaustMap(() => this.#load()),
        takeUntilDestroyed(),
      )
      .subscribe();
    const timer = setInterval(() => this.$now.set(Date.now()), TICK_MS);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  connect(incidentId: string) {
    if (incidentId === this.#incidentId()) return;
    this.#incidentId.set(incidentId);
    this.$data.set(null);
    this.#lastKey = '';
    this.$failed.set(false);
    this.$forbidden.set(false);
    this.#reload.next();
  }

  refresh() {
    this.#reload.next();
  }

  incidentId(): string | null {
    return this.#incidentId();
  }

  /** Por la cola sin señal: se ve al tiro en `$rows` y sale en el próximo lote. */
  send(input: RehabEventInput, firefighterId: string | null) {
    return this.outbox.enqueue(this.#id(), input, firefighterId);
  }

  setHighImpact(marked: boolean, reasons: readonly HighImpactReason[], text?: string | null): Observable<HighImpact> {
    return this.#api.setHighImpact(this.#id(), { marked, reasons, text }).pipe(tap((highImpact) => this.#patchHighImpact(highImpact)));
  }

  offer(): Observable<WellbeingOffer> {
    return this.#api.offer(this.#id()).pipe(tap(() => this.#reload.next()));
  }

  dismissOffer(): Observable<HighImpact> {
    return this.#api.dismissOffer(this.#id()).pipe(tap((highImpact) => this.#patchHighImpact(highImpact)));
  }

  #patchHighImpact(highImpact: HighImpact) {
    this.$data.update((data) => (data ? { ...data, highImpact } : data));
  }

  #id(): string {
    const id = this.#incidentId();
    if (!id) throw new Error('ResponderHealthStore sin emergencia');
    return id;
  }

  #load(): Observable<unknown> {
    const id = this.#incidentId();
    if (!id) return EMPTY;
    return this.#api.get(id).pipe(
      tap((data) => {
        if (id !== this.#incidentId()) return;
        // Un 304 (ETag) entrega la misma lectura: los minutos son de la hora en que llegó, y el reloj sigue desde ahí.
        const key = JSON.stringify(data);
        if (key === this.#lastKey && this.$data()) return;
        this.#lastKey = key;
        this.$data.set(data);
        this.#fetchedAt.set(Date.now());
        this.$now.set(Date.now());
        this.$failed.set(false);
        this.$forbidden.set(false);
      }),
      catchError((error: { status?: number }) => {
        if (error?.status === 403) this.$forbidden.set(true);
        this.$failed.set(!this.$data());
        return EMPTY;
      }),
    );
  }
}
