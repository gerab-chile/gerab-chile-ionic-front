import { HttpContext, HttpErrorResponse } from '@angular/common/http';
import { computed, inject, Injectable, InjectionToken, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { COMMAND_SESSION } from 'src/app/core/interceptor/kiosk.interceptor';
import { readApiError } from 'src/app/core/utils';
import { PendingRehabEvent, REHAB_EVENT_LABELS, RehabEvent, RehabEventInput, RehabEventResult, RehabReturnFailure } from './responder-health';
import { ResponderHealthApi } from './responder-health.api';

/**
 * La tablet de mando (contrato 37) usa esta cola con su propia base y la sesión del oficial ingresado: cada evento sale
 * con la sesión en que se registró. Se provee en la ruta junto a `ResponderHealthApi`.
 */
export const RESPONDER_HEALTH_OUTBOX_OPTIONS = new InjectionToken<Readonly<{ db: string; session: () => string | null }>>('RESPONDER_HEALTH_OUTBOX_OPTIONS');

const DB = 'gerab-responder-health';
const EVENTS = 'events';
/** Como la cola del oficial: lo registrado sin señal se guarda hasta 72 h. */
const RETENTION_MS = 72 * 3600_000;
const EVENT_BATCH = 100;
const RETRY_MS = 5000;
/** Un signo de una rehabilitación abierta en otro equipo espera a que llegue su entrada, pero no para siempre (~10 min). */
const MAX_WAITS = 120;

type QueuedEvent = Readonly<{ incidentId: string; event: RehabEvent; firefighterId: string | null; session?: string; waits?: number }>;

/** Lo que el backend no aceptó: sale de la cola y queda a la vista con su motivo. */
export type RehabOutboxRejection = Readonly<{ incidentId: string; eventId: string; type: RehabEvent['type']; label: string; code: string; failing: readonly RehabReturnFailure[]; rehabId: string | null; firefighterId: string | null }>;

/**
 * Cola sin señal de la rehabilitación (contrato 70, como la del triage del contrato 68): cada entrada, signo,
 * hidratación, salida y encargado se guarda primero en el equipo (IndexedDB) con su id y la hora real, y sale por
 * `POST /incidents/{id}/rehab-events/batch` en lotes de hasta 100 cada 5 s o apenas vuelve la señal. El backend ordena
 * por `occurredAt` e ignora lo repetido (`DUPLICATE`). Es la misma para el mando, la tablet de mando y el encargado.
 */
@Injectable({ providedIn: 'root' })
export class ResponderHealthOutbox {
  readonly #api = inject(ResponderHealthApi);
  readonly #options = inject(RESPONDER_HEALTH_OUTBOX_OPTIONS, { optional: true });
  readonly #db = openDb(this.#options?.db ?? DB);
  readonly #events = signal<readonly QueuedEvent[]>([]);
  #flushing = false;

  readonly $pending = computed<readonly PendingRehabEvent[]>(() => this.#events().map(({ incidentId, event, firefighterId }) => ({ incidentId, event, firefighterId })));
  readonly $pendingCount = computed(() => this.#events().length);
  /** El último envío no tuvo respuesta. */
  readonly $offline = signal(typeof navigator !== 'undefined' ? !navigator.onLine : false);
  readonly $rejections = signal<readonly RehabOutboxRejection[]>([]);
  readonly $syncedAt = signal<number | null>(null);
  readonly ready: Promise<void>;

  constructor() {
    this.ready = this.#restore();
    setInterval(() => void this.flush(), RETRY_MS);
    if (typeof window !== 'undefined') window.addEventListener('online', () => void this.flush());
  }

  /** `firefighterId`: a quién se refiere (para mostrar el rechazo en su fila). */
  async enqueue(incidentId: string, input: RehabEventInput, firefighterId: string | null, occurredAt = new Date().toISOString()): Promise<RehabEvent> {
    const event = { ...input, id: crypto.randomUUID(), occurredAt } as RehabEvent;
    const session = this.#options?.session() ?? null;
    const item: QueuedEvent = { incidentId, event, firefighterId, ...(session ? { session } : {}) };
    this.#events.update((queue) => [...queue, item]);
    await this.#put(item);
    void this.flush();
    return event;
  }

  dismissRejection(eventId: string) {
    this.$rejections.update((list) => list.filter((item) => item.eventId !== eventId));
  }

  dismissRejections() {
    this.$rejections.set([]);
  }

  async flush() {
    if (this.#flushing) return;
    this.#flushing = true;
    try {
      await this.ready;
      await this.#flushEvents();
      this.$offline.set(false);
    } catch (error) {
      const status = error instanceof HttpErrorResponse ? error.status : 0;
      if (status === 0 || status >= 500) this.$offline.set(true);
      else console.error('La cola de rehabilitación no pudo enviar', error);
    } finally {
      this.#flushing = false;
    }
  }

  async #flushEvents() {
    const groups = new Map<string, QueuedEvent[]>();
    for (const item of this.#events()) {
      const key = `${item.incidentId}|${item.session ?? ''}`;
      groups.set(key, [...(groups.get(key) ?? []), item]);
    }
    for (const items of groups.values()) {
      const batch = [...items].sort((a, b) => a.event.occurredAt.localeCompare(b.event.occurredAt)).slice(0, EVENT_BATCH);
      const { incidentId, session } = batch[0]!;
      let results: readonly RehabEventResult[];
      try {
        results = await this.#send(incidentId, batch.map((item) => item.event), session);
      } catch (error) {
        const { status, code } = readApiError(error);
        if (status === 0 || status >= 500 || status === -1) throw error;
        for (const item of batch) await this.#reject(item, code ?? `HTTP_${status}`, []);
        continue;
      }
      let accepted = false;
      for (const result of results) {
        const item = batch.find((candidate) => candidate.event.id === result.id);
        if (!item) continue;
        if (result.status !== 'REJECTED') {
          accepted = true;
          await this.#remove(item.event.id);
        } else if (result.code === 'REHAB_NOT_FOUND' && (item.waits ?? 0) < MAX_WAITS && !this.#entryFailed(item)) {
          const waiting = { ...item, waits: (item.waits ?? 0) + 1 };
          this.#events.update((queue) => queue.map((queued) => (queued.event.id === item.event.id ? waiting : queued)));
          await this.#put(waiting);
        } else {
          const failing = Array.isArray(result.details?.['failing']) ? (result.details['failing'] as RehabReturnFailure[]) : [];
          await this.#reject(item, result.code ?? 'INVALID_REHAB_FIELDS', failing);
        }
      }
      if (accepted) this.$syncedAt.set(Date.now());
    }
  }

  async #send(incidentId: string, events: readonly RehabEvent[], session?: string): Promise<readonly RehabEventResult[]> {
    const context = session ? new HttpContext().set(COMMAND_SESSION, session) : undefined;
    try {
      return await firstValueFrom(this.#api.sendEvents(incidentId, events, context));
    } catch (error) {
      // Un evento mal formado no frena al resto: se manda de a uno y el que falla sale como rechazado.
      const bad = error instanceof HttpErrorResponse && (error.status === 400 || error.status === 422);
      if (!bad) throw error;
      if (events.length === 1) return [{ id: events[0]!.id, status: 'REJECTED', code: (readApiError(error).code ?? 'INVALID_REHAB_FIELDS') as RehabEventResult['code'] }];
      const results: RehabEventResult[] = [];
      for (const event of events) results.push(...(await this.#send(incidentId, [event], session)));
      return results;
    }
  }

  readonly #failed = new Set<string>();
  #entryFailed(item: QueuedEvent): boolean {
    const rehabId = 'rehabId' in item.event.rehab ? item.event.rehab.rehabId : null;
    return !!rehabId && this.#failed.has(rehabId);
  }

  /** Sale de la cola con su motivo. Si era la entrada, lo que dependía de ella sale igual. */
  async #reject(item: QueuedEvent, code: string, failing: readonly RehabReturnFailure[]) {
    const rehabId = item.event.type === 'REHAB_ENTERED' ? item.event.rehab.id : 'rehabId' in item.event.rehab ? item.event.rehab.rehabId : null;
    this.$rejections.update((list) => [
      ...list,
      { incidentId: item.incidentId, eventId: item.event.id, type: item.event.type, label: REHAB_EVENT_LABELS[item.event.type], code, failing, rehabId, firefighterId: item.firefighterId },
    ]);
    await this.#remove(item.event.id);
    if (item.event.type !== 'REHAB_ENTERED') return;
    this.#failed.add(item.event.rehab.id);
    for (const dependent of this.#events().filter((queued) => 'rehabId' in queued.event.rehab && queued.event.rehab.rehabId === rehabId)) await this.#remove(dependent.event.id);
  }

  async #remove(id: string) {
    this.#events.update((queue) => queue.filter((item) => item.event.id !== id));
    const db = await this.#db;
    if (db) await request(db.transaction(EVENTS, 'readwrite').objectStore(EVENTS).delete(id));
  }

  async #put(value: QueuedEvent) {
    const db = await this.#db;
    if (db) await request(db.transaction(EVENTS, 'readwrite').objectStore(EVENTS).put(value));
  }

  async #restore() {
    const db = await this.#db;
    if (!db) return;
    const limit = Date.now() - RETENTION_MS;
    const events = ((await request(db.transaction(EVENTS, 'readonly').objectStore(EVENTS).getAll())) as QueuedEvent[]).filter((item) => Date.parse(item.event.occurredAt) >= limit);
    this.#events.update((queue) => [...events.filter((item) => !queue.some((queued) => queued.event.id === item.event.id)), ...queue]);
  }
}

function openDb(name: string): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    try {
      const open = indexedDB.open(name, 1);
      open.onupgradeneeded = () => open.result.createObjectStore(EVENTS, { keyPath: 'event.id' });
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
