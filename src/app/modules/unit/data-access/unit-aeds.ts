import { computed, effect, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, EMPTY, exhaustMap, from, switchMap } from 'rxjs';
import { RealtimeService } from 'src/app/core/services/realtime';
import { Aed } from 'src/app/shared/aeds';
import { UnitOutbox } from './unit-outbox';
import { UnitStore } from './unit.store';
import { VehicleTabletApi } from './vehicle-tablet.api';

const DB = 'gerab-unit-aeds';
const STORE = 'catalog';
const KEY = 'list';
/** Lo guarda `UnitHydrants`: el cuerpo de la tablet, para entrar a su sala también al arrancar sin señal. */
const TENANT_KEY = 'gerab-unit-tenant';
/** Para calcular «abierto ahora» sin señal (el estado no se guarda en el equipo). */
const TIME_ZONE_KEY = 'gerab-unit-time-zone';
const POLL_MS = 60_000;

type Saved = Readonly<{ etag: string | null; aeds: readonly Aed[]; savedAt: string }>;

/**
 * Desfibriladores del cuerpo en la tablet (contrato 31): como los grifos, la lista completa guardada en el equipo
 * (IndexedDB) para el mapa en reposo y sin señal. Se pide con `If-None-Match` al abrir, al reconectar y con cada
 * `aed.updated` de la sala `hydrants:<tenantId>`. Los cambios de estado que siguen en la cola se ven encima. La zona
 * horaria del cuerpo (`timeZone` del estado) se guarda para calcular «abierto ahora» sin señal.
 */
@Injectable()
export class UnitAeds {
  readonly #api = inject(VehicleTabletApi);
  readonly #outbox = inject(UnitOutbox);
  readonly #store = inject(UnitStore);
  readonly #db = openDb();
  readonly #saved = signal<Saved | null>(null);
  readonly #savedTimeZone = read(TIME_ZONE_KEY);

  /** La zona del cuerpo: la del estado o la última guardada. */
  readonly $timeZone = computed(() => this.#store.$state()?.timeZone ?? this.#savedTimeZone);

  readonly $aeds = computed<readonly Aed[]>(() => {
    const aeds = this.#saved()?.aeds ?? [];
    const pending = new Map<string, { status: Aed['status']; note: string | null; at: string }>();
    for (const { event } of [...this.#outbox.$queue()].sort((a, b) => a.event.occurredAt.localeCompare(b.event.occurredAt))) {
      if (event.type === 'AED_STATUS_REPORTED') pending.set(event.aedId, { status: event.aedStatus, note: event.note ?? null, at: event.occurredAt });
    }
    if (!pending.size) return aeds;
    return aeds.map((aed) => {
      const change = pending.get(aed.id);
      return change ? { ...aed, status: change.status, statusNote: change.note, statusChangedAt: change.at } : aed;
    });
  });

  /** El DEA que se tocó en el mapa o en la lista. */
  readonly $selectedId = signal<string | null>(null);
  readonly $selected = computed(() => {
    const id = this.$selectedId();
    return id ? (this.$aeds().find((aed) => aed.id === id) ?? null) : null;
  });

  constructor() {
    const restored = this.#restore();
    let written = this.#savedTimeZone;
    effect(() => {
      const timeZone = this.#store.$state()?.timeZone;
      if (timeZone && timeZone !== written) write(TIME_ZONE_KEY, (written = timeZone));
    });
    const savedTenant = read(TENANT_KEY);
    const $tenantId = computed(() => this.#store.$state()?.tenantId ?? savedTenant);
    inject(RealtimeService)
      .watch({ rooms: () => [$tenantId() ? `hydrants:${$tenantId()}` : ''], types: ['aed.updated'], pollMs: POLL_MS })
      .pipe(
        exhaustMap(() => from(restored).pipe(switchMap(() => this.#api.aeds(this.#saved()?.etag ?? null).pipe(catchError(() => EMPTY))))),
        takeUntilDestroyed(),
      )
      .subscribe((result) => {
        if (result) void this.#save({ etag: result.etag, aeds: result.aeds, savedAt: new Date().toISOString() });
      });
  }

  select(id: string | null) {
    this.$selectedId.set(id);
  }

  async #restore() {
    const db = await this.#db;
    if (!db) return;
    const saved = await new Promise<Saved | undefined>((resolve) => {
      const request = db.transaction(STORE, 'readonly').objectStore(STORE).get(KEY);
      request.onsuccess = () => resolve(request.result as Saved | undefined);
      request.onerror = () => resolve(undefined);
    });
    if (saved && !this.#saved()) this.#saved.set(saved);
  }

  async #save(saved: Saved) {
    this.#saved.set(saved);
    const db = await this.#db;
    db?.transaction(STORE, 'readwrite').objectStore(STORE).put(saved, KEY);
  }
}

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Sin almacenamiento: se usa la del estado cuando llegue.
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
