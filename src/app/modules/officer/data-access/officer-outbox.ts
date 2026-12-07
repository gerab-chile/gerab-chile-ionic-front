import { HttpContext, HttpErrorResponse } from '@angular/common/http';
import { computed, inject, Injectable, InjectionToken, signal } from '@angular/core';
import { COMMAND_SESSION } from 'src/app/core/interceptor/kiosk.interceptor';
import { firstValueFrom } from 'rxjs';
import { readApiError } from 'src/app/core/utils';
import { LOGISTICS_EVENT_TYPES } from 'src/app/shared/logistics/logistics';
import { rejectionCode } from 'src/app/shared/task-force/task-force';
import { OfficerApi } from './officer.api';
import { CommandEvent, CommandEventInput, CommandEventResult, CommandEventWarningCode, FieldReportSave, FieldValue, PendingPhoto } from './officer.models';

const DB = 'gerab-officer';

/**
 * La tablet de mando (contrato 37) usa esta misma cola con su propia base y la sesión del oficial ingresado: cada evento
 * guarda la sesión en que se registró y sale con ella, aunque después entre otro oficial.
 */
export const OFFICER_OUTBOX_OPTIONS = new InjectionToken<Readonly<{ db: string; session: () => string | null }>>('OFFICER_OUTBOX_OPTIONS');
const EVENTS = 'events';
const FIELDS = 'fields';
const PHOTOS = 'photos';
/** Como la tablet: lo marcado sin señal se guarda hasta 72 h. */
const RETENTION_MS = 72 * 3600_000;
const EVENT_BATCH = 100;
const RETRY_MS = 5000;
/** Más que una vuelta del panel (5 s) con su demora. */
const SETTLED_MS = 60_000;

export type QueuedCommandEvent = Readonly<{ incidentId: string; event: CommandEvent; queuedAt: string; session?: string }>;
/** Un campo de la toma de datos escrito en el equipo y todavía no guardado (la clave es `incidentId|key`). */
export type QueuedField = Readonly<{ id: string; incidentId: string; key: string; value: FieldValue; updatedAt: string }>;
/** Lo que el backend no aceptó: sale de la cola y queda a la vista con su motivo. */
export type OfficerRejection = Readonly<{ incidentId: string; what: 'event' | 'field' | 'photo'; label: string; code: string }>;
export type OfficerWarning = Readonly<{ incidentId: string; event: CommandEvent; warnings: readonly CommandEventWarningCode[] }>;

/**
 * Cola sin señal del oficial a cargo (contrato 11, «Sin señal»), igual que la de la tablet: cada toque (mando, hito,
 * anulación, nota), cada campo de la toma de datos y cada foto se guardan primero en el equipo (IndexedDB) y salen cada
 * 5 s o apenas vuelve la señal. El backend es idempotente por id y, en la toma de datos, gana el `updatedAt` más nuevo
 * por campo: reenviar tras un corte no duplica ni pisa lo de otro celular.
 *
 * Fotos: 1) `POST photos` con su id, 2) el archivo a la URL firmada, 3) `confirm`. Si se corta en medio, se repite todo
 * con el mismo id (el backend entrega otra URL, o `uploadUrl` null si ya estaba confirmada).
 */
@Injectable({ providedIn: 'root' })
export class OfficerOutbox {
  readonly #api = inject(OfficerApi);
  readonly #options = inject(OFFICER_OUTBOX_OPTIONS, { optional: true });
  readonly #db = openDb(this.#options?.db ?? DB);
  readonly #events = signal<readonly QueuedCommandEvent[]>([]);
  readonly #fields = signal<readonly QueuedField[]>([]);
  readonly #photos = signal<readonly PendingPhoto[]>([]);
  #flushing = false;

