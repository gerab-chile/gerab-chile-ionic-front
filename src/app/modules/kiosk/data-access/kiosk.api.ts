import { inject, Injectable } from '@angular/core';
import { Observable, throwError } from 'rxjs';
import { OperationsApi } from 'src/app/core/api/operations';
import { createKioskCheckIn, createKioskPairingRequest, findKioskBoard, findKioskCode, findKioskPairingStatus } from 'src/app/core/api/operations/functions';
import { withEtag, withKioskToken } from 'src/app/core/interceptor';
import { KioskDeviceStore } from './kiosk-device.store';
import { CheckInResult, KioskBoard, KioskCode, KioskPairingRequest, KioskPairingStatus } from './station-presence.models';

/**
 * Marcador del cuartel (contrato 09): habla con el backend con el token del equipo (`X-Kiosk-Token`), sin sesión.
 * 401 KIOSK_REVOKED o KIOSK_TOKEN_INVALID: la tablet borra el token y vuelve a vincularse.
 */
@Injectable({ providedIn: 'root' })
export class KioskApi {
  readonly #api = inject(OperationsApi);
  readonly #device = inject(KioskDeviceStore);

  /** `POST /kiosk-pairings`: la tablet sin vincular pide un código para mostrar (vence en 10 min). */
  requestPairing(deviceName: string): Observable<KioskPairingRequest> {
    return this.#api.invoke(createKioskPairingRequest, { body: { deviceName } });
  }

  /** `GET /kiosk-pairings/{id}`: PENDING, EXPIRED (id desconocido también) o PAIRED con el token, una sola vez. */
  pairingStatus(pairingId: string): Observable<KioskPairingStatus> {
    return this.#api.invoke(findKioskPairingStatus, { pairingId });
  }

  /** `GET /kiosk/board` con ETag: 304 entrega el anterior. */
  board(): Observable<KioskBoard> {
    return this.#withToken((token) => this.#api.invoke(findKioskBoard, {}, withKioskToken(token, withEtag())));
  }

  /** `GET /kiosk/code`: se pide de nuevo al llegar a `expiresAt` (cada 30 s). */
  code(): Observable<KioskCode> {
    return this.#withToken((token) => this.#api.invoke(findKioskCode, {}, withKioskToken(token)));
  }

  /** `POST /kiosk/check-ins`: la persona elegida y su PIN. El backend decide entrada o salida; idempotente por id. */
  checkIn(id: string, firefighterId: string, pin: string): Observable<CheckInResult> {
    return this.#withToken((token) => this.#api.invoke(createKioskCheckIn, { body: { id, firefighterId, pin } }, withKioskToken(token)));
  }

  #withToken<T>(request: (token: string) => Observable<T>): Observable<T> {
    const token = this.#device.$pairing()?.kioskToken;
    return token ? request(token) : throwError(() => new Error('KIOSK_NOT_PAIRED'));
  }
}
