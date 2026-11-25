import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { AuthApi } from 'src/app/core/api/auth';
import { updateTenant } from 'src/app/core/api/auth/functions';
import { OperationsApi } from 'src/app/core/api/operations';
import type { CreateIncidentMaydayEventRequestDto, MaydayChangeResponseDto, MaydayRequestDto } from 'src/app/core/api/operations/models';
import {
  createAgencyNotification,
  createDispatchStatusChange,
  createIncidentDispatches,
  createIncidentEvents,
  createIncidentMayday,
  createIncidentMaydayEvent,
  createIncidentStatusChange,
  findAllIncidentEvents,
  findAllIncidents,
  findAllFirefighters,
  findAllVehicles,
  findIncident,
  findTenantSettings,
  updateIncidentCommander,
} from 'src/app/core/api/operations/functions';
import {
  AgencyNotificationResponseDto,
  BatchEventResultResponseDto,
  CommanderAssignmentResponseDto,
  CoverageResponseDto,
  CreatedDispatchResponseDto,
  DispatchDetailResponseDto,
  DispatchMode,
  DispatchStatusChangeResponseDto,
  DispatchVehicleStatus,
  FirefighterResponseDto,
  IncidentDetailResponseDto,
  IncidentEventCategory,
  IncidentEventResponseDto,
  IncidentEventsPageResponseDto,
  IncidentStatus,
  IncidentStatusChangeResponseDto,
  TenantSettingsResponseDto,
} from 'src/app/core/api/operations/models';
import { withEtag } from 'src/app/core/interceptor';
import { FleetVehicle, IncidentSummary } from './new-call.models';

/* Contrato 07-dispatch-dashboard (gerab-chile-backend/docs/contracts/07-dispatch-dashboard.md): tipos del cliente generado. */
export type { DispatchMode, DispatchVehicleStatus, IncidentEventCategory, IncidentStatus };
export type Coverage = Readonly<CoverageResponseDto>;
export type IncidentDetail = Readonly<IncidentDetailResponseDto>;
export type DispatchDetail = Readonly<DispatchDetailResponseDto>;
export type IncidentEvent = Readonly<IncidentEventResponseDto>;
export type EventsPage = Readonly<IncidentEventsPageResponseDto>;
export type AgencyNotification = Readonly<AgencyNotificationResponseDto>;
export type TenantSettings = Readonly<TenantSettingsResponseDto>;
/** Estados que la central marca por radio (el backend pone la clave 6-x). */
export type DispatchStatusChange = Extract<DispatchVehicleStatus, 'EN_ROUTE' | 'ON_SCENE' | 'LEAVING_SCENE' | 'IN_STATION' | 'OUT_OF_SERVICE'>;

/**
 * Lo que el dashboard de la central le pide al backend (permiso `dispatch-center:operate`).
 * Las consultas que se repiten cada 5 s van con ETag (`withEtag`): si nada cambió, el backend responde 304 y se
 * conserva lo anterior. Todo lo que escribe lleva un `id` generado aquí para reintentar sin duplicar.
 */
@Injectable({ providedIn: 'root' })
export class DispatchBoardApi {
  readonly #api = inject(OperationsApi);
  readonly #auth = inject(AuthApi);

  /** Abiertas, ya ordenadas por prioridad y antigüedad, con su cobertura. */
  incidents(): Observable<IncidentSummary[]> {
    return this.#api.invoke(findAllIncidents, undefined, withEtag());
  }

  incident(id: string): Observable<IncidentDetail> {
    return this.#api.invoke(findIncident, { id }, withEtag());
  }

  /** Lo más nuevo primero. Con `after` (el cursor anterior) llega solo lo nuevo; puede repetir: descartar por id. */
  events(incidentId: string, after?: string | null): Observable<EventsPage> {
    return this.#api.invoke(findAllIncidentEvents, { id: incidentId, after: after ?? undefined, limit: 100 });
  }

  vehicles(): Observable<FleetVehicle[]> {
    return this.#api.invoke(findAllVehicles, undefined, withEtag());
  }

