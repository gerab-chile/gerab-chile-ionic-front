import { HttpErrorResponse } from '@angular/common/http';
import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { rejectionCode } from 'src/app/shared/task-force/task-force';
import { QueuedEvent } from './projection';
import { VehicleTabletApi } from './vehicle-tablet.api';
import { SelfDispatchIncident, VehiclePosition, VehicleTabletEvent, VehicleTabletEventResult } from './vehicle-tablet.models';

const DB = 'gerab-unit';
const EVENTS = 'events';
const POSITIONS = 'positions';
/** El equipo guarda hasta 72 h de bitácora sin señal (alcance M6). */
const RETENTION_MS = 72 * 3600_000;
const EVENT_BATCH = 100;
const POSITION_BATCH = 500;
const RETRY_MS = 5000;
/** Más que una vuelta de `GET /state` (3 s) con su demora. */
const SETTLED_MS = 60_000;

export type EventRejection = Readonly<{ event: VehicleTabletEvent; code: string }>;

/**
 * Cola sin señal de la tablet (contrato 10, punto 6). Cada toque crea un evento con su id y su hora real y se guarda
 * primero en el equipo (IndexedDB, hasta 72 h); después sale en lotes de hasta 100, en orden de `occurredAt`, cada 5 s
 * o apenas vuelve la señal. El backend es idempotente por id: reenviar tras un corte no duplica.
 *
 * Resultados: `CREATED` y `DUPLICATE` salen de la cola; `VEHICLE_ALREADY_DISPATCHED` (salida libre a una emergencia a la
 * que la central ya despachó el carro) cambia el id del despacho en toda la cola y reenvía la salida como `DEPART`; otro
 * rechazo sale de la cola y queda a la vista. Sin respuesta, todo se queda para el próximo intento.
 *
 * Si el backend rechaza el lote completo por un evento mal formado (400/422), se manda de a uno para no bloquear la cola:
 * el que vuelve a fallar sale como rechazado (`INVALID_EVENT`) y el resto sigue.
 */
@Injectable()
export class UnitOutbox {
  readonly #api = inject(VehicleTabletApi);
  readonly #db = openDb();
  readonly #queue = signal<readonly QueuedEvent[]>([]);
  readonly #positions = signal<readonly VehiclePosition[]>([]);
  #flushing = false;

