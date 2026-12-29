import { computed, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, EMPTY, exhaustMap, Observable, of } from 'rxjs';
import { RealtimeService } from 'src/app/core/services/realtime';
import { markFields, TacticalMap, TacticalMapWriter, TacticalMark, toGeoJson } from 'src/app/shared/tactical-map';
import { UnitOutbox } from './unit-outbox';
import { UnitStore } from './unit.store';
import { VehicleTabletApi } from './vehicle-tablet.api';
import { TabletTacticalMark } from './vehicle-tablet.models';

const DB = 'gerab-unit-tactical-map';
const STORE = 'maps';
const POLL_MS = 15_000;

type Saved = Readonly<{ incidentId: string; etag: string | null; map: TacticalMap; savedAt: string }>;

/**
 * El mapa táctico de la emergencia en curso en la tablet (contrato 32). Se pide con `If-None-Match` al tener despacho y
 * con cada `tactical-map.updated` de la sala `incident:<id>` (la tablet despachada ya entra), y la última respuesta
 * queda en el equipo para verla sin señal. Lo que marca la tripulación sale por la cola de eventos y se ve encima al
 * instante: guardar (`TACTICAL_MARK_SAVED`), quitar (`TACTICAL_MARK_REMOVED`) y el viento (`WIND_REPORTED`).
 */
@Injectable()
export class UnitTacticalMap {
  readonly #api = inject(VehicleTabletApi);
  readonly #outbox = inject(UnitOutbox);
  readonly #store = inject(UnitStore);
  readonly #db = openDb();
  readonly #saved = signal<Saved | null>(null);
  readonly #incidentId = computed(() => this.#store.$dispatch()?.incident.id ?? null);
  /** La pantalla completa del mapa táctico (la abre «Mapa táctico» desde el mapa de la salida). */
  readonly $open = signal(false);

  /** El mapa de la emergencia en curso con lo pendiente de la cola encima; null sin despacho o mientras no llega. */
  readonly $map = computed<TacticalMap | null>(() => {
    const incidentId = this.#incidentId();
    const saved = this.#saved();
    if (!incidentId || saved?.incidentId !== incidentId) return null;
    const dispatchId = this.#store.$dispatch()?.dispatchId;
    let { marks, wind } = saved.map;
    const vehicle = this.#store.$state()?.vehicle.code ?? null;
    for (const { event } of [...this.#outbox.$queue()].sort((a, b) => a.event.occurredAt.localeCompare(b.event.occurredAt))) {
      if (event.dispatchId !== dispatchId) continue;
      if (event.type === 'TACTICAL_MARK_SAVED') {
        const current = marks.find((mark) => mark.id === event.mark.id);
        const mark = pendingMark(event.mark, current, incidentId, vehicle, event.occurredAt);
        marks = current ? marks.map((item) => (item.id === mark.id ? mark : item)) : [...marks, mark];
      } else if (event.type === 'TACTICAL_MARK_REMOVED') {
        marks = marks.filter((mark) => mark.id !== event.markId);
      } else if (event.type === 'WIND_REPORTED') {
        wind = { fromDegrees: event.fromDegrees, speedKmh: event.speedKmh, gustKmh: event.gustKmh ?? null, temperatureC: event.temperatureC ?? null, humidityPct: event.humidityPct ?? null, observedAt: event.occurredAt, reportedBy: vehicle };
      }
    }
    return { ...saved.map, marks, wind };
  });

  /** Marcar desde la tablet: va a la cola (también sin señal), así que siempre termina bien. */
  readonly writer: TacticalMapWriter = {
    save: (draft) => {
      const mark: TabletTacticalMark = { id: draft.id, kind: draft.kind, geometry: toGeoJson(draft.geometry), ...markFields(draft) };
      return this.#emit(() => this.#store.event({ type: 'TACTICAL_MARK_SAVED', mark }));
    },
    remove: (mark) => this.#emit(() => this.#store.event({ type: 'TACTICAL_MARK_REMOVED', markId: mark.id })),
    // La cola no tiene «quitar el viento»: desde la tablet solo se informa.
    wind: (wind) => (wind ? this.#emit(() => this.#store.event({ type: 'WIND_REPORTED', ...wind })) : of(undefined)),
  };

  constructor() {
    const restored = this.#restore();
    inject(RealtimeService)
      .watch({ rooms: () => [this.#incidentId() ? `incident:${this.#incidentId()}` : ''], types: ['tactical-map.updated'], pollMs: POLL_MS })
      .pipe(
        exhaustMap(() => {
          const incidentId = this.#incidentId();
          if (!incidentId) return EMPTY;
          return new Observable<void>((subscriber) => {
            void restored.then(() => {
              const saved = this.#saved();
              const etag = saved?.incidentId === incidentId ? saved.etag : null;
              this.#api
                .tacticalMap(incidentId, etag)
                .pipe(catchError(() => EMPTY))
                .subscribe({
                  next: (result) => {
                    if (result && result.map.incidentId === this.#incidentId()) void this.#save({ incidentId, etag: result.etag, map: result.map, savedAt: new Date().toISOString() });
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

  #emit(action: () => void): Observable<void> {
    action();
    return of(undefined);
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
    // Solo la emergencia en curso: la anterior ya no sirve sin señal.
    db?.transaction(STORE, 'readwrite').objectStore(STORE).put(saved, 'current');
  }
}

/** Cómo se ve una marca que todavía está en la cola: la sigla del carro como autor y la hora del evento. */
function pendingMark(input: TabletTacticalMark, current: TacticalMark | undefined, incidentId: string, vehicle: string | null, at: string): TacticalMark {
  return {
    id: input.id,
    incidentId,
    kind: current?.kind ?? input.kind,
    geometry: input.geometry as TacticalMark['geometry'],
    label: input.label ?? null,
    detail: input.detail ?? null,
    floor: input.floor ?? null,
    victimStatus: input.victimStatus ?? null,
    bearingDegrees: input.bearingDegrees ?? null,
    createdBy: current?.createdBy ?? vehicle,
    createdAt: current?.createdAt ?? at,
    updatedBy: vehicle,
    updatedAt: at,
    version: current?.version ?? 0,
    lookout: (input.lookout as TacticalMark['lookout']) ?? null,
    escapeRoute: (input.escapeRoute as TacticalMark['escapeRoute']) ?? null,
    safetyZone: (input.safetyZone as TacticalMark['safetyZone']) ?? null,
    fireFront: input.fireFront ?? null,
    evacuation: (input.evacuation as TacticalMark['evacuation']) ?? null,
    meetingPoint: (input.meetingPoint as TacticalMark['meetingPoint']) ?? null,
    waterSource: (input.waterSource as TacticalMark['waterSource']) ?? null,
    triageColor: input.triageColor ?? null,
  };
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