  settings(): Observable<TenantSettings> {
    return this.#api.invoke(findTenantSettings);
  }

  /** Lo informado por radio. Siempre 200: cada resultado dice CREATED, DUPLICATE o REJECTED (con `code`). */
  recordEvent(input: { id: string; incidentId: string; text: string; important: boolean; reportedByVehicleId: string | null }): Observable<BatchEventResultResponseDto> {
    return this.#api
      .invoke(createIncidentEvents, { body: { events: [{ ...input, occurredAt: new Date().toISOString() }] } })
      .pipe(map(({ results }) => results[0]));
  }

  /** Estado de un carro por radio; `warnings` son avisos: el estado ya quedó registrado. */
  changeDispatchStatus(dispatchId: string, id: string, status: DispatchStatusChange): Observable<DispatchStatusChangeResponseDto> {
    return this.#api.invoke(createDispatchStatusChange, { id: dispatchId, body: { id, status, occurredAt: new Date().toISOString() } });
  }

  /** Despacho adicional, un id por carro; `created: false` si ya estaba. */
  dispatch(incidentId: string, dispatches: { id: string; vehicleId: string }[]): Observable<{ dispatches: CreatedDispatchResponseDto[] }> {
    return this.#api.invoke(createIncidentDispatches, { id: incidentId, body: { dispatches } });
  }

  /** CONTROLLED, WITHDRAWING, ACTIVE (rebrote) u OPERATIONALLY_CLOSED (409 VEHICLES_NOT_IN_STATION; `force` con `note`). */
  changeIncidentStatus(incidentId: string, input: { id: string; status: IncidentStatus; force?: boolean; note?: string | null }): Observable<IncidentStatusChangeResponseDto> {
    return this.#api.invoke(createIncidentStatusChange, { id: incidentId, body: { ...input, occurredAt: new Date().toISOString() } });
  }

  notifyAgency(incidentId: string, input: { id: string; code: string; detail?: string | null }): Observable<AgencyNotification> {
    return this.#api.invoke(createAgencyNotification, { id: incidentId, body: { ...input, notifiedAt: new Date().toISOString() } });
  }

  /** Contrato 36: la central declara un MAYDAY que oyó por radio (idempotente por el id del MAYDAY). */
  declareMayday(incidentId: string, mayday: MaydayRequestDto, occurredAt: string): Observable<MaydayChangeResponseDto> {
    return this.#api.invoke(createIncidentMayday, { id: incidentId, body: { ...mayday, occurredAt } });
  }

  /** Contrato 36: actualizar un MAYDAY o marcar «ubicado» (el rescate y el cierre son del mando). */
  maydayEvent(incidentId: string, maydayId: string, body: CreateIncidentMaydayEventRequestDto): Observable<MaydayChangeResponseDto> {
    return this.#api.invoke(createIncidentMaydayEvent, { id: incidentId, maydayId, body });
  }

  /**
   * El mando por radio (contrato 11): la central asigna al oficial a cargo. Siempre 200; los avisos no bloquean:
   * COMMANDER_WITHOUT_PERMISSION, NOT_IN_INCIDENT, SAME_COMMANDER.
   */
  assignCommander(incidentId: string, input: { id: string; firefighterId: string }): Observable<CommanderAssignmentResponseDto> {
    return this.#api.invoke(updateIncidentCommander, { id: incidentId, body: { ...input, occurredAt: new Date().toISOString() } });
  }

  /** Buscar a cualquier voluntario activo por nombre (`personnel:see`). */
  searchFirefighters(search: string): Observable<FirefighterResponseDto[]> {
    return this.#api.invoke(findAllFirefighters, { search, perPage: 8, active: true }).pipe(map((page) => page.data ?? []));
  }

  /** Requiere `tenant-settings:manage` (auth). */
  updateDispatchMode(dispatchMode: DispatchMode) {
    return this.#auth.invoke(updateTenant, { body: { dispatchMode } });
  }
}