  readonly $events = this.#events.asReadonly();
  readonly $fields = this.#fields.asReadonly();
  readonly $photos = this.#photos.asReadonly();
  readonly $pendingCount = computed(() => this.#events().length + this.#fields().length + this.#photos().length);
  /** Aceptados hace poco: el panel los sigue mostrando hasta que su `GET` los traiga (ver `UnitOutbox.$settled`). */
  readonly $settled = signal<readonly Readonly<{ item: QueuedCommandEvent; at: number }>[]>([]);
  /** El último envío no tuvo respuesta. */
  readonly $offline = signal(!navigator.onLine);
  readonly $rejections = signal<readonly OfficerRejection[]>([]);
  /** Avisos de eventos aceptados (por ejemplo `NOT_IN_INCIDENT` al tomar el mando). */
  readonly $warnings = signal<readonly OfficerWarning[]>([]);
  /** La última respuesta del guardado de la toma de datos, por emergencia. */
  readonly $fieldReportSaved = signal<Readonly<Record<string, FieldReportSave>>>({});
  readonly ready: Promise<void>;

  constructor() {
    this.ready = this.#restore();
    setInterval(() => void this.flush(), RETRY_MS);
    window.addEventListener('online', () => void this.flush());
  }

  async enqueue(incidentId: string, input: CommandEventInput): Promise<CommandEvent> {
    // La logística (contrato 54) no está en el enum del lote del mando: viaja en la misma cola y sale por su lote.
    const event = { ...input, id: crypto.randomUUID(), occurredAt: new Date().toISOString() } as unknown as CommandEvent;
    const session = this.#options?.session() ?? null;
    const item: QueuedCommandEvent = { incidentId, event, queuedAt: event.occurredAt, ...(session ? { session } : {}) };
    this.#events.update((queue) => [...queue, item]);
    await this.#put(EVENTS, item);
    void this.flush();
    return event;
  }

  /** Un campo escrito: reemplaza lo pendiente del mismo campo y lleva la hora del celular. */
  async setField(incidentId: string, key: string, value: FieldValue) {
    const item: QueuedField = { id: `${incidentId}|${key}`, incidentId, key, value, updatedAt: new Date().toISOString() };
    this.#fields.update((fields) => [...fields.filter((field) => field.id !== item.id), item]);
    await this.#put(FIELDS, item);
  }

  async addPhoto(photo: PendingPhoto) {
    this.#photos.update((photos) => [...photos, photo]);
    await this.#put(PHOTOS, photo);
    void this.flush();
  }

  dismissRejections() {
    this.$rejections.set([]);
  }

  dismissWarnings() {
    this.$warnings.set([]);
  }

  /** Envía lo pendiente. Un envío a la vez; lo que llegue mientras tanto sale en la vuelta siguiente. */
  async flush() {
    if (this.#flushing) return;
    this.#flushing = true;
    try {
      await this.ready;
      await this.#flushEvents();
      await this.#flushFields();
      await this.#flushPhotos();
      this.$offline.set(false);
    } catch (error) {
      // Sin señal (0) o el servidor caído (5xx): se reintenta. Otro error se registra y sigue en la próxima vuelta.
      const status = error instanceof HttpErrorResponse ? error.status : 0;
      if (status === 0 || status >= 500) this.$offline.set(true);
      else console.error('La cola del oficial no pudo enviar', error);
    } finally {
      this.#flushing = false;
    }
  }

  async #flushEvents() {
    while (this.#events().length) {
      const { incidentId, session, event: first } = this.#events()[0]!;
      // Contrato 54: la logística sale por su propio lote; cada vuelta manda solo un canal.
      const logistics = LOGISTICS_EVENT_TYPES.has(first.type);
      const batch = this.#events()
        .filter((item) => item.incidentId === incidentId && item.session === session && LOGISTICS_EVENT_TYPES.has(item.event.type) === logistics)
        .sort((a, b) => a.event.occurredAt.localeCompare(b.event.occurredAt))
        .slice(0, EVENT_BATCH);
      const results = await this.#send(incidentId, batch.map((item) => item.event), session, logistics);
      for (const result of results) {
        const item = batch.find((candidate) => candidate.event.id === result.id);
        if (!item) continue;
        if (result.status === 'REJECTED') {
          this.$rejections.update((list) => [...list, { incidentId, what: 'event', label: eventLabel(item.event), code: rejectionCode(result.code, (result as Readonly<{ details?: unknown }>).details) }]);
        } else {
          this.#settle(item);
          if (result.warnings.length) this.$warnings.update((list) => [...list, { incidentId, event: item.event, warnings: result.warnings }]);
        }
        await this.#removeEvent(item.event.id);
      }
      if (!results.length) break;
    }
  }

  async #send(incidentId: string, events: readonly CommandEvent[], session?: string, logistics = false): Promise<readonly CommandEventResult[]> {
    try {
      const context = session ? new HttpContext().set(COMMAND_SESSION, session) : undefined;
      return await firstValueFrom(logistics ? this.#api.sendLogisticsEvents(incidentId, events, context) : this.#api.sendEvents(incidentId, events, context));
    } catch (error) {
      // Un evento mal formado no debe frenar al resto: se manda de a uno y el que falla sale como rechazado.
      if (!isInvalidBody(error)) throw error;
      if (events.length === 1) return [{ id: events[0]!.id, status: 'REJECTED', code: (readApiError(error).code ?? 'INVALID_EVENT') as CommandEventResult['code'], warnings: [] }];
      const results: CommandEventResult[] = [];
      for (const event of events) results.push(...(await this.#send(incidentId, [event], session, logistics)));
      return results;
    }
  }

  async #flushFields() {
    while (this.#fields().length) {
      const incidentId = this.#fields()[0]!.incidentId;
      const batch = this.#fields().filter((field) => field.incidentId === incidentId);
      try {
        const saved = await firstValueFrom(this.#api.saveFieldReport(incidentId, Object.fromEntries(batch.map((field) => [field.key, { value: field.value, updatedAt: field.updatedAt }]))));
        this.$fieldReportSaved.update((all) => ({ ...all, [incidentId]: saved }));
        await this.#dropFields(batch);
      } catch (error) {
        const { code, details, status } = readApiError(error);
        if (status === 0 || status >= 500) throw error;
        // Un valor inválido sale solo; con la emergencia cerrada o sin permiso, sale todo lo de esa emergencia.
        const key = code === 'FIELD_REPORT_INVALID_VALUE' && typeof details['key'] === 'string' ? details['key'] : null;
        const dropped = key ? batch.filter((field) => field.key === key) : batch;
        this.$rejections.update((list) => [...list, ...dropped.map((field) => ({ incidentId, what: 'field' as const, label: field.key, code: code ?? `HTTP_${status}` }))]);
        await this.#dropFields(dropped);
      }
    }
  }

  /** Sale de la cola solo lo enviado: si el campo se volvió a escribir mientras viajaba, lo nuevo se queda. */
  async #dropFields(sent: readonly QueuedField[]) {
    const done = sent.filter((field) => this.#fields().find((queued) => queued.id === field.id)?.updatedAt === field.updatedAt);
    this.#fields.update((fields) => fields.filter((field) => !done.includes(field)));
    await Promise.all(done.map((field) => this.#delete(FIELDS, field.id)));
  }

  async #flushPhotos() {
    for (const photo of [...this.#photos()]) {
      try {
        const upload = await firstValueFrom(
          this.#api.createPhoto(photo.incidentId, {
            id: photo.id,
            contentType: photo.contentType,
            sizeBytes: photo.file.size,
            takenAt: photo.takenAt,
            ...(photo.lat === undefined ? {} : { lat: photo.lat, lng: photo.lng }),
            ...(photo.caption ? { caption: photo.caption } : {}),
          }),
        );
        if (upload.uploadUrl) {
          // `fetch` falla con TypeError sin señal: se trata como un corte y se reintenta.
          await this.#api.uploadPhoto(upload, photo.file).catch(() => {
            throw new HttpErrorResponse({ status: 0 });
          });
          await firstValueFrom(this.#api.confirmPhoto(photo.incidentId, upload.photoId));
        }
        await this.#removePhoto(photo.id);
      } catch (error) {
        const { code, status } = readApiError(error);
        if (status === 0 || status >= 500 || code === 'FILE_NOT_UPLOADED') throw error;
        this.$rejections.update((list) => [...list, { incidentId: photo.incidentId, what: 'photo', label: 'Foto', code: code ?? `HTTP_${status}` }]);
        await this.#removePhoto(photo.id);
      }
    }
  }

  #settle(item: QueuedCommandEvent) {
    const now = Date.now();
    this.$settled.update((settled) => [...settled.filter((entry) => now - entry.at < SETTLED_MS), { item, at: now }]);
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
    const recent = <T>(items: T[], at: (item: T) => string) => items.filter((item) => Date.parse(at(item)) >= limit);
    const events = recent(await this.#all<QueuedCommandEvent>(EVENTS), (item) => item.queuedAt);
    const fields = recent(await this.#all<QueuedField>(FIELDS), (item) => item.updatedAt);
    const photos = recent(await this.#all<PendingPhoto>(PHOTOS), (item) => item.takenAt);
    this.#events.update((queue) => [...events.filter((item) => !queue.some((queued) => queued.event.id === item.event.id)), ...queue]);
    this.#fields.update((queue) => [...fields.filter((item) => !queue.some((queued) => queued.id === item.id)), ...queue]);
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

function eventLabel(event: CommandEvent): string {
  switch (event.type) {
    case 'TAKE_COMMAND':
      return 'Tomar el mando';
    case 'MILESTONE':
      return 'Hito';
    case 'VOID_MILESTONE':
      return 'Anular un hito';
    case 'NOTE':
      return 'Nota';
    case 'ERA_ENTERED':
    case 'ERA_READING':
    case 'ERA_EXITED':
    case 'ERA_VOIDED':
    case 'ACCOUNTABILITY_STARTED':
    case 'ACCOUNTABILITY_CONFIRMED':
    case 'ACCOUNTABILITY_CLOSED':
      return 'Personal y ERA';
    case 'MAYDAY_DECLARED':
    case 'MAYDAY_UPDATED':
    case 'MAYDAY_LOCATED':
    case 'MAYDAY_RESCUE_SENT':
    case 'MAYDAY_RESOLVED':
      return 'MAYDAY';
    case 'SECTOR_SAVED':
    case 'SECTOR_STATUS_SET':
    case 'SECTOR_MEMBER_SET':
    case 'RELIEF_STARTED':
    case 'RELIEF_ENDED':
    case 'UNIT_RELIEVED':
    case 'EXTERNAL_UNIT_SAVED':
    case 'EXTERNAL_UNIT_STATUS_SET':
    case 'EXTERNAL_UNIT_CONFIRMED':
    case 'EXTERNAL_UNIT_DECLINED':
    case 'OPERATIONAL_PERIOD_SET':
      return 'Fuerza de tarea';
    default:
      if (LOGISTICS_EVENT_TYPES.has(event.type)) return 'Logística';
      return 'Tablero de mando';
  }
}

/** El backend no aceptó el cuerpo (validación): reintentarlo igual no sirve. */
function isInvalidBody(error: unknown): boolean {
  return error instanceof HttpErrorResponse && (error.status === 400 || error.status === 422);
}

function openDb(name: string): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    try {
      const open = indexedDB.open(name, 1);
      open.onupgradeneeded = () => {
        open.result.createObjectStore(EVENTS, { keyPath: 'event.id' });
        open.result.createObjectStore(FIELDS, { keyPath: 'id' });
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
