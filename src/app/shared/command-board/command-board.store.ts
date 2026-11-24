import { inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, EMPTY, exhaustMap, Observable, Subject, merge, tap } from 'rxjs';
import { RealtimeService } from 'src/app/core/services/realtime';
import { CommandBoard, CommandRequest } from './command-board';
import { CommandBoardApi, RequestStatusChange } from './command-board.api';

const POLL_MS = 20_000;

/**
 * El tablero de mando de una emergencia con sesión (contrato 34): se pide al abrir y con cada `command-board.updated` y
 * `command-request.updated` de la sala `incident:<id>`. Se provee en la pantalla y se conecta con `connect(id)`.
 */
@Injectable()
export class CommandBoardStore {
  readonly #api = inject(CommandBoardApi);
  readonly #incidentId = signal<string | null>(null);
  readonly #reload = new Subject<void>();
  readonly $board = signal<CommandBoard | null>(null);
  readonly $failed = signal(false);

  constructor() {
    const ticks = inject(RealtimeService).watch({
      rooms: () => [this.#incidentId() ? `incident:${this.#incidentId()}` : ''],
      types: ['command-board.updated', 'command-request.updated', 'incident.updated', 'dispatch.status-changed', 'attendance.changed'],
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
    this.$board.set(null);
    this.#reload.next();
  }

  refresh() {
    this.#reload.next();
  }

  changeRequest(requestId: string, change: RequestStatusChange): Observable<CommandRequest> {
    const id = this.#incidentId();
    if (!id) return EMPTY;
    return this.#api.changeRequest(id, requestId, change).pipe(
      tap((request) => this.$board.update((board) => board && { ...board, requests: board.requests.map((item) => (item.id === request.id ? request : item)) })),
    );
  }

  #load(): Observable<unknown> {
    const id = this.#incidentId();
    if (!id) return EMPTY;
    return this.#api.get(id).pipe(
      tap((board) => {
        if (board.incidentId !== this.#incidentId()) return;
        this.$board.set(board);
        this.$failed.set(false);
      }),
      catchError(() => {
        this.$failed.set(!this.$board());
        return EMPTY;
      }),
    );
  }
}
