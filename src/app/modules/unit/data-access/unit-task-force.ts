import { computed, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, EMPTY, exhaustMap, Observable } from 'rxjs';
import { RealtimeService } from 'src/app/core/services/realtime';
import { applyPendingTaskForce, PendingTaskForceEvent, TASK_FORCE_EVENT_TYPES, TaskForce, TaskForceEventInput } from 'src/app/shared/task-force/task-force';
import { UnitOutbox } from './unit-outbox';
import { UnitStore } from './unit.store';
import { VehicleTabletApi } from './vehicle-tablet.api';

const DB = 'gerab-unit-task-force';
const STORE = 'task-force';
const POLL_MS = 30_000;

type Saved = Readonly<{ incidentId: string; etag: string | null; taskForce: TaskForce; savedAt: number }>;

/**
 * La fuerza de tarea en la tablet del carro (contrato 53). El puesto de mando la ve entera y la cambia por la cola de
 * eventos; otro carro ve solo su sector y las horas de su tripulación. Se pide con `If-None-Match` al abrir y con cada
 * `task-force.updated` de la sala `incident:<id>`; la última respuesta queda en el equipo para verla sin señal.
 */
@Injectable()
export class UnitTaskForce {
  readonly #api = inject(VehicleTabletApi);
  readonly #outbox = inject(UnitOutbox);
  readonly #store = inject(UnitStore);
  readonly #db = openDb();
  readonly #saved = signal<Saved | null>(null);
  readonly #incidentId = computed(() => this.#store.$dispatch()?.incident.id ?? null);

  /** La hora de la lectura: las horas en terreno siguen corriendo desde ahí. */
  readonly $fetchedAt = computed(() => this.#saved()?.savedAt ?? Date.now());
  readonly $taskForce = computed<TaskForce | null>(() => {
    const incidentId = this.#incidentId();
    const saved = this.#saved();
    if (!incidentId || saved?.incidentId !== incidentId) return null;
    const dispatchId = this.#store.$dispatch()?.dispatchId;
    const pending: PendingTaskForceEvent[] = this.#outbox
      .$queue()
      .filter(({ event }) => event.dispatchId === dispatchId && TASK_FORCE_EVENT_TYPES.has(event.type))
      .map(({ event }) => ({ id: event.id, occurredAt: event.occurredAt, event: event as unknown as TaskForceEventInput }));
    return applyPendingTaskForce(saved.taskForce, pending);
  });

  constructor() {
    const restored = this.#restore();
    inject(RealtimeService)
      .watch({
        rooms: () => [this.#incidentId() ? `incident:${this.#incidentId()}` : ''],
        types: ['task-force.updated', 'command-board.updated', 'dispatch.status-changed', 'attendance.changed'],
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
                .taskForce(incidentId, saved?.incidentId === incidentId ? saved.etag : null)
                .pipe(catchError(() => EMPTY))
                .subscribe({
                  next: (result) => {
                    if (result && result.taskForce.incidentId === this.#incidentId()) void this.#save({ incidentId, etag: result.etag, taskForce: result.taskForce, savedAt: Date.now() });
                    // 304: la misma lectura, pero las horas siguen desde ahora.
                    else if (!result && saved?.incidentId === incidentId) void this.#save({ ...saved, savedAt: saved.savedAt });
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

  /** Sale por la cola de la tablet con su propio id (para recordar un descanso). */
  readonly send = async (event: TaskForceEventInput): Promise<string | null> => {
    if (!this.#store.$dispatch()) return null;
    const id = crypto.randomUUID();
    this.#store.eventWithId(id, event);
    return id;
  };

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
