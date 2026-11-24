import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { OperationsApi } from 'src/app/core/api/operations';
import { createIncidentCommandRequestStatusChange, findIncidentCommandBoard } from 'src/app/core/api/operations/functions';
import { withEtag } from 'src/app/core/interceptor';
import { CommandBoard, CommandRequest, CommandRequestStatus } from './command-board';

export type RequestStatusChange = Readonly<{ status: Exclude<CommandRequestStatus, 'PENDING'>; note?: string; notifiedAt?: string }>;

/**
 * El tablero de mando con sesión (contrato 34): lo leen la central, el oficial y quien cierra, con ETag. La central
 * atiende los pedidos del mando; el cambio lleva su id: reintentarlo no lo repite.
 */
@Injectable({ providedIn: 'root' })
export class CommandBoardApi {
  readonly #api = inject(OperationsApi);

  get(incidentId: string): Observable<CommandBoard> {
    return this.#api.invoke(findIncidentCommandBoard, { id: incidentId }, withEtag());
  }

  /** `DECLINED` pide nota; `DONE` en una institución registra el aviso 1-x. `409 COMMAND_REQUEST_CLOSED` si ya se cerró. */
  changeRequest(incidentId: string, requestId: string, change: RequestStatusChange, changeId: string = crypto.randomUUID()): Observable<CommandRequest> {
    return this.#api.invoke(createIncidentCommandRequestStatusChange, { id: incidentId, requestId, body: { id: changeId, ...change } });
  }
}
