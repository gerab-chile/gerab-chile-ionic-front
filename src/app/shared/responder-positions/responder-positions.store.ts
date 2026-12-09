import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, EMPTY, exhaustMap, filter, merge, Subject, tap } from 'rxjs';
import { RealtimeService } from 'src/app/core/services/realtime';
import { applyLive, lastSeenTexts, LivePosition, ResponderPositions, responderShapes, statusAt } from './responder-positions';
import { ResponderPositionsApi } from './responder-positions.api';

const TRAIL_MINUTES = 60;

/**
 * Las posiciones de los voluntarios de una emergencia para el mando (contrato 57): la lista al conectar y con cada
 * `responder-tracking.updated`; los puntos se mueven con `responder-positions.updated` (cada 5 s como mucho) sin volver a
 * pedirla. Cada 15 s se recalcula el estado con la hora (STALE y LOST no llegan por evento). Sala `responders:<id>`.
 */
@Injectable()
export class ResponderPositionsStore {
  readonly #api = inject(ResponderPositionsApi);
  readonly #incidentId = signal<string | null>(null);
  readonly #reload = new Subject<void>();
  readonly $data = signal<ResponderPositions | null>(null);
  readonly $now = signal(Date.now());
  /** Quienes están compartiendo (los que terminaron hace poco también, hasta que salen del mapa). */
  readonly $people = computed(() => this.$data()?.people ?? []);
  /** Contrato 58: la persona de «Ver en el mapa» (`?responder=`), marcada y con el mapa sobre ella. */
  readonly $selectedId = signal<string | null>(null);
  readonly $shapes = computed(() => responderShapes(this.$people(), this.$now(), this.$selectedId()));
  readonly $focus = computed(() => {
    const id = this.$selectedId();
    const last = id ? this.$people().find((p) => p.firefighterId === id)?.last : null;
    return last ? { lat: last.lat, lng: last.lng } : null;
  });
  /** firefighterId → la persona, para el control de personal y el MAYDAY. */
  readonly $byId = computed(() => new Map(this.$people().map((p) => [p.firefighterId, p])));
  readonly $lastSeen = computed(() => lastSeenTexts(this.$people(), this.$now()));
  readonly $counts = computed(() => {
    const now = this.$now();
    const statuses = this.$people().map((p) => statusAt(p, now));
    return { live: statuses.filter((s) => s === 'LIVE').length, lost: statuses.filter((s) => s === 'STALE' || s === 'LOST').length, total: statuses.filter((s) => s !== 'ENDED').length };
  });

  constructor() {
    const realtime = inject(RealtimeService);
    const room = () => (this.#incidentId() ? `responders:${this.#incidentId()}` : '');
    const ticks = realtime.watch({ rooms: () => [room()], types: ['responder-tracking.updated'], pollMs: 60_000 });
    merge(ticks, this.#reload)
      .pipe(
        exhaustMap(() => {
          const id = this.#incidentId();
          if (!id) return EMPTY;
          return this.#api.positions(id, TRAIL_MINUTES).pipe(
            tap((data) => this.$data.set(data)),
            catchError(() => EMPTY),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe();
    realtime.events$
      .pipe(
        filter((event) => event.type === 'responder-positions.updated' && event.room === room()),
        takeUntilDestroyed(),
      )
      .subscribe((event) => {
        const live = ((event.data as { positions?: LivePosition[] } | null)?.positions ?? []) as LivePosition[];
        this.$data.update((data) => (data ? applyLive(data, live, TRAIL_MINUTES) : data));
        this.$now.set(Date.now());
      });
    const timer = setInterval(() => this.$now.set(Date.now()), 15_000);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  connect(incidentId: string) {
    if (incidentId === this.#incidentId()) return;
    this.#incidentId.set(incidentId);
    this.$data.set(null);
    this.#reload.next();
  }
}
