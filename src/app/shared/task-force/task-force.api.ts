import { HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { catchError, map, Observable, of, throwError } from 'rxjs';
import { OperationsApi } from 'src/app/core/api/operations';
import {
  createExternalUnitPage,
  createIncidentCheckInCode,
  createIncidentTaskForceEvent,
  createPublicCheckIn,
  createPublicExternalUnitEvent,
  deleteExternalUnitPage,
  deleteIncidentCheckInCode,
  findIncidentTaskForce,
  findPublicCheckIn,
  findPublicExternalUnit,
} from 'src/app/core/api/operations/functions';
import { CreatePublicCheckInRequestDto, ExternalUnitPageEventRequestDto, PublicCheckInResponseDto, PublicCheckInResultResponseDto } from 'src/app/core/api/operations/models';
import { withEtag } from 'src/app/core/interceptor';
import { CheckInCode, ExternalUnitPage, TaskForce, TaskForceEventInput, TaskForceEventResult } from './task-force';

export type PublicCheckIn = Readonly<PublicCheckInResponseDto>;
export type PublicCheckInResult = Readonly<PublicCheckInResultResponseDto>;
export type PublicCheckInInput = Readonly<CreatePublicCheckInRequestDto>;
export type ExternalUnitPageEvent = Readonly<ExternalUnitPageEventRequestDto>;

/**
 * Fuerza de tarea con sesión (contrato 53): la lectura de la central, el oficial y la tablet de mando, el lote de la
 * central, el código de ingreso y la página de una unidad registrada a mano.
 */
@Injectable({ providedIn: 'root' })
export class TaskForceApi {
  readonly #api = inject(OperationsApi);

  get(incidentId: string): Observable<TaskForce> {
    return this.#api.invoke(findIncidentTaskForce, { id: incidentId }, withEtag());
  }

  /** La central manda los mismos eventos que el mando por su propio lote; reintentar con el mismo id no repite nada. */
  events(incidentId: string, events: readonly Readonly<{ id: string; occurredAt: string; event: TaskForceEventInput }>[]): Observable<readonly TaskForceEventResult[]> {
    return this.#api.invoke(createIncidentTaskForceEvent, { id: incidentId, body: { events: events.map(({ id, occurredAt, event }) => ({ id, occurredAt, type: event.type, taskForce: event.taskForce })) } });
  }

  /** Crea o cambia el código de ingreso (el anterior deja de servir). */
  createCheckIn(incidentId: string): Observable<CheckInCode> {
    return this.#api.invoke(createIncidentCheckInCode, { id: incidentId });
  }

  closeCheckIn(incidentId: string): Observable<void> {
    return this.#api.invoke(deleteIncidentCheckInCode, { id: incidentId });
  }

  createUnitPage(incidentId: string, unitId: string): Observable<string> {
    return this.#api.invoke(createExternalUnitPage, { id: incidentId, unitId }).pipe(map(({ url }) => url));
  }

  closeUnitPage(incidentId: string, unitId: string): Observable<void> {
    return this.#api.invoke(deleteExternalUnitPage, { id: incidentId, unitId });
  }
}

/** Las pantallas sin cuenta del jefe de una unidad externa: anunciarse con el código y su página (contrato 53). */
@Injectable({ providedIn: 'root' })
export class PublicTaskForceApi {
  readonly #api = inject(OperationsApi);

  checkIn(code: string): Observable<PublicCheckIn> {
    return this.#api.invoke(findPublicCheckIn, { code });
  }

  /** Con el mismo `id`, devuelve lo mismo: reintentar no duplica la unidad. */
  announce(code: string, body: PublicCheckInInput): Observable<PublicCheckInResult> {
    return this.#api.invoke(createPublicCheckIn, { code, body });
  }

  /** `null` si no cambió (304). */
  page(token: string, etag: string | null): Observable<Readonly<{ etag: string | null; page: ExternalUnitPage }> | null> {
    return this.#api.invoke$Response(findPublicExternalUnit, { token, ...(etag ? { 'If-None-Match': etag } : {}) }).pipe(
      map((response) => ({ etag: response.headers.get('ETag'), page: response.body })),
      catchError((error: unknown) => (error instanceof HttpErrorResponse && error.status === 304 ? of(null) : throwError(() => error))),
    );
  }

  events(token: string, events: readonly ExternalUnitPageEvent[]): Observable<readonly TaskForceEventResult[]> {
    return this.#api.invoke(createPublicExternalUnitEvent, { token, body: { events: [...events] } });
  }
}
