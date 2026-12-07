import { inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, EMPTY, exhaustMap, merge, Observable, Subject, tap } from 'rxjs';
import { RealtimeService } from 'src/app/core/services/realtime';
import { Logistics } from './logistics';
import { LogisticsApi } from './logistics.api';

const POLL_MS = 30_000;

/**
 * La logística de una emergencia con sesión (contrato 54): se pide al abrir y con cada `logistics.updated` de la sala
 * `incident:<id>` (y los cambios de carros y de la fuerza de tarea, que mueven las cisternas y los equipos). Se provee en
 * la pantalla y se conecta con `connect(id)`. `$fetchedAt` es la hora de la lectura: «sin comer» sigue corriendo.
 */
@Injectable()
export class LogisticsStore {
  readonly #api = inject(LogisticsApi);
  readonly #incidentId = signal<string | null>(null);
  readonly #reload = new Subject<void>();
  readonly $logistics = signal<Logistics | null>(null);
  readonly $fetchedAt = signal(Date.now());
  readonly $failed = signal(false);

  constructor() {
    const ticks = inject(RealtimeService).watch({
      rooms: () => [this.#incidentId() ? `incident:${this.#incidentId()}` : ''],
      types: ['logistics.updated', 'task-force.updated', 'command-board.updated', 'dispatch.status-changed', 'attendance.changed'],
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
    this.$logistics.set(null);
    this.#reload.next();
  }

  refresh() {
    this.#reload.next();
  }

  #load(): Observable<unknown> {
    const id = this.#incidentId();
    if (!id) return EMPTY;
    return this.#api.get(id).pipe(
      tap((logistics) => {
        if (logistics.incidentId !== this.#incidentId()) return;
        this.$logistics.set(logistics);
        this.$fetchedAt.set(Date.now());
        this.$failed.set(false);
      }),
      catchError(() => {
        this.$failed.set(!this.$logistics());
        return EMPTY;
      }),
    );
  }
}
