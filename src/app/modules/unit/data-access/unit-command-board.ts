import { computed, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, EMPTY, exhaustMap, Observable } from 'rxjs';
import { RealtimeService } from 'src/app/core/services/realtime';
import { applyPending, BoardEventInput, CommandBoard, PendingBoardEvent } from 'src/app/shared/command-board';
import { UnitOutbox } from './unit-outbox';
import { UnitStore } from './unit.store';
import { VehicleTabletApi } from './vehicle-tablet.api';

const DB = 'gerab-unit-command-board';
const STORE = 'boards';
const POLL_MS = 15_000;
const BOARD_TYPES = new Set<string>([
  'TASK_ASSIGNED',
  'TASK_CLEARED',
  'REASSESSED',
  'COMMAND_TRANSFERRED',
  'COMMAND_REQUESTED',
  'ORG_POSITION_SET',
  'ORG_GROUP_SAVED',
  'ORG_GROUP_REMOVED',
  'INITIAL_REPORT_SAVED',
  'MILESTONE',
  'VOID_MILESTONE',
]);

type Saved = Readonly<{ incidentId: string; etag: string | null; board: CommandBoard; savedAt: string }>;

/**
 * El tablero de mando en la tablet puesto de mando (contrato 34). Solo se pide cuando la tablet es puesto de mando
 * (`dispatch.commandPost`), con `If-None-Match`, al abrir y con cada `command-board.updated` de la sala `incident:<id>`.
 * La última respuesta queda en el equipo para verla sin señal, y lo que la tripulación marca sale por la cola de
 * eventos y se ve encima al instante.
 */
@Injectable()
export class UnitCommandBoard {
  readonly #api = inject(VehicleTabletApi);
  readonly #outbox = inject(UnitOutbox);
  readonly #store = inject(UnitStore);
  readonly #db = openDb();
  readonly #saved = signal<Saved | null>(null);
  readonly #incidentId = computed(() => (this.#store.$dispatch()?.commandPost ? (this.#store.$dispatch()?.incident.id ?? null) : null));

  /** La tablet muestra el tablero (`true`) o la pantalla del carro. */
  readonly $open = signal(true);

  readonly $board = computed<CommandBoard | null>(() => {
    const incidentId = this.#incidentId();
    const saved = this.#saved();
    if (!incidentId || saved?.incidentId !== incidentId) return null;
    const dispatchId = this.#store.$dispatch()?.dispatchId;
    const pending: PendingBoardEvent[] = this.#outbox
      .$queue()
      .filter(({ event }) => event.dispatchId === dispatchId && BOARD_TYPES.has(event.type))
      .map(({ event }) => ({ id: event.id, occurredAt: event.occurredAt, event: event as unknown as BoardEventInput }));
    return applyPending(saved.board, pending, this.#store.$state()?.vehicle.code ?? null);
  });

  constructor() {
    const restored = this.#restore();
    inject(RealtimeService)
      .watch({
        rooms: () => [this.#incidentId() ? `incident:${this.#incidentId()}` : ''],
        types: ['command-board.updated', 'command-request.updated', 'dispatch.status-changed', 'attendance.changed', 'incident.updated'],
        pollMs: POLL_MS,
      })
      .pipe(
        exhaustMap(() => {
          const incidentId = this.#incidentId();
          if (!incidentId) return EMPTY;
          return new Observable<void>((subscriber) => {
            void restored.then(() => {
              const saved = this.#saved();
              this.#api
                .commandBoard(incidentId, saved?.incidentId === incidentId ? saved.etag : null)
                .pipe(catchError(() => EMPTY))
                .subscribe({
                  next: (result) => {
                    if (result && result.board.incidentId === this.#incidentId()) void this.#save({ incidentId, etag: result.etag, board: result.board, savedAt: new Date().toISOString() });
                  },
                  complete: () => subscriber.complete(),
                });
            });
          });
        }),
        takeUntilDestroyed(),
      )
      .subscribe();
  }

  /** Sale por la cola de la tablet, a nombre de quien opera. */
  send(event: BoardEventInput) {
    this.#store.event(event);
  }

  async #restore() {
    const db = await this.#db;
    if (!db) return;
    const saved = await new Promise<Saved | undefined>((resolve) => {
      const request = db.transaction(STORE, 'readonly').objectStore(STORE).get('current');
      request.onsuccess = () => resolve(request.result as Saved | undefined);
      request.onerror = () => resolve(undefined);
    });
    if (saved && !this.#saved()) this.#saved.set(saved);
  }

  async #save(saved: Saved) {
    this.#saved.set(saved);
    const db = await this.#db;
    db?.transaction(STORE, 'readwrite').objectStore(STORE).put(saved, 'current');
  }
}

function openDb(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    try {
      const open = indexedDB.open(DB, 1);
      open.onupgradeneeded = () => open.result.createObjectStore(STORE);
      open.onsuccess = () => resolve(open.result);
      open.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}