  readonly $queue = this.#queue.asReadonly();
  /**
   * Eventos que el backend acaba de aceptar, con la hora de su respuesta. Un `GET /state` que salió antes de esa hora
   * todavía no los trae: la tablet los sigue aplicando hasta que llegue un estado más nuevo (si no, la pantalla volvería
   * atrás unos segundos, por ejemplo de «en ruta» a la alarma).
   */
  readonly $settled = signal<readonly Readonly<{ item: QueuedEvent; at: number }>[]>([]);
  readonly $pendingCount = computed(() => this.#queue().length);
  readonly $pendingPositions = computed(() => this.#positions().length);
  /** El último envío no tuvo respuesta. */
  readonly $offline = signal(!navigator.onLine);
  readonly $rejections = signal<readonly EventRejection[]>([]);
  /**
   * Contrato 36: un MAYDAY declarado aquí con alguien que ya estaba en otro activo se sumó a ese (`ALREADY_IN_MAYDAY`,
   * `details.maydayId`). La hoja abierta con el id nuevo sigue en el existente.
   */
  readonly $maydayAliases = signal<Readonly<Record<string, string>>>({});
  /** Se resuelve cuando la cola guardada ya se leyó del equipo. */
  readonly ready: Promise<void>;

  constructor() {
    this.ready = this.#restore();
    const timer = setInterval(() => void this.flush(), RETRY_MS);
    const online = () => void this.flush();
    window.addEventListener('online', online);
    inject(DestroyRef).onDestroy(() => {
      clearInterval(timer);
      window.removeEventListener('online', online);
    });
  }

  async enqueue(event: VehicleTabletEvent, incident?: SelfDispatchIncident) {
    const item: QueuedEvent = { event, incident, queuedAt: new Date().toISOString() };
    this.#queue.update((queue) => [...queue, item]);
    await this.#put(EVENTS, item);
    void this.flush();
  }

  async enqueuePosition(position: VehiclePosition) {
    this.#positions.update((positions) => [...positions, position]);
    await this.#put(POSITIONS, position);
  }

  dismissRejections() {
    this.$rejections.set([]);
  }

  /** Envía lo pendiente. Un envío a la vez; lo que llegue mientras tanto sale en la vuelta siguiente. */
  async flush() {
    if (this.#flushing) return;
    this.#flushing = true;
    try {
      await this.ready;
      while (this.#queue().length) {
        const batch = [...this.#queue()].sort((a, b) => a.event.occurredAt.localeCompare(b.event.occurredAt)).slice(0, EVENT_BATCH);
        const results = await this.#send(batch.map((item) => item.event));
        this.$offline.set(false);
        let progressed = false;
        for (const result of results) {
          const item = batch.find((candidate) => candidate.event.id === result.id);
          if (!item) continue;
          if (result.status === 'REJECTED' && result.code === 'VEHICLE_ALREADY_DISPATCHED' && typeof result.details?.['dispatchId'] === 'string') {
            await this.#redirect(item, result.details['dispatchId']);
          } else {
            if (result.status === 'REJECTED') this.$rejections.update((list) => [...list, { event: item.event, code: rejectionCode(result.code, result.details) }]);
            else this.#settle(item);
            const merged = result.details?.['maydayId'];
            const declared = item.event.type === 'MAYDAY_DECLARED' ? item.event.mayday.id : null;
            if (result.warnings.includes('ALREADY_IN_MAYDAY') && typeof merged === 'string' && declared && merged !== declared) {
              this.$maydayAliases.update((aliases) => ({ ...aliases, [declared]: merged }));
            }
            await this.#remove(item.event.id);
          }
          progressed = true;
        }
        if (!progressed) break;
      }
      await this.#flushPositions();
    } catch (error) {
      // Sin señal (0) o el servidor caído (5xx): se reintenta. Un 4xx del lote completo no se arregla reintentando.
      const status = error instanceof HttpErrorResponse ? error.status : 0;
      if (status === 0 || status >= 500) this.$offline.set(true);
      else console.error('El lote de la tablet fue rechazado', error);
    } finally {
      this.#flushing = false;
    }
  }

  async #send(events: readonly VehicleTabletEvent[]): Promise<readonly VehicleTabletEventResult[]> {
    try {
      return await firstValueFrom(this.#api.sendEvents(events));
    } catch (error) {
      if (!isInvalidBody(error)) throw error;
      if (events.length === 1) return [{ id: events[0]!.id, status: 'REJECTED', code: 'INVALID_EVENT', warnings: [], details: null }];
      const results: VehicleTabletEventResult[] = [];
      for (const event of events) results.push(...(await this.#send([event])));
      return results;
    }
  }

  async #flushPositions() {
    while (this.#positions().length) {
      const batch = this.#positions().slice(0, POSITION_BATCH);
      // Un lote mal formado no se arregla reintentando: se descarta para no frenar las posiciones que vienen.
      await firstValueFrom(this.#api.sendPositions(batch)).catch((error: unknown) => {
        if (!isInvalidBody(error)) throw error;
      });
      const sent = new Set(batch.map((position) => position.at));
      this.#positions.update((positions) => positions.filter((position) => !sent.has(position.at)));
      await Promise.all(batch.map((position) => this.#delete(POSITIONS, position.at)));
    }
  }

  /** La central ya había despachado el carro: los eventos de la salida libre pasan al despacho real. */
  async #redirect(item: QueuedEvent, dispatchId: string) {
    const previous = item.event.dispatchId;
    const moved = this.#queue().map((queued): QueuedEvent => {
      if (queued.event.dispatchId !== previous) return queued;
      const event = queued.event.type === 'SELF_DEPART' ? toDepart(queued.event, dispatchId) : { ...queued.event, dispatchId };
      return { ...queued, event };
    });
    this.#queue.set(moved);
    await Promise.all(moved.filter((queued) => queued.event.dispatchId === dispatchId).map((queued) => this.#put(EVENTS, queued)));
  }

  #settle(item: QueuedEvent) {
    const now = Date.now();
    this.$settled.update((settled) => [...settled.filter((entry) => now - entry.at < SETTLED_MS), { item, at: now }]);
  }

  async #remove(id: string) {
    this.#queue.update((queue) => queue.filter((item) => item.event.id !== id));
    await this.#delete(EVENTS, id);
  }

  async #restore() {
    const limit = Date.now() - RETENTION_MS;
    const events = (await this.#all<QueuedEvent>(EVENTS)).filter((item) => Date.parse(item.queuedAt) >= limit);
    const positions = (await this.#all<VehiclePosition>(POSITIONS)).filter((position) => Date.parse(position.at) >= limit);
    this.#queue.update((queue) => [...events.filter((item) => !queue.some((queued) => queued.event.id === item.event.id)), ...queue]);
    this.#positions.update((current) => [...positions, ...current]);
  }

  // ---------- IndexedDB (si el equipo no lo tiene, la cola vive solo en memoria) ----------

  async #put(store: string, value: unknown) {
    const db = await this.#db;
    if (db) await request(db.transaction(store, 'readwrite').objectStore(store).put(value));
  }

  async #delete(store: string, key: string) {
    const db = await this.#db;
    if (db) await request(db.transaction(store, 'readwrite').objectStore(store).delete(key));
  }

  async #all<T>(store: string): Promise<T[]> {
    const db = await this.#db;
    return db ? ((await request(db.transaction(store, 'readonly').objectStore(store).getAll())) as T[]) : [];
  }
}

/** El backend no aceptó el cuerpo (validación): reintentarlo igual no sirve. */
function isInvalidBody(error: unknown): boolean {
  return error instanceof HttpErrorResponse && (error.status === 400 || error.status === 422);
}

function toDepart(event: VehicleTabletEvent, dispatchId: string): VehicleTabletEvent {
  if (event.type !== 'SELF_DEPART') return { ...event, dispatchId };
  const { incidentId: _incidentId, type: _type, ...rest } = event;
  return { ...rest, type: 'DEPART', dispatchId };
}

function openDb(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    try {
      const open = indexedDB.open(DB, 1);
      open.onupgradeneeded = () => {
        open.result.createObjectStore(EVENTS, { keyPath: 'event.id' });
        open.result.createObjectStore(POSITIONS, { keyPath: 'at' });
      };
      open.onsuccess = () => resolve(open.result);
      open.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function request<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
