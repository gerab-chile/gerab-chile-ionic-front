import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { OperationsApi } from 'src/app/core/api/operations';
import { createMyStationCheckIn } from 'src/app/core/api/operations/functions';
import { CheckInResult } from './station-presence.models';

/**
 * Celular del voluntario: «Llegué al cuartel» / «Salí del cuartel» con el código del marcador (contrato 09).
 * Errores: 422 KIOSK_CODE_EXPIRED, 429 TOO_MANY_ATTEMPTS, 404 FIREFIGHTER_NOT_LINKED.
 */
@Injectable({ providedIn: 'root' })
export class StationCheckInApi {
  readonly #api = inject(OperationsApi);

  /** El código leído del QR o escrito (con o sin guion). Idempotente por id. */
  checkIn(id: string, kioskCode: string): Observable<CheckInResult> {
    return this.#api.invoke(createMyStationCheckIn, { body: { id, kioskCode } });
  }
}
