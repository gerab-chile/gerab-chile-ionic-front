import { inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, EMPTY, exhaustMap, merge, Observable, Subject, tap } from 'rxjs';
import { RealtimeService } from 'src/app/core/services/realtime';
import { Personnel } from './personnel';
import { PersonnelApi } from './personnel.api';

const POLL_MS = 20_000;

/**
 * El control de personal y de ERA de una emergencia con sesión (contrato 35): se pide al abrir y con cada
 * `personnel.updated`, `attendance.changed` y cambio de estado de un carro en la sala `incident:<id>`. Se provee en la
 * pantalla y se conecta con `connect(id)`.
 */
@Injectable()
export class PersonnelStore {
  readonly #api = inject(PersonnelApi);
  readonly #incidentId = signal<string | null>(null);
  readonly #reload = new Subject<void>();
  readonly $personnel = signal<Personnel | null>(null);
  readonly $failed = signal(false);

  constructor() {
    const ticks = inject(RealtimeService).watch({
      rooms: () => [this.#incidentId() ? `incident:${this.#incidentId()}` : ''],
      types: ['personnel.updated', 'attendance.changed', 'dispatch.status-changed', 'command-board.updated'],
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
    this.$personnel.set(null);
    this.#reload.next();
  }

  refresh() {
    this.#reload.next();
  }

  #load(): Observable<unknown> {
    const id = this.#incidentId();
    if (!id) return EMPTY;
    return this.#api.get(id).pipe(
      tap((personnel) => {
        if (personnel.incidentId !== this.#incidentId()) return;
        this.$personnel.set(personnel);
        this.$failed.set(false);
      }),
      catchError(() => {
        this.$failed.set(!this.$personnel());
        return EMPTY;
      }),
    );
  }
}
