import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiPathEnum } from 'src/environments';
import { ImportReport, VehicleDto, VehicleImportRow, VehicleInput, WithWarnings } from './operations.models';

const VEHICLES = `${ApiPathEnum.OPERATIONS}/vehicles`;

/** Paso 3 · carros (gerab-chile-backend: docs/contracts/02-tenant-setup.md, etapa B). */
@Injectable({ providedIn: 'root' })
export class VehiclesService {
  readonly #http = inject(HttpClient);

  /** Ordenados por sigla, sin paginar. */
  list(): Observable<VehicleDto[]> {
    return this.#http.get<VehicleDto[]>(VEHICLES);
  }
  /** `companyId: null` = carro del cuerpo. Aviso `STATION_WITHOUT_COMPANY` si el cuartel no aloja a su compañía (se guarda igual). */
  create(input: VehicleInput): Observable<WithWarnings<VehicleDto>> {
    return this.#http.post<WithWarnings<VehicleDto>>(VEHICLES, input);
  }
  /** `capabilities` reemplaza la lista. */
  update(vehicleId: string, input: Partial<VehicleInput>): Observable<WithWarnings<VehicleDto>> {
    return this.#http.patch<WithWarnings<VehicleDto>>(`${VEHICLES}/${vehicleId}`, input);
  }
  /** Repetirlo cambia el motivo. */
  outOfService(vehicleId: string, reason: string): Observable<VehicleDto> {
    return this.#http.post<VehicleDto>(`${VEHICLES}/${vehicleId}/out-of-service`, { reason });
  }
  returnToService(vehicleId: string): Observable<VehicleDto> {
    return this.#http.post<VehicleDto>(`${VEHICLES}/${vehicleId}/return-to-service`, {});
  }
  /** Baja: deja de aparecer, su historia queda y la sigla queda libre. */
  remove(vehicleId: string): Observable<void> {
    return this.#http.delete<void>(`${VEHICLES}/${vehicleId}`);
  }
  /** `dryRun: true` valida sin guardar; `false` es todo o nada (422 IMPORT_HAS_ERRORS). Máximo 500 filas. */
  import(dryRun: boolean, rows: VehicleImportRow[]): Observable<ImportReport> {
    return this.#http.post<ImportReport>(`${VEHICLES}/import`, { dryRun, rows });
  }
}
