import { computed, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, EMPTY, exhaustMap, merge, Observable, Subject, tap } from 'rxjs';
import { RealtimeService } from 'src/app/core/services/realtime';
import { applyPendingVictims, Hospital, MassCasualty, MassCasualtyEventInput, MassCasualtyMode } from './mass-casualty';
import { MassCasualtyApi } from './mass-casualty.api';
import { MassCasualtyOutbox } from './mass-casualty.outbox';

const POLL_MS = 30_000;

/**
 * Las víctimas de una emergencia (contrato 68) para el voluntario, el mando, la tablet de mando y la central: se pide al
 * abrir y con cada `mass-casualty.updated` (salas `incident:<id>` y del cuerpo) o `tactical-map.updated` (las áreas por
 * color). `$view` es la lista del backend con lo que sigue en la cola de este equipo encima. Se provee en la pantalla y
 * se conecta con `connect(id)`.
 */
@Injectable()
export class MassCasualtyStore {
  readonly #api = inject(MassCasualtyApi);
  readonly #realtime = inject(RealtimeService);
  readonly outbox = inject(MassCasualtyOutbox);
  readonly #incidentId = signal<string | null>(null);
  readonly #reload = new Subject<void>();
  /** Lo último que respondió el backend. */
  readonly $data = signal<MassCasualty | null>(null);
  readonly $failed = signal(false);
  /** 403 NOT_ALLOWED: quien lee no está en la emergencia. */
  readonly $forbidden = signal(false);
  readonly $hospitals = signal<readonly Hospital[]>([]);
  /** El modo activo. */
  readonly $active = computed(() => !!this.$data()?.active);
  /** La lista con lo pendiente de este equipo encima. */
  readonly $view = computed<MassCasualty | null>(() => {
    const data = this.$data();
    const id = this.#incidentId();
    if (!data || !id) return data;
    return applyPendingVictims(data, this.outbox.$pending().filter((item) => item.incidentId === id), this.$hospitals());
  });

  constructor() {
    const ticks = this.#realtime.watch({
      rooms: () => [this.#incidentId() ? `incident:${this.#incidentId()}` : '', this.#incidentId() ? this.#realtime.tenantRoom() : ''],
      types: ['mass-casualty.updated', 'tactical-map.updated'],
      pollMs: POLL_MS,
    });
    merge(ticks, this.#reload)
      .pipe(
        exhaustMap(() => this.#load()),
        takeUntilDestroyed(),
      )
      .subscribe();
  }

  connect(incidentId: string) {
    if (incidentId === this.#incidentId()) return;
    this.#incidentId.set(incidentId);
    this.$data.set(null);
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

  /** Los hospitales del cuerpo para el traslado (los más usados primero). Se piden una vez. */
  loadHospitals() {
    if (this.$hospitals().length) return;
    this.#api.hospitals().subscribe({ next: (list) => this.$hospitals.set(list.filter((h) => !h.archived)), error: () => undefined });
  }

  /** Activar o desactivar el modo (la central, el mando y la tablet de mando). */
  setMode(active: boolean, note?: string | null): Observable<MassCasualtyMode> {
    return this.#api.setMode(this.#id(), active, note).pipe(
      tap((mode) => {
        this.$data.update((data) => (data ? { ...data, active: mode.active, since: mode.since, activatedBy: mode.activatedBy, counts: mode.counts } : data));
        this.#reload.next();
      }),
    );
  }

  /** Por la cola sin señal: se ve al tiro en `$view` y sale en el próximo lote. */
  send(input: MassCasualtyEventInput, occurredAt?: string) {
    return this.outbox.enqueue(this.#id(), input, occurredAt);
  }

  #id(): string {
    const id = this.#incidentId();
    if (!id) throw new Error('MassCasualtyStore sin emergencia');
    return id;
  }

  #load(): Observable<unknown> {
    const id = this.#incidentId();
    if (!id) return EMPTY;
    return this.#api.get(id).pipe(
      tap((data) => {
        if (id !== this.#incidentId()) return;
        this.$data.set(data);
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
