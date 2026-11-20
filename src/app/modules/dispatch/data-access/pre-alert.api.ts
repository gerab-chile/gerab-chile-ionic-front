import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { OperationsApi } from 'src/app/core/api/operations';
import { createPreAlert, createPreAlertCancellation } from 'src/app/core/api/operations/functions';
import { CreatedPreAlertResponseDto, ManualPreAlertCancellationReason, PreAlertTrigger } from 'src/app/core/api/operations/models';
import { GeoPoint, IncidentPriority } from './new-call.models';

export type PreAlertInput = Readonly<{
  /** El mismo id que después va en `POST /incidents`: crear la emergencia con él convierte el preaviso en alarma. */
  id: string;
  location: GeoPoint;
  addressLabel: string | null;
  incidentTypeId: string | null;
  priority: IncidentPriority | null;
  trigger: PreAlertTrigger;
  /** Simulacro (contrato 28): el mismo valor que irá en `POST /incidents` (si no, 409 DRILL_MISMATCH). */
  isDrill?: boolean;
}>;

export type PreAlertSent = Readonly<CreatedPreAlertResponseDto>;

/**
 * Preaviso a la compañía del cuartel más cercano (contrato 08). Idempotente por id.
 * Errores: 422 AUTO_PRE_ALERT_DISABLED, PRIORITY_BELOW_THRESHOLD y NO_STATION_NEARBY; 409 INCIDENT_ALREADY_CREATED.
 */
@Injectable({ providedIn: 'root' })
export class PreAlertApi {
  readonly #api = inject(OperationsApi);

  send(input: PreAlertInput): Observable<PreAlertSent> {
    return this.#api.invoke(createPreAlert, { body: { ...input } });
  }

  /** Llamado sin emergencia (NO_INCIDENT) o pantalla cerrada sin dar la alarma (SCREEN_CLOSED). */
  cancel(id: string, reason: ManualPreAlertCancellationReason): Observable<unknown> {
    return this.#api.invoke(createPreAlertCancellation, { id, body: { reason } });
  }
}
