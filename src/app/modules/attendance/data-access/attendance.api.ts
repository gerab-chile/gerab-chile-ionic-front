import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { OperationsApi } from 'src/app/core/api/operations';
import {
  createIncidentAttendance,
  createIncidentAttendanceRemoval,
  createMyVehicleBoarding,
  createVehicleQr,
  findAllFirefighters,
  findIncidentAttendance,
  findVehicleQr,
} from 'src/app/core/api/operations/functions';
import {
  BoardingLocationRequestDto,
  BoardingResponseDto,
  CrewRole,
  FirefighterResponseDto,
  IncidentAttendanceResponseDto,
  VehicleQrResponseDto,
} from 'src/app/core/api/operations/models';

export type Boarding = Readonly<BoardingResponseDto>;
export type IncidentAttendance = Readonly<IncidentAttendanceResponseDto>;
export type AttendanceMember = IncidentAttendance['withoutVehicle'][number];
export type VehicleQr = Readonly<VehicleQrResponseDto>;
export type BoardingLocation = Readonly<BoardingLocationRequestDto>;

/**
 * Asistencia a la emergencia (contrato 15): el QR impreso de cada carro, el voluntario que se suma escaneándolo y la
 * asistencia que agregan o quitan la central y el oficial a cargo (siempre con motivo y en la bitácora).
 */
@Injectable({ providedIn: 'root' })
export class AttendanceApi {
  readonly #api = inject(OperationsApi);

  /** El voluntario escaneó el QR del carro (`token` es el texto completo del QR). 201, o 200 si ya estaba. */
  board(id: string, token: string, location: BoardingLocation | null): Observable<Boarding> {
    return this.#api.invoke(createMyVehicleBoarding, { body: { id, token, ...(location ? { location } : {}) } });
  }

  /** Por carro y «sin carro». Los quitados vienen con `removedAt`. */
  attendance(incidentId: string): Observable<IncidentAttendance> {
    return this.#api.invoke(findIncidentAttendance, { id: incidentId });
  }

  /** Agregar (o cambiar el rol de quien ya estaba; un quitado vuelve a entrar). */
  add(incidentId: string, input: Readonly<{ id: string; firefighterId: string; dispatchId: string | null; role: CrewRole }>): Observable<unknown> {
    return this.#api.invoke(createIncidentAttendance, { id: incidentId, body: input });
  }

  /** Quitar, con motivo (3 a 300 caracteres). No se borra: queda tachado. */
  remove(incidentId: string, attendanceId: string, id: string, reason: string): Observable<unknown> {
    return this.#api.invoke(createIncidentAttendanceRemoval, { id: incidentId, attendanceId, body: { id, reason } });
  }

  /** El QR impreso del carro (`value`, con `GERAB-V:`). */
  vehicleQr(vehicleId: string): Observable<VehicleQr> {
    return this.#api.invoke(findVehicleQr, { id: vehicleId });
  }

  /** Regenerar: los impresos anteriores dejan de servir. */
  regenerateVehicleQr(vehicleId: string): Observable<VehicleQr> {
    return this.#api.invoke(createVehicleQr, { id: vehicleId });
  }

  searchFirefighters(search: string): Observable<FirefighterResponseDto[]> {
    return this.#api.invoke(findAllFirefighters, { search, perPage: 8, active: true }).pipe(map((page) => page.data ?? []));
  }
}
