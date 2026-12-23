import { HttpContext, HttpErrorResponse } from '@angular/common/http';
import { computed, inject, Injectable, InjectionToken, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { COMMAND_SESSION } from 'src/app/core/interceptor/kiosk.interceptor';
import { readApiError } from 'src/app/core/utils';
import { MASS_CASUALTY_EVENT_LABELS, MassCasualtyEvent, MassCasualtyEventInput, MassCasualtyEventResult, PendingTriage } from './mass-casualty';
import { MassCasualtyApi } from './mass-casualty.api';

/**
 * La tablet de mando (contrato 37) usa esta cola con su propia base y la sesión del oficial ingresado: cada evento sale
 * con la sesión en que se registró, aunque después entre otro oficial. Se provee en la ruta junto a `MassCasualtyApi`.
 */
export const MASS_CASUALTY_OUTBOX_OPTIONS = new InjectionToken<Readonly<{ db: string; session: () => string | null }>>('MASS_CASUALTY_OUTBOX_OPTIONS');

const DB = 'gerab-mass-casualty';
const EVENTS = 'events';
const PHOTOS = 'photos';
const LABELS_KEY = 'gerab.mass-casualty.labels';
/** Como la cola del oficial: lo registrado sin señal se guarda hasta 72 h. */
const RETENTION_MS = 72 * 3600_000;
const EVENT_BATCH = 200;
const RETRY_MS = 5000;
/** Un cambio de una víctima registrada en otro celular espera a que llegue su triage, pero no para siempre (~10 min). */
const MAX_WAITS = 120;
const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'];
const PHOTO_MAX_BYTES = 10 * 1024 * 1024;

type QueuedEvent = Readonly<{ incidentId: string; event: MassCasualtyEvent; session?: string; waits?: number }>;
type QueuedPhoto = Readonly<{ id: string; incidentId: string; victimId: string; blob: Blob; contentType: string; takenAt: string; session?: string; waits?: number }>;

/** Lo que el backend no aceptó: sale de la cola y queda a la vista con su motivo. */
export type MassCasualtyOutboxRejection = Readonly<{ incidentId: string; victimId: string; label: string; code: string }>;

/**
 * Cola sin señal del triage (contrato 68, como la del oficial del contrato 11): cada triage, retriage, nota, ubicación,
 * tarjeta y traslado se guarda primero en el equipo (IndexedDB) con su id y la hora real, y sale en lotes de hasta 200
 * cada 5 s o apenas vuelve la señal. El backend ordena por `occurredAt` e ignora lo repetido (`DUPLICATE`).
 *
 * - `VICTIM_NOT_FOUND` se reintenta: el triage puede venir de otro celular y no haber llegado.
 * - Si el triage de una víctima se rechaza, lo que dependía de él (cambios y fotos) sale con el mismo motivo.
 * - La foto (3 pasos del contrato 29) sale cuando su víctima ya llegó.
 * - El número de la víctima sin tarjeta (`V-12`) lo pone el backend: queda en `$labels` al sincronizar.
 */
@Injectable({ providedIn: 'root' })
export class MassCasualtyOutbox {
  readonly #api = inject(MassCasualtyApi);
  readonly #options = inject(MASS_CASUALTY_OUTBOX_OPTIONS, { optional: true });
  readonly #db = openDb(this.#options?.db ?? DB);
  readonly #events = signal<readonly QueuedEvent[]>([]);
  readonly #photos = signal<readonly QueuedPhoto[]>([]);
  #flushing = false;

  /** Lo que sigue en el equipo, para mostrarlo encima de la lista del backend (`applyPendingVictims`). */
  readonly $pending = computed<readonly PendingTriage[]>(() => this.#events().map(({ incidentId, event }) => ({ incidentId, event })));
  readonly $pendingPhotos = computed(() => this.#photos().map(({ id, incidentId, victimId }) => ({ id, incidentId, victimId })));
  readonly $pendingCount = computed(() => this.#events().length + this.#photos().length);
  /** El último envío no tuvo respuesta. */
  readonly $offline = signal(typeof navigator !== 'undefined' ? !navigator.onLine : false);
  readonly $rejections = signal<readonly MassCasualtyOutboxRejection[]>([]);
  /** La etiqueta que puso el backend a cada víctima de este equipo (`T-0054` o `V-12`), por `victimId`. */
  readonly $labels = signal<Readonly<Record<string, string>>>(readLabels());
  /** Hora del último lote aceptado. */
  readonly $syncedAt = signal<number | null>(null);
  readonly ready: Promise<void>;

  constructor() {
    this.ready = this.#restore();
    setInterval(() => void this.flush(), RETRY_MS);
    if (typeof window !== 'undefined') window.addEventListener('online', () => void this.flush());
  }

  /** Lo pendiente de una emergencia. */
  pendingFor(incidentId: string): readonly PendingTriage[] {
    return this.$pending().filter((item) => item.incidentId === incidentId);
  }

  /** ¿Sigue en el equipo algo de esta víctima? */
  isPending(victimId: string): boolean {
    return this.#events().some((item) => item.event.victimId === victimId) || this.#photos().some((photo) => photo.victimId === victimId);
  }

  async enqueue(incidentId: string, input: MassCasualtyEventInput, occurredAt = new Date().toISOString()): Promise<MassCasualtyEvent> {
    const event = { ...input, id: crypto.randomUUID(), occurredAt } as MassCasualtyEvent;
    const session = this.#options?.session() ?? null;
    const item: QueuedEvent = { incidentId, event, ...(session ? { session } : {}) };
    this.#events.update((queue) => [...queue, item]);
    await this.#put(EVENTS, item);
    void this.flush();
    return event;
  }

  /** La foto de una víctima (opcional). Devuelve el motivo si no sirve (tipo o peso), o `null`. */
  async addPhoto(incidentId: string, victimId: string, file: Blob): Promise<string | null> {
    const raw = file.type || 'image/jpeg';
    if (!PHOTO_TYPES.includes(raw)) return 'Solo fotos JPEG, PNG, WebP o HEIC.';
    if (file.size > PHOTO_MAX_BYTES) return 'La foto pesa más de 10 MB.';
    const contentType = raw === 'image/heif' ? 'image/heic' : raw;
    const session = this.#options?.session() ?? null;
    const photo: QueuedPhoto = { id: crypto.randomUUID(), incidentId, victimId, blob: file, contentType, takenAt: new Date().toISOString(), ...(session ? { session } : {}) };
    this.#photos.update((photos) => [...photos, photo]);
    await this.#put(PHOTOS, photo);
    void this.flush();
    return null;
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
      await this.#flushEvents();
      await this.#flushPhotos();
      this.$offline.set(false);
    } catch (error) {
      const status = error instanceof HttpErrorResponse ? error.status : 0;
      if (status === 0 || status >= 500) this.$offline.set(true);
      else console.error('La cola del triage no pudo enviar', error);
    } finally {
      this.#flushing = false;
    }
  }

  async #flushEvents() {
    // Cada vuelta manda un lote por emergencia y sesión; lo que se reintenta (VICTIM_NOT_FOUND) espera la vuelta siguiente.
    const groups = new Map<string, QueuedEvent[]>();
    for (const item of this.#events()) {
      const key = `${item.incidentId}|${item.session ?? ''}`;
      groups.set(key, [...(groups.get(key) ?? []), item]);
    }
    for (const items of groups.values()) {
      const batch = [...items].sort((a, b) => a.event.occurredAt.localeCompare(b.event.occurredAt)).slice(0, EVENT_BATCH);
      const { incidentId, session } = batch[0]!;
      let results: readonly MassCasualtyEventResult[];
      try {
        results = await this.#send(incidentId, batch.map((item) => item.event), session);
      } catch (error) {
        const { status, code } = readApiError(error);
        if (status === 0 || status >= 500 || status === -1) throw error;
        // 403 NOT_ALLOWED (nunca estuvo en la emergencia), 404 o la emergencia cerrada: no sirve reintentar el lote.
        for (const item of batch) await this.#reject(item, code ?? `HTTP_${status}`);
        continue;
      }
      let accepted = false;
      for (const result of results) {
        const item = batch.find((candidate) => candidate.event.id === result.id);
        if (!item) continue;
        if (result.status !== 'REJECTED') {
          accepted = true;
          if (result.label && result.victimId) this.#setLabel(result.victimId, result.label);
          await this.#removeEvent(item.event.id);
        } else if (result.code === 'VICTIM_NOT_FOUND' && (item.waits ?? 0) < MAX_WAITS && !this.#triageFailed(item.event.victimId)) {
          const waiting = { ...item, waits: (item.waits ?? 0) + 1 };
          this.#events.update((queue) => queue.map((queued) => (queued.event.id === item.event.id ? waiting : queued)));
          await this.#put(EVENTS, waiting);
        } else {
          await this.#reject(item, result.code ?? 'INVALID_EVENT');
        }
      }
      if (accepted) this.$syncedAt.set(Date.now());
    }
  }

  async #send(incidentId: string, events: readonly MassCasualtyEvent[], session?: string): Promise<readonly MassCasualtyEventResult[]> {
    const context = session ? new HttpContext().set(COMMAND_SESSION, session) : undefined;
    try {
      return await firstValueFrom(this.#api.sendEvents(incidentId, events, context));
    } catch (error) {
      // Un evento mal formado no frena al resto: se manda de a uno y el que falla sale como rechazado.
      if (!(error instanceof HttpErrorResponse) || (error.status !== 400 && error.status !== 422) || events.length === 1) {
        if (error instanceof HttpErrorResponse && (error.status === 400 || error.status === 422))
          return [{ id: events[0]!.id, status: 'REJECTED', code: (readApiError(error).code ?? 'INVALID_EVENT') as MassCasualtyEventResult['code'] }];
        throw error;
      }
      const results: MassCasualtyEventResult[] = [];
      for (const event of events) results.push(...(await this.#send(incidentId, [event], session)));
      return results;
    }
  }

  /** Sale de la cola con su motivo. Si era el triage, lo que dependía de esa víctima sale igual. */
  async #reject(item: QueuedEvent, code: string) {
    const label = `${MASS_CASUALTY_EVENT_LABELS[item.event.type]}${this.$labels()[item.event.victimId] ? ' de ' + this.$labels()[item.event.victimId] : ''}`;
    this.$rejections.update((list) => [...list, { incidentId: item.incidentId, victimId: item.event.victimId, label, code }]);
    await this.#removeEvent(item.event.id);
    if (item.event.type !== 'VICTIM_TRIAGED') return;
    this.#failed.add(item.event.victimId);
    for (const dependent of this.#events().filter((queued) => queued.event.victimId === item.event.victimId)) await this.#removeEvent(dependent.event.id);
    for (const photo of this.#photos().filter((queued) => queued.victimId === item.event.victimId)) await this.#removePhoto(photo.id);
  }

  readonly #failed = new Set<string>();
  #triageFailed(victimId: string): boolean {
    return this.#failed.has(victimId);
  }

  async #flushPhotos() {
    for (const photo of [...this.#photos()]) {
      // Espera a que su víctima llegue.
      if (this.#events().some((item) => item.event.victimId === photo.victimId && item.event.type === 'VICTIM_TRIAGED')) continue;
      const context = photo.session ? new HttpContext().set(COMMAND_SESSION, photo.session) : undefined;
      try {
        const upload = await firstValueFrom(this.#api.createPhoto(photo.incidentId, photo.victimId, { id: photo.id, contentType: photo.contentType, sizeBytes: photo.blob.size, takenAt: photo.takenAt }, context));
        if (upload.uploadUrl) {
          // `fetch` falla con TypeError sin señal: se trata como un corte y se reintenta con el mismo id.
          await this.#api.uploadPhoto(upload, photo.blob).catch(() => {
            throw new HttpErrorResponse({ status: 0 });
          });
          await firstValueFrom(this.#api.confirmPhoto(photo.incidentId, photo.victimId, upload.photoId, context));
        }
        await this.#removePhoto(photo.id);
      } catch (error) {
        const { code, status } = readApiError(error);
        if (status === 0 || status >= 500 || code === 'FILE_NOT_UPLOADED') throw error;
        if (code === 'VICTIM_NOT_FOUND' && (photo.waits ?? 0) < MAX_WAITS && !this.#failed.has(photo.victimId)) {
          const waiting = { ...photo, waits: (photo.waits ?? 0) + 1 };
          this.#photos.update((photos) => photos.map((queued) => (queued.id === photo.id ? waiting : queued)));
          await this.#put(PHOTOS, waiting);
          continue;
        }
        const label = `Foto${this.$labels()[photo.victimId] ? ' de ' + this.$labels()[photo.victimId] : ''}`;
        this.$rejections.update((list) => [...list, { incidentId: photo.incidentId, victimId: photo.victimId, label, code: code ?? `HTTP_${status}` }]);
        await this.#removePhoto(photo.id);
      }
    }
  }

  #setLabel(victimId: string, label: string) {
    if (this.$labels()[victimId] === label) return;
    this.$labels.update((labels) => ({ ...labels, [victimId]: label }));
    writeLabels(this.$labels());
  }

  async #removeEvent(id: string) {
    this.#events.update((queue) => queue.filter((item) => item.event.id !== id));
    await this.#delete(EVENTS, id);
  }

  async #removePhoto(id: string) {
    this.#photos.update((queue) => queue.filter((photo) => photo.id !== id));
    await this.#delete(PHOTOS, id);
  }

  async #restore() {
    const limit = Date.now() - RETENTION_MS;
    const events = (await this.#all<QueuedEvent>(EVENTS)).filter((item) => Date.parse(item.event.occurredAt) >= limit);
    const photos = (await this.#all<QueuedPhoto>(PHOTOS)).filter((item) => Date.parse(item.takenAt) >= limit);
    this.#events.update((queue) => [...events.filter((item) => !queue.some((queued) => queued.event.id === item.event.id)), ...queue]);
    this.#photos.update((queue) => [...photos.filter((item) => !queue.some((queued) => queued.id === item.id)), ...queue]);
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

/** Las etiquetas de los últimos días (pocas: una por víctima registrada en este equipo). */
function readLabels(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(LABELS_KEY) ?? '{}') as Record<string, string>;
  } catch {
    return {};
  }
}

function writeLabels(labels: Readonly<Record<string, string>>) {
  try {
    const entries = Object.entries(labels).slice(-500);
    localStorage.setItem(LABELS_KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch {
    // Sin almacenamiento: las etiquetas igual llegan con la lista del backend.
  }
}

function openDb(name: string): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    try {
      const open = indexedDB.open(name, 1);
      open.onupgradeneeded = () => {
        open.result.createObjectStore(EVENTS, { keyPath: 'event.id' });
        open.result.createObjectStore(PHOTOS, { keyPath: 'id' });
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
