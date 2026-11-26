import { HttpContext } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { OperationsApi } from 'src/app/core/api/operations';
import {
  createCommandTabletSession,
  deleteCommandTabletSession,
  findAllCommandTabletIncidents,
  findAllCommandTabletOfficers,
  findCommandTabletSession,
} from 'src/app/core/api/operations/functions';
import { COMMAND_SESSION, withEtag } from 'src/app/core/interceptor';
import { CommandExitReason, CommandTabletIncident, CommandTabletOfficer, CommandTabletSessionInfo, OpenedCommandTabletSession } from './command-tablet.models';

/**
 * Lo propio de la tablet de mando (contrato 37). El `X-Kiosk-Token` y la sesión los pone `commandTabletInterceptor`;
 * todo lo de la emergencia va por las rutas del oficial (`OfficerApi`, tablero, personal, mapa).
 */
@Injectable()
export class CommandTabletApi {
  readonly #api = inject(OperationsApi);

  /** Las emergencias activas del cuerpo, la más nueva primero, con ETag. */
  incidents(): Observable<CommandTabletIncident[]> {
    return this.#api.invoke(findAllCommandTabletIncidents, {}, withEtag());
  }

  /** Sin `search`: quien está a cargo, quienes están en la emergencia y el resto (hasta 20). Con `search`, hasta 8. */
  officers(incidentId: string, search?: string): Observable<CommandTabletOfficer[]> {
    return this.#api.invoke(findAllCommandTabletOfficers, { incidentId, ...(search ? { search } : {}) });
  }

  /**
   * 401 INVALID_PIN { remainingAttempts }, 429 PIN_LOCKED, 422 PIN_NOT_SET o COMMAND_TABLET_DISABLED, 403 NOT_AN_OFFICER,
   * 409 INCIDENT_CLOSED. Se abre sin la sesión anterior: el backend sabe cuál era la de la tablet.
   */
  openSession(body: Readonly<{ id: string; firefighterId: string; pin: string; incidentId: string }>): Observable<OpenedCommandTabletSession> {
    return this.#api.invoke(createCommandTabletSession, { body: { ...body } }, withoutSession());
  }

  currentSession(): Observable<CommandTabletSessionInfo> {
    return this.#api.invoke(findCommandTabletSession);
  }

  /** «Salir» o 30 minutos sin uso. Idempotente. */
  endSession(reason: CommandExitReason, sessionToken?: string): Observable<void> {
    return this.#api.invoke(deleteCommandTabletSession, { body: { reason } }, sessionToken ? new HttpContext().set(COMMAND_SESSION, sessionToken) : undefined);
  }
}

/** Marca de «sin sesión»: el interceptor no pone la del oficial actual. */
function withoutSession(): HttpContext {
  return new HttpContext().set(COMMAND_SESSION, '');
}
