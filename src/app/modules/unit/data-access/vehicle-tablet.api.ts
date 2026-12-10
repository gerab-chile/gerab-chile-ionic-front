import type { MutualAidView } from 'src/app/shared/mutual-aid/mutual-aid';
import type { TaskForce } from 'src/app/shared/task-force/task-force';
import type { VehicleTabletLogisticsResponseDto } from 'src/app/core/api/operations/models';
export type VehicleTabletLogistics = Readonly<VehicleTabletLogisticsResponseDto>;
import { Observable } from 'rxjs';
import { Aed } from 'src/app/shared/aeds';
import { TacticalMap } from 'src/app/shared/tactical-map/tactical-map';
import { Wildfire } from 'src/app/shared/wildfire/wildfire';
import { CommandBoard } from 'src/app/shared/command-board/command-board';
import { Personnel } from 'src/app/shared/personnel/personnel';
import { Hydrant } from 'src/app/shared/hydrants';
import {
  DeviceCheckItem,
  EquipmentMovement,
  EquipmentMovementInput,
  SelfDispatchIncident,
  UnitPairingRequest,
  UnitPairingStatus,
  VehicleDriver,
  VehicleLog,
  VehicleLogCloseDraft,
  VehicleLogCloseInput,
  VehicleLogEntry,
  VehiclePosition,
  VehicleTabletEvent,
  VehicleTabletEventResult,
  VehicleTabletState,
} from './vehicle-tablet.models';

/**
 * Lo que la tablet le pide al backend (contrato 10). La implementa `HttpVehicleTabletApi`; las pantallas y la cola
 * dependen de esta clase, así que en pruebas se reemplaza sin tocarlas.
 */
export abstract class VehicleTabletApi {
  /** `POST /kiosk-pairings` (contrato 09). */
  abstract requestPairing(deviceName: string): Observable<UnitPairingRequest>;
  /** `GET /kiosk-pairings/{id}`: con `kind: VEHICLE` trae el carro. */
  abstract pairingStatus(pairingId: string): Observable<UnitPairingStatus>;
  /** `POST /vehicle-tablet/device-checks` → 204. */
  abstract saveDeviceCheck(id: string, checkedAt: string, items: readonly DeviceCheckItem[]): Observable<void>;
  /** `GET /vehicle-tablet/state` (ETag, cada 3 s). */
  abstract state(): Observable<VehicleTabletState>;
  /** `PUT /vehicle-tablet/driver`. */
  abstract setDriver(firefighterId: string, pin: string): Observable<VehicleDriver>;
  /** `DELETE /vehicle-tablet/driver`. */
  abstract releaseDriver(): Observable<void>;
  /** `GET /vehicle-tablet/incidents` (solo con salida libre). */
  abstract incidents(): Observable<readonly SelfDispatchIncident[]>;
  /** `POST /vehicle-tablet/events/batch` (1 a 100, en orden de `occurredAt`). */
  abstract sendEvents(events: readonly VehicleTabletEvent[]): Observable<readonly VehicleTabletEventResult[]>;
  /** `POST /vehicle-tablet/positions/batch` (1 a 500). */
  abstract sendPositions(positions: readonly VehiclePosition[]): Observable<{ accepted: number; duplicates: number }>;
  /** `GET /vehicle-tablet/dispatches/{id}/log`. */
  abstract log(dispatchId: string): Observable<readonly VehicleLogEntry[]>;
  /** `GET /vehicle-tablet/dispatches/{id}/close-draft`. */
  abstract closeDraft(dispatchId: string): Observable<VehicleLogCloseDraft>;
  /** `POST /vehicle-tablet/dispatches/{id}/close` (201, o 200 si se repite el id). */
  abstract close(dispatchId: string, input: VehicleLogCloseInput): Observable<VehicleLog>;
  /** `POST /vehicle-tablet/equipment-movements` (201, o 200 si se repite el id); `EQUIPMENT_QUANTITY_CLAMPED` si se pasa del tope. */
  abstract equipmentMovement(input: EquipmentMovementInput): Observable<EquipmentMovement>;
  /**
   * `GET /vehicle-tablet/hydrants` con `If-None-Match` (contrato 20): `null` si no cambió nada (304). El ETag se guarda
   * en el equipo junto a la lista, por eso no usa el caché en memoria de `withEtag()`.
   */
  /** `GET /vehicle-tablet/files/{fileId}/url` (contrato 30): solo planos de la tarjeta de su emergencia; 404 si no. */
  abstract fileUrl(fileId: string): Observable<Readonly<{ url: string; expiresAt: string | null }>>;
  /** Contrato 56: la foto de un daño, cuando vuelve la señal (el daño ya llegó por la cola). */
  abstract damagePhoto(damageId: string, file: Readonly<{ contentType: string; sizeBytes: number; name?: string }>): Observable<Readonly<{ fileId: string; uploadUrl: string; uploadHeaders: Readonly<Record<string, string>> }>>;
  abstract confirmDamagePhoto(damageId: string, fileId: string): Observable<unknown>;
  abstract hydrants(etag: string | null): Observable<Readonly<{ etag: string | null; hydrants: readonly Hydrant[] }> | null>;

  /** `GET /vehicle-tablet/aeds` con `If-None-Match` (contrato 31): `null` si no cambió nada (304). */
  abstract aeds(etag: string | null): Observable<Readonly<{ etag: string | null; aeds: readonly Aed[] }> | null>;
  /** `GET /vehicle-tablet/incidents/{id}/tactical-map` con `If-None-Match` (contrato 32): `null` si no cambió (304). */
  /** `GET /vehicle-tablet/incidents/{id}/command-board` (contrato 34), solo el puesto de mando: `null` si no cambió (304). */
  abstract commandBoard(incidentId: string, etag: string | null): Observable<Readonly<{ etag: string | null; board: CommandBoard }> | null>;
  /** `GET /vehicle-tablet/incidents/{id}/personnel` (contrato 35): todo en el puesto de mando, su gente en otro carro. `null` si no cambió (304). */
  abstract personnel(incidentId: string, etag: string | null): Observable<Readonly<{ etag: string | null; personnel: Personnel }> | null>;
  /** Contrato 53: la fuerza de tarea; el puesto de mando ve todo, otro carro solo su sector y su tripulación. */
  abstract taskForce(incidentId: string, etag: string | null): Observable<Readonly<{ etag: string | null; taskForce: TaskForce }> | null>;
  /** Contrato 54: lo de su carro (vuelta de cisterna, pedidos, entregas) y, si es puesto de mando, el panel entero. */
  abstract logistics(incidentId: string, etag: string | null): Observable<Readonly<{ etag: string | null; logistics: VehicleTabletLogistics }> | null>;
  abstract tacticalMap(incidentId: string, etag: string | null): Observable<Readonly<{ etag: string | null; map: TacticalMap }> | null>;
  /** `GET /vehicle-tablet/incidents/{id}/wildfire` con `If-None-Match` (contrato 52): `null` si no cambió (304). */
  abstract wildfire(incidentId: string, etag: string | null): Observable<Readonly<{ etag: string | null; wildfire: Wildfire }> | null>;
  /** Contrato 61: lo que ve este carro de la emergencia del otro cuerpo al que apoya (con ETag; `null` si no cambió). */
  abstract mutualAidView(etag: string | null): Observable<Readonly<{ etag: string | null; view: MutualAidView }> | null>;
}
