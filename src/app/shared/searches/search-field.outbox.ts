import { HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { readApiError } from 'src/app/core/utils';
import { searchErrorText } from './searches';
import { SearchClueInput, SearchesApi, SearchPositionPoint, SearchReportInput } from './searches.api';

const DB = 'gerab-search-field';
const ITEMS = 'items';
const POSITIONS_KEY = 'gerab.search-positions';
const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'];
const PHOTO_MAX_BYTES = 10 * 1024 * 1024;
const POSITIONS_BATCH = 50;

type QueuedItem =
  | { key?: number; kind: 'report'; incidentId: string; body: SearchReportInput }
  | { key?: number; kind: 'clue'; incidentId: string; clueId: string; body: SearchClueInput }
  | { key?: number; kind: 'photo'; incidentId: string; clueId: string; fileId: string; blob: Blob; contentType: string; takenAt: string };
type QueuedPosition = Readonly<{ incidentId: string; point: SearchPositionPoint }>;

/**
 * Lo que se hace en terreno durante una búsqueda (contrato 25): reportes del jefe de equipo, indicios con sus fotos y
 * las posiciones del jefe. En terreno suele no haber señal: todo queda en el equipo (IndexedDB; las posiciones en
 * localStorage), con su id y su hora real, y sale en orden al recuperar la conexión. Lo que el backend rechaza no se
 * reintenta: se avisa en `$rejections`.
 */
@Injectable({ providedIn: 'root' })
export class SearchFieldOutbox {
  readonly #api = inject(SearchesApi);
  readonly #db = openDb();
  /** Cuántas cosas faltan por enviar (sin contar posiciones). */
  readonly $pending = signal(0);
  readonly $rejections = signal<readonly string[]>([]);
  #flushing = false;

  constructor() {
    if (typeof window !== 'undefined') window.addEventListener('online', () => void this.flush());
    void this.#count().then(() => this.flush());
  }

  /** «Sin novedad», «Necesito apoyo» o «Sector terminado». */
  async report(incidentId: string, body: SearchReportInput) {
    await this.#add({ kind: 'report', incidentId, body });
  }

  /** Un indicio nuevo con su foto (opcional). La foto se revisa antes de guardarla: tipo y peso. */
  async clue(incidentId: string, clueId: string, body: SearchClueInput, photo: File | null): Promise<string | null> {
    if (photo) {
      const contentType = photo.type || 'image/jpeg';
      if (!PHOTO_TYPES.includes(contentType)) return 'Solo fotos JPEG, PNG, WebP o HEIC.';
      if (photo.size > PHOTO_MAX_BYTES) return 'La foto pesa más de 10 MB.';
    }
    await this.#add({ kind: 'clue', incidentId, clueId, body });
    if (photo) await this.photo(incidentId, clueId, photo);
    return null;
  }

  async photo(incidentId: string, clueId: string, photo: File) {
    const contentType = photo.type === 'image/heif' ? 'image/heic' : photo.type || 'image/jpeg';
    const takenAt = new Date(Math.min(photo.lastModified || Date.now(), Date.now())).toISOString();
    await this.#add({ kind: 'photo', incidentId, clueId, fileId: crypto.randomUUID(), blob: photo, contentType, takenAt });
  }

  /** Posiciones del jefe de equipo: se juntan y salen en lotes de hasta 50. */
  position(incidentId: string, point: SearchPositionPoint) {
    writePositions([...readPositions(), { incidentId, point }]);
    void this.flush();
  }

  dismissRejections() {
    this.$rejections.set([]);
  }

  async flush() {
    if (this.#flushing) return;
    this.#flushing = true;
    try {
      await this.#flushItems();
      await this.#flushPositions();
    } catch {
      // Sin señal: se reintenta al volver la conexión.
    } finally {
      this.#flushing = false;
      await this.#count();
    }
  }

  async #flushItems() {
    const db = await this.#db;
    if (!db) return;
    for (;;) {
      const item = await first(db);
      if (!item) return;
      try {
        await this.#send(item);
      } catch (error) {
        const { code, status, details } = readApiError(error);
        if (status === 0 || status >= 500 || code === 'FILE_NOT_UPLOADED') throw error;
        this.$rejections.update((list) => [...list, `${item.kind === 'report' ? 'Reporte' : item.kind === 'clue' ? 'Indicio' : 'Foto'}: ${searchErrorText(code, details)}`]);
      }
      await remove(db, item.key!);
      await this.#count();
    }
  }

  async #send(item: QueuedItem) {
    if (item.kind === 'report') return void (await firstValueFrom(this.#api.myReport(item.incidentId, item.body)));
    if (item.kind === 'clue') return void (await firstValueFrom(this.#api.saveClue(item.incidentId, item.clueId, item.body)));
    const upload = await firstValueFrom(
      this.#api.clueFile(item.incidentId, item.clueId, { id: item.fileId, contentType: item.contentType, sizeBytes: item.blob.size, takenAt: item.takenAt }),
    );
    if (!upload.uploadUrl) return; // Ya estaba confirmada (reintento).
    const response = await fetch(upload.uploadUrl, { method: 'PUT', body: item.blob, headers: upload.uploadHeaders }).catch(() => {
      throw new HttpErrorResponse({ status: 0 });
    });
    if (!response.ok) throw new HttpErrorResponse({ status: 0 });
    await firstValueFrom(this.#api.confirmClueFile(item.incidentId, item.clueId, upload.fileId));
  }

  async #flushPositions() {
    for (;;) {
      const queued = readPositions();
      if (!queued.length) return;
      const incidentId = queued[0].incidentId;
      const batch = queued.filter((item) => item.incidentId === incidentId).slice(0, POSITIONS_BATCH);
      try {
        // Cada punto vuelve aceptado, repetido o descartado: ninguno se reintenta.
        await firstValueFrom(this.#api.myPositions(incidentId, batch.map((item) => item.point)));
      } catch (error) {
        const { status } = readApiError(error);
        if (status === 0 || status >= 500) throw error;
      }
      const sent = new Set(batch.map((item) => item.point.id));
      writePositions(readPositions().filter((item) => !sent.has(item.point.id)));
    }
  }

  async #add(item: QueuedItem) {
    const db = await this.#db;
    if (db) await request(db.transaction(ITEMS, 'readwrite').objectStore(ITEMS).add(item));
    await this.#count();
    void this.flush();
  }

  async #count() {
    const db = await this.#db;
    this.$pending.set(db ? await request(db.transaction(ITEMS, 'readonly').objectStore(ITEMS).count()) : 0);
  }
}

function openDb(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    try {
      const open = indexedDB.open(DB, 1);
      open.onupgradeneeded = () => open.result.createObjectStore(ITEMS, { keyPath: 'key', autoIncrement: true });
      open.onsuccess = () => resolve(open.result);
      open.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

/** El más antiguo: se envían en el orden en que se hicieron (el indicio antes que su foto). */
function first(db: IDBDatabase): Promise<QueuedItem | null> {
  return new Promise((resolve) => {
    const cursor = db.transaction(ITEMS, 'readonly').objectStore(ITEMS).openCursor();
    cursor.onsuccess = () => resolve((cursor.result?.value as QueuedItem | undefined) ?? null);
    cursor.onerror = () => resolve(null);
  });
}

function remove(db: IDBDatabase, key: number): Promise<undefined> {
  return request(db.transaction(ITEMS, 'readwrite').objectStore(ITEMS).delete(key));
}

function request<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function readPositions(): QueuedPosition[] {
  try {
    return JSON.parse(localStorage.getItem(POSITIONS_KEY) ?? '[]') as QueuedPosition[];
  } catch {
    return [];
  }
}

function writePositions(list: readonly QueuedPosition[]) {
  try {
    localStorage.setItem(POSITIONS_KEY, JSON.stringify(list.slice(-500)));
  } catch {
    // Sin almacenamiento: se pierden las posiciones, no los reportes ni los indicios.
  }
}
