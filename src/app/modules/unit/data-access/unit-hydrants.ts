import { computed, effect, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, EMPTY, exhaustMap, from, switchMap } from 'rxjs';
import { RealtimeService } from 'src/app/core/services/realtime';
import { Hydrant } from 'src/app/shared/hydrants';
import { UnitOutbox } from './unit-outbox';
import { UnitStore } from './unit.store';
import { VehicleTabletApi } from './vehicle-tablet.api';

const DB = 'gerab-unit-hydrants';
const STORE = 'catalog';
const KEY = 'list';
/** El cuerpo de la tablet, para entrar a su sala también al arrancar sin señal (el estado no se guarda en el equipo). */
const TENANT_KEY = 'gerab-unit-tenant';
/** Sin conexión en vivo: la lista cambia poco y casi siempre responde 304. Con conexión, el respaldo es cada 5 min. */
const POLL_MS = 60_000;

type Saved = Readonly<{ etag: string | null; hydrants: readonly Hydrant[]; savedAt: string }>;

/**
 * Grifos del cuerpo en la tablet (contrato 20): la lista completa guardada en el equipo (IndexedDB), para dibujar el mapa
 * también en reposo y sin señal. Se pide con `If-None-Match` al abrir, al reconectar y con cada `hydrant.updated` de la
 * sala `hydrants:<tenantId>` (contrato 22: el `tenantId` viene en el estado). Sin conexión en vivo, cada 60 s.
 * Los cambios de estado que siguen en la cola se ven encima de la lista guardada, como el resto de los eventos.
 */
@Injectable()
export class UnitHydrants {
  readonly #api = inject(VehicleTabletApi);
  readonly #outbox = inject(UnitOutbox);
  readonly #db = openDb();
  readonly #saved = signal<Saved | null>(null);

  /** La lista con los cambios de estado que la tablet todavía no envía. */
  readonly $hydrants = computed<readonly Hydrant[]>(() => {
    const hydrants = this.#saved()?.hydrants ?? [];
    const pending = new Map<string, { status: Hydrant['status']; note: string | null; at: string }>();
    for (const { event } of [...this.#outbox.$queue()].sort((a, b) => a.event.occurredAt.localeCompare(b.event.occurredAt))) {
      if (event.type === 'HYDRANT_STATUS_REPORTED') pending.set(event.hydrantId, { status: event.hydrantStatus, note: event.note ?? null, at: event.occurredAt });
    }
    if (!pending.size) return hydrants;
    return hydrants.map((hydrant) => {
      const change = pending.get(hydrant.id);
      return change ? { ...hydrant, status: change.status, statusNote: change.note, statusChangedAt: change.at } : hydrant;
    });
  });
  /** Cuándo se guardó la lista (para decir «sin señal, lista del …»). */
  readonly $savedAt = computed(() => this.#saved()?.savedAt ?? null);

  constructor() {
    const restored = this.#restore();
    const store = inject(UnitStore);
    const savedTenant = readTenant();
    const $tenantId = computed(() => store.$state()?.tenantId ?? savedTenant);
    let written = savedTenant;
    effect(() => {
      const tenantId = store.$state()?.tenantId;
      if (tenantId && tenantId !== written) writeTenant((written = tenantId));
    });
    inject(RealtimeService)
      .watch({ rooms: () => [$tenantId() ? `hydrants:${$tenantId()}` : ''], types: ['hydrant.updated'], pollMs: POLL_MS })
      .pipe(
        exhaustMap(() => from(restored).pipe(switchMap(() => this.#api.hydrants(this.#saved()?.etag ?? null).pipe(catchError(() => EMPTY))))),
        takeUntilDestroyed(),
      )
      .subscribe((result) => {
        if (result) void this.#save({ etag: result.etag, hydrants: result.hydrants, savedAt: new Date().toISOString() });
      });
  }

  /** El grifo que se tocó en el mapa o en la lista: abre el cambio de su estado. */
  readonly $selectedId = signal<string | null>(null);
  readonly $selected = computed(() => {
    const id = this.$selectedId();
    return id ? this.find(id) : null;
  });

  select(id: string | null) {
    this.$selectedId.set(id);
  }

  find(id: string): Hydrant | null {
    return this.$hydrants().find((hydrant) => hydrant.id === id) ?? null;
  }

  async #restore() {
    const db = await this.#db;
    if (!db) return;
    const saved = await new Promise<Saved | undefined>((resolve) => {
      const request = db.transaction(STORE, 'readonly').objectStore(STORE).get(KEY);
      request.onsuccess = () => resolve(request.result as Saved | undefined);
      request.onerror = () => resolve(undefined);
    });
    // Si la red respondió antes de leer el equipo, manda la red.
    if (saved && !this.#saved()) this.#saved.set(saved);
  }

  async #save(saved: Saved) {
    this.#saved.set(saved);
    const db = await this.#db;
    db?.transaction(STORE, 'readwrite').objectStore(STORE).put(saved, KEY);
  }
}

function readTenant(): string | null {
  try {
    return localStorage.getItem(TENANT_KEY);
  } catch {
    return null;
  }
}

function writeTenant(tenantId: string) {
  try {
    localStorage.setItem(TENANT_KEY, tenantId);
  } catch {
    // Sin almacenamiento: entra a la sala cuando llegue el estado.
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
