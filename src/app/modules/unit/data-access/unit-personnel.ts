import { computed, effect, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, EMPTY, exhaustMap, Observable } from 'rxjs';
import { AlarmToneService } from 'src/app/core/services/alarm-tone/alarm-tone.service';
import { RealtimeService } from 'src/app/core/services/realtime';
import { UnitTaskKind } from 'src/app/core/api/operations/models';
import { taskText } from 'src/app/shared/command-board';
import { applyPendingPersonnel, eraCalc, isOpen, PendingPersonnelEvent, Personnel, PERSONNEL_EVENT_TYPES, PersonnelEventInput, PersonnelUnitTask } from 'src/app/shared/personnel';
import { UnitCommandBoard } from './unit-command-board';
import { UnitOutbox } from './unit-outbox';
import { UnitStore } from './unit.store';
import { VehicleTabletApi } from './vehicle-tablet.api';

const DB = 'gerab-unit-personnel';
const STORE = 'personnel';
const POLL_MS = 15_000;

type Saved = Readonly<{ incidentId: string; etag: string | null; personnel: Personnel; savedAt: string }>;

/**
 * Control de personal y ERA en la tablet (contrato 35). Toda tablet despachada lo pide (`If-None-Match`) al abrir y con
 * cada `personnel.updated` de la sala `incident:<id>`:
 * - el puesto de mando ve a todos y hace el control de personal;
 * - otro carro ve solo a su gente y anota sus entradas, lecturas y salidas con ERA.
 *
 * La última respuesta queda en el equipo para verla sin señal, y lo marcado sale por la cola y se ve encima al
 * instante. En el puesto de mando suena un aviso cuando alguien queda sin confirmar o con la ERA baja.
 */
@Injectable()
export class UnitPersonnel {
  readonly #api = inject(VehicleTabletApi);
  readonly #outbox = inject(UnitOutbox);
  readonly #store = inject(UnitStore);
  readonly #board = inject(UnitCommandBoard);
  readonly #tone = inject(AlarmToneService);
  readonly #db = openDb();
  readonly #saved = signal<Saved | null>(null);
  readonly #incidentId = computed(() => this.#store.$dispatch()?.incident.id ?? null);

  /** La pantalla de personal abierta sobre la del carro o el tablero. */
  readonly $open = signal(false);
  readonly $commandPost = computed(() => !!this.#store.$dispatch()?.commandPost);

  /** La tarea de cada carro: del tablero en el puesto de mando, o la de este carro. */
  readonly $tasks = computed<Record<string, PersonnelUnitTask>>(() => {
    const board = this.#board.$board();
    if (board) return Object.fromEntries(board.units.filter((unit) => unit.task).map((unit) => [unit.dispatchId, { kind: unit.task!.kind, text: taskText(unit.task) }]));
    const dispatch = this.#store.$dispatch();
    return dispatch?.task ? { [dispatch.dispatchId]: { kind: dispatch.task.kind as UnitTaskKind, text: taskText(dispatch.task) } } : {};
  });

  readonly $personnel = computed<Personnel | null>(() => {
    const incidentId = this.#incidentId();
    const saved = this.#saved();
    if (!incidentId || saved?.incidentId !== incidentId) return null;
    const dispatchId = this.#store.$dispatch()?.dispatchId;
    const pending: PendingPersonnelEvent[] = this.#outbox
      .$queue()
      .filter(({ event }) => event.dispatchId === dispatchId && PERSONNEL_EVENT_TYPES.has(event.type))
      .map(({ event }) => ({ id: event.id, occurredAt: event.occurredAt, event: event as unknown as PersonnelEventInput }));
    const tasks = this.$tasks();
    return applyPendingPersonnel(saved.personnel, pending, this.#store.$state()?.vehicle.code ?? null, (id) => (id ? (tasks[id]?.kind ?? null) : null));
  });

  /** Lo que tiene que sonar en el puesto de mando: quien quedó sin confirmar y la ERA baja o sin aire. */
  readonly #alerts = computed(() => {
    const personnel = this.$personnel();
    if (!personnel || personnel.frozen || !this.$commandPost()) return [] as string[];
    const now = this.#store.$now();
    const keys = (personnel.accountability?.missing ?? []).map((item) => `missing:${item.checkId}:${item.firefighterId}`);
    for (const entry of personnel.entries.filter(isOpen)) {
      const state = eraCalc(entry, personnel.settings, now).state;
      if (state === 'LOW' || state === 'EXHAUSTED') keys.push(`${state}:${entry.id}`);
    }
    return keys;
  });

  constructor() {
    const restored = this.#restore();
    inject(RealtimeService)
      .watch({
        rooms: () => [this.#incidentId() ? `incident:${this.#incidentId()}` : ''],
        types: ['personnel.updated', 'attendance.changed', 'dispatch.status-changed'],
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
                .personnel(incidentId, saved?.incidentId === incidentId ? saved.etag : null)
                .pipe(catchError(() => EMPTY))
                .subscribe({
                  next: (result) => {
                    if (result && result.personnel.incidentId === this.#incidentId()) void this.#save({ incidentId, etag: result.etag, personnel: result.personnel, savedAt: new Date().toISOString() });
                  },
                  complete: () => subscriber.complete(),
                });
            });
          });
        }),
        takeUntilDestroyed(),
      )
      .subscribe();

    // Suena una vez por aviso nuevo; lo que ya sonó no vuelve a sonar.
    const heard = new Set<string>();
    let first = true;
    effect(() => {
      const keys = this.#alerts();
      const fresh = keys.filter((key) => !heard.has(key));
      keys.forEach((key) => heard.add(key));
      if (fresh.length && !first) void this.#tone.play('TRIPLE', { repeat: false });
      if (this.$personnel()) first = false;
    });
  }

  /** Sale por la cola de la tablet, a nombre de quien opera. */
  send(event: PersonnelEventInput) {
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
