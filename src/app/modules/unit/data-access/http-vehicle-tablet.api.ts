import type { MutualAidView } from 'src/app/shared/mutual-aid/mutual-aid';
import type { TaskForce } from 'src/app/shared/task-force/task-force';
import { inject, Injectable } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { catchError, map, Observable, of, throwError } from 'rxjs';
import { OperationsApi } from 'src/app/core/api/operations';
import {
  findVehicleTabletWildfire,
  findVehicleTabletTaskForce,
  findVehicleTabletMutualAidView,
  findVehicleTabletLogistics,
  createKioskPairingRequest,
  createVehicleLogClose,
  createVehicleTabletDeviceCheck,
  createVehicleTabletEquipmentMovement,
  createVehicleTabletEvents,
  createVehicleTabletPositions,
  deleteVehicleTabletDriver,
  findAllVehicleTabletAeds,
  findVehicleTabletTacticalMap,
  findVehicleTabletCommandBoard,
  findVehicleTabletPersonnel,
  findAllVehicleTabletHydrants,
  findAllVehicleTabletIncidents,
  findKioskPairingStatus,
  findVehicleLogCloseDraft,
  findVehicleTabletDispatchLog,
  findVehicleTabletFileUrl,
  createVehicleTabletDamagePhoto,
  createVehicleTabletDamagePhotoConfirmation,
  findVehicleTabletState,
  updateVehicleTabletDriver,
} from 'src/app/core/api/operations/functions';
import { VehicleTabletEventRequestDto } from 'src/app/core/api/operations/models';
import { withEtag, withKioskToken } from 'src/app/core/interceptor';
import { Aed } from 'src/app/shared/aeds';
import { TacticalMap } from 'src/app/shared/tactical-map/tactical-map';
import { Wildfire } from 'src/app/shared/wildfire/wildfire';
import { CommandBoard } from 'src/app/shared/command-board/command-board';
import { Personnel } from 'src/app/shared/personnel/personnel';
import { Hydrant } from 'src/app/shared/hydrants';
import { FACT_LABELS } from './vehicle-tablet.labels';
import { UnitDeviceStore } from './unit-device.store';
import { VehicleTabletApi, VehicleTabletLogistics } from './vehicle-tablet.api';
import {
  DeviceCheckItem,
  EquipmentMovement,
  EquipmentMovementInput,
  IncidentFact,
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
 * La tablet contra el backend (contrato 10, IMPLEMENTADO): rutas `/vehicle-tablet/*` con el token del equipo
 * (`X-Kiosk-Token`), sin sesión de usuario. `state` e `incidents` van con ETag. Un 401 KIOSK_REVOKED o
 * KIOSK_TOKEN_INVALID lo atiende `UnitStore`, que borra el vínculo y vuelve a `/unit/pair`.
 */
@Injectable()
export class HttpVehicleTabletApi extends VehicleTabletApi {
  readonly #api = inject(OperationsApi);
  readonly #device = inject(UnitDeviceStore);

  requestPairing(deviceName: string): Observable<UnitPairingRequest> {
    return this.#api.invoke(createKioskPairingRequest, { body: { deviceName } });
  }

  pairingStatus(pairingId: string): Observable<UnitPairingStatus> {
    return this.#api.invoke(findKioskPairingStatus, { pairingId });
  }

  saveDeviceCheck(id: string, checkedAt: string, items: readonly DeviceCheckItem[]): Observable<void> {
    return this.#withToken((context) => this.#api.invoke(createVehicleTabletDeviceCheck, { body: { id, checkedAt, items: [...items] } }, context));
  }

  state(): Observable<VehicleTabletState> {
    return this.#withToken(
      (context) => this.#api.invoke(findVehicleTabletState, {}, context),
      true,
    ).pipe(map((state) => ({ ...state, dispatch: state.dispatch && { ...state.dispatch, incident: { ...state.dispatch.incident, facts: knownFacts(state.dispatch.incident.facts) } } })));
  }

  setDriver(firefighterId: string, pin: string): Observable<VehicleDriver> {
    return this.#withToken((context) => this.#api.invoke(updateVehicleTabletDriver, { body: { firefighterId, pin } }, context));
  }

  releaseDriver(): Observable<void> {
    return this.#withToken((context) => this.#api.invoke(deleteVehicleTabletDriver, {}, context));
  }

  incidents(): Observable<readonly SelfDispatchIncident[]> {
    return this.#withToken(
      (context) => this.#api.invoke(findAllVehicleTabletIncidents, {}, context),
      true,
    ).pipe(map((incidents) => incidents.map((incident) => ({ ...incident, facts: knownFacts(incident.facts) }))));
  }

  sendEvents(events: readonly VehicleTabletEvent[]): Observable<readonly VehicleTabletEventResult[]> {
    // El DTO generado junta todos los tipos en uno con campos opcionales; la unión del front es más estricta.
    const body = { events: events.map((event) => ({ ...event, ...('crew' in event ? { crew: [...event.crew] } : {}) }) as VehicleTabletEventRequestDto) };
    return this.#withToken((context) => this.#api.invoke(createVehicleTabletEvents, { body }, context)).pipe(map((response) => response.results));
  }

  sendPositions(positions: readonly VehiclePosition[]): Observable<{ accepted: number; duplicates: number }> {
    return this.#withToken((context) => this.#api.invoke(createVehicleTabletPositions, { body: { positions: [...positions] } }, context));
  }

  log(dispatchId: string): Observable<readonly VehicleLogEntry[]> {
    return this.#withToken((context) => this.#api.invoke(findVehicleTabletDispatchLog, { dispatchId }, context));
  }

  closeDraft(dispatchId: string): Observable<VehicleLogCloseDraft> {
    return this.#withToken((context) => this.#api.invoke(findVehicleLogCloseDraft, { dispatchId }, context));
  }

  close(dispatchId: string, input: VehicleLogCloseInput): Observable<VehicleLog> {
    const body = { ...input, ...(input.equipment ? { equipment: [...input.equipment] } : {}) };
    return this.#withToken((context) => this.#api.invoke(createVehicleLogClose, { dispatchId, body }, context));
  }

  equipmentMovement(input: EquipmentMovementInput): Observable<EquipmentMovement> {
    return this.#withToken((context) => this.#api.invoke(createVehicleTabletEquipmentMovement, { body: input }, context));
  }

  damagePhoto(damageId: string, file: Readonly<{ contentType: string; sizeBytes: number; name?: string }>): Observable<Readonly<{ fileId: string; uploadUrl: string; uploadHeaders: Readonly<Record<string, string>> }>> {
    return this.#withToken((context) => this.#api.invoke(createVehicleTabletDamagePhoto, { damageId, body: { ...file } }, context));
  }

  confirmDamagePhoto(damageId: string, fileId: string): Observable<unknown> {
    return this.#withToken((context) => this.#api.invoke(createVehicleTabletDamagePhotoConfirmation, { damageId, fileId }, context));
  }

  fileUrl(fileId: string): Observable<Readonly<{ url: string; expiresAt: string | null }>> {
    return this.#withToken((context) => this.#api.invoke(findVehicleTabletFileUrl, { fileId }, context));
  }

  hydrants(etag: string | null): Observable<Readonly<{ etag: string | null; hydrants: readonly Hydrant[] }> | null> {
    return this.#withToken((context) => this.#api.invoke$Response(findAllVehicleTabletHydrants, etag ? { 'If-None-Match': etag } : {}, context)).pipe(
      map((response) => ({ etag: response.headers.get('ETag'), hydrants: response.body })),
      catchError((error: unknown) => (error instanceof HttpErrorResponse && error.status === 304 ? of(null) : throwError(() => error))),
    );
  }

  aeds(etag: string | null): Observable<Readonly<{ etag: string | null; aeds: readonly Aed[] }> | null> {
    return this.#withToken((context) => this.#api.invoke$Response(findAllVehicleTabletAeds, etag ? { 'If-None-Match': etag } : {}, context)).pipe(
      map((response) => ({ etag: response.headers.get('ETag'), aeds: response.body })),
      catchError((error: unknown) => (error instanceof HttpErrorResponse && error.status === 304 ? of(null) : throwError(() => error))),
    );
  }

  commandBoard(incidentId: string, etag: string | null): Observable<Readonly<{ etag: string | null; board: CommandBoard }> | null> {
    return this.#withToken((context) => this.#api.invoke$Response(findVehicleTabletCommandBoard, { incidentId, ...(etag ? { 'If-None-Match': etag } : {}) }, context)).pipe(
      map((response) => ({ etag: response.headers.get('ETag'), board: response.body })),
      catchError((error: unknown) => (error instanceof HttpErrorResponse && error.status === 304 ? of(null) : throwError(() => error))),
    );
  }

  personnel(incidentId: string, etag: string | null): Observable<Readonly<{ etag: string | null; personnel: Personnel }> | null> {
    return this.#withToken((context) => this.#api.invoke$Response(findVehicleTabletPersonnel, { incidentId, ...(etag ? { 'If-None-Match': etag } : {}) }, context)).pipe(
      map((response) => ({ etag: response.headers.get('ETag'), personnel: response.body })),
      catchError((error: unknown) => (error instanceof HttpErrorResponse && error.status === 304 ? of(null) : throwError(() => error))),
    );
  }

  taskForce(incidentId: string, etag: string | null): Observable<Readonly<{ etag: string | null; taskForce: TaskForce }> | null> {
    return this.#withToken((context) => this.#api.invoke$Response(findVehicleTabletTaskForce, { incidentId, ...(etag ? { 'If-None-Match': etag } : {}) }, context)).pipe(
      map((response) => ({ etag: response.headers.get('ETag'), taskForce: response.body })),
      catchError((error: unknown) => (error instanceof HttpErrorResponse && error.status === 304 ? of(null) : throwError(() => error))),
    );
  }

  mutualAidView(etag: string | null): Observable<Readonly<{ etag: string | null; view: MutualAidView }> | null> {
    return this.#withToken((context) => this.#api.invoke$Response(findVehicleTabletMutualAidView, { ...(etag ? { 'If-None-Match': etag } : {}) }, context)).pipe(
      map((response) => ({ etag: response.headers.get('ETag'), view: response.body })),
      catchError((error: unknown) => (error instanceof HttpErrorResponse && error.status === 304 ? of(null) : throwError(() => error))),
    );
  }

  logistics(incidentId: string, etag: string | null): Observable<Readonly<{ etag: string | null; logistics: VehicleTabletLogistics }> | null> {
    return this.#withToken((context) => this.#api.invoke$Response(findVehicleTabletLogistics, { incidentId, ...(etag ? { 'If-None-Match': etag } : {}) }, context)).pipe(
      map((response) => ({ etag: response.headers.get('ETag'), logistics: response.body })),
      catchError((error: unknown) => (error instanceof HttpErrorResponse && error.status === 304 ? of(null) : throwError(() => error))),
    );
  }

  tacticalMap(incidentId: string, etag: string | null): Observable<Readonly<{ etag: string | null; map: TacticalMap }> | null> {
    return this.#withToken((context) => this.#api.invoke$Response(findVehicleTabletTacticalMap, { incidentId, ...(etag ? { 'If-None-Match': etag } : {}) }, context)).pipe(
      map((response) => ({ etag: response.headers.get('ETag'), map: response.body })),
      catchError((error: unknown) => (error instanceof HttpErrorResponse && error.status === 304 ? of(null) : throwError(() => error))),
    );
  }

  wildfire(incidentId: string, etag: string | null): Observable<Readonly<{ etag: string | null; wildfire: Wildfire }> | null> {
    return this.#withToken((context) => this.#api.invoke$Response(findVehicleTabletWildfire, { incidentId, ...(etag ? { 'If-None-Match': etag } : {}) }, context)).pipe(
      map((response) => ({ etag: response.headers.get('ETag'), wildfire: response.body })),
      catchError((error: unknown) => (error instanceof HttpErrorResponse && error.status === 304 ? of(null) : throwError(() => error))),
    );
  }

  #withToken<T>(request: (context: ReturnType<typeof withKioskToken>) => Observable<T>, etag = false): Observable<T> {
    const token = this.#device.$pairing()?.kioskToken;
    return token ? request(withKioskToken(token, etag ? withEtag() : undefined)) : throwError(() => new Error('KIOSK_NOT_PAIRED'));
  }
}

/** Los hechos llegan como texto: se quedan los que la tablet sabe mostrar. */
function knownFacts(facts: readonly string[]): IncidentFact[] {
  return facts.filter((fact): fact is IncidentFact => fact in FACT_LABELS);
}
