import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { OperationsApi } from 'src/app/core/api/operations';
import { createKiosk, deleteKiosk, findAllCompanies, findAllKiosks, findAllStations, findAllVehicles } from 'src/app/core/api/operations/functions';
import { CompanyResponseDto, KioskListItemResponseDto, KioskResponseDto, StationResponseDto, VehicleListItemResponseDto } from 'src/app/core/api/operations/models';

export type Station = Readonly<StationResponseDto>;
export type Company = Readonly<CompanyResponseDto>;
/** Marcador del cuartel (contrato 09, `STATION`), tablet de un carro (contrato 10, `VEHICLE`) o de mando (contrato 37, `COMMAND`). */
export type Kiosk = Readonly<KioskListItemResponseDto>;
export type StationVehicle = Readonly<VehicleListItemResponseDto>;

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

  /** Carros del cuerpo, para elegir a cuál queda la tablet. */
  vehicles(): Observable<StationVehicle[]> {
    return this.#api.invoke(findAllVehicles);
  }

  /** Canjea el código que muestra la tablet en `/unit/pair` (contrato 10). Revoca la tablet anterior del carro. */
  pairVehicleTablet(vehicleId: string, pairingCode: string, name: string): Observable<KioskResponseDto> {
    return this.#api.invoke(createKiosk, { body: { vehicleId, pairingCode, name } });
  }

  /** Canjea el código de una tablet de mando (contrato 37): sin cuartel ni carro, emparejada al cuerpo. */
  pairCommandTablet(pairingCode: string, name: string): Observable<KioskResponseDto> {
    return this.#api.invoke(createKiosk, { body: { kind: 'COMMAND', pairingCode, name } });
  }

  /** Su token deja de servir (KIOSK_REVOKED) y la tablet vuelve a pedir código. */
  revokeKiosk(kioskId: string): Observable<void> {
    return this.#api.invoke(deleteKiosk, { kioskId });
  }
}
