import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { OperationsApi } from 'src/app/core/api/operations';
import { createKiosk, deleteKiosk, findAllCompanies, findAllKiosks, findAllStations } from 'src/app/core/api/operations/functions';
import { CompanyResponseDto, KioskListItemResponseDto, KioskResponseDto, StationResponseDto } from 'src/app/core/api/operations/models';

export type Station = Readonly<StationResponseDto>;
export type Company = Readonly<CompanyResponseDto>;
/** Marcador del cuartel (contrato 09): tablet fija vinculada a un cuartel. */
export type Kiosk = Readonly<KioskListItemResponseDto>;

/** Cuarteles del cuerpo y sus marcadores (operations: /stations y /kiosks). */
@Injectable({ providedIn: 'root' })
export class StationsService {
  readonly #api = inject(OperationsApi);

  stations(): Observable<Station[]> {
    return this.#api.invoke(findAllStations);
  }

  companies(): Observable<Company[]> {
    return this.#api.invoke(findAllCompanies);
  }

  /** Activos primero, después los desvinculados. */
  kiosks(): Observable<Kiosk[]> {
    return this.#api.invoke(findAllKiosks);
  }

  /** Canjea el código que muestra la tablet en `/kiosk/pair`; la tablet se vincula sola. */
  pairKiosk(stationId: string, pairingCode: string, name: string): Observable<KioskResponseDto> {
    return this.#api.invoke(createKiosk, { body: { stationId, pairingCode, name } });
  }

  /** Su token deja de servir (KIOSK_REVOKED) y la tablet vuelve a pedir código. */
  revokeKiosk(kioskId: string): Observable<void> {
    return this.#api.invoke(deleteKiosk, { kioskId });
  }
}
