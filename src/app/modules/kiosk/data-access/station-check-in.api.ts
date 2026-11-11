import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { OperationsApi } from 'src/app/core/api/operations';
import { createMyStationCheckIn } from 'src/app/core/api/operations/functions';
import { CheckInDirection } from 'src/app/core/api/operations/models';
import { CheckInResult } from './station-presence.models';

/**
 * Celular del voluntario: «Llegué al cuartel» / «Salí del cuartel» con el código del marcador (contrato 09).
 * Errores: 422 KIOSK_CODE_EXPIRED, 429 TOO_MANY_ATTEMPTS, 404 FIREFIGHTER_NOT_LINKED, 409 ATTENDANCE_NOT_FOUND (salida sin
 * estar dentro).
 */
@Injectable({ providedIn: 'root' })
export class StationCheckInApi {
  readonly #api = inject(OperationsApi);

  /**
   * El código leído del QR o escrito (con o sin guion). Idempotente por id. Sin `direction` alterna entrada y salida;
   * con `IN` y ya dentro, responde la entrada vigente con `alreadyIn` (contrato 15).
   */
  checkIn(id: string, kioskCode: string, direction: CheckInDirection | null = null): Observable<CheckInResult> {
    return this.#api.invoke(createMyStationCheckIn, { body: { id, kioskCode, ...(direction ? { direction } : {}) } });
  }
}
