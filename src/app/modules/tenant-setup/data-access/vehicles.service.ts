import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { OperationsApi } from 'src/app/core/api/operations';
import {
  createVehicle,
  deleteVehicle,
  findAllVehicles,
  importVehicles,
  returnVehicleToService,
  setVehicleOutOfService,
  updateVehicle,
} from 'src/app/core/api/operations/functions';
import type { VehicleResponseDto, VehicleWithWarningsResponseDto } from 'src/app/core/api/operations';
import { ImportReport, VehicleDto, VehicleImportRow, VehicleInput } from './operations.models';

/** Paso 3 · carros (gerab-chile-backend: docs/contracts/02-tenant-setup.md, etapa B). */
@Injectable({ providedIn: 'root' })
export class VehiclesService {
  readonly #api = inject(OperationsApi);

  /** Ordenados por sigla, sin paginar. */
  list(): Observable<VehicleDto[]> {
    return this.#api.invoke(findAllVehicles);
  }
  /** `companyId: null` = carro del cuerpo. Aviso `STATION_WITHOUT_COMPANY` si el cuartel no aloja a su compañía (se guarda igual). */
  create(input: VehicleInput): Observable<VehicleWithWarningsResponseDto> {
    return this.#api.invoke(createVehicle, { body: input });
  }
  /** `capabilities` reemplaza la lista. */
  update(vehicleId: string, input: Partial<VehicleInput>): Observable<VehicleWithWarningsResponseDto> {
    return this.#api.invoke(updateVehicle, { id: vehicleId, body: input });
  }
  /** Repetirlo cambia el motivo. */
  outOfService(vehicleId: string, reason: string): Observable<VehicleResponseDto> {
    return this.#api.invoke(setVehicleOutOfService, { id: vehicleId, body: { reason } });
  }
  returnToService(vehicleId: string): Observable<VehicleResponseDto> {
    return this.#api.invoke(returnVehicleToService, { id: vehicleId });
  }
  /** Baja: deja de aparecer, su historia queda y la sigla queda libre. */
  remove(vehicleId: string): Observable<void> {
    return this.#api.invoke(deleteVehicle, { id: vehicleId });
  }
  /** `dryRun: true` valida sin guardar; `false` es todo o nada (422 IMPORT_HAS_ERRORS). Máximo 500 filas. */
  import(dryRun: boolean, rows: VehicleImportRow[]): Observable<ImportReport> {
    return this.#api.invoke(importVehicles, { body: { dryRun, rows } });
  }
}
