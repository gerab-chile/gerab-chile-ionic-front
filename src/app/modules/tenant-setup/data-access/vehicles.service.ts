import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { OperationsDemoStore } from './operations-demo';
import { CompanyDto, ImportReport, StationDto, VehicleDto, VehicleImportRow, VehicleInput, WithWarnings } from './operations.models';

/**
 * Paso 3 · carros (contrato 02, etapa B).
 * DEMO: usa el simulador. Al integrar: /operations/api/vehicles, /:id/out-of-service, /:id/return-to-service, /import.
 */
@Injectable({ providedIn: 'root' })
export class VehiclesService {
  readonly #demo = inject(OperationsDemoStore);

  /**
   * DEMO: compañías y cuarteles de ejemplo, los que calzan con los carros y voluntarios de ejemplo. Los usan los pasos 3
   * y 4 mientras están en vista previa; al integrar la etapa B se cambian por TenantStructureService.
   */
  previewCompanies(): Observable<CompanyDto[]> {
    return this.#demo.companies();
  }
  previewStations(): Observable<StationDto[]> {
    return this.#demo.stations();
  }

  list(): Observable<VehicleDto[]> {
    return this.#demo.vehicles();
  }
  create(input: VehicleInput): Observable<WithWarnings<VehicleDto>> {
    return this.#demo.createVehicle(input);
  }
  update(vehicleId: string, input: Partial<VehicleInput>): Observable<WithWarnings<VehicleDto>> {
    return this.#demo.updateVehicle(vehicleId, input);
  }
  outOfService(vehicleId: string, reason: string): Observable<VehicleDto> {
    return this.#demo.setOutOfService(vehicleId, reason);
  }
  returnToService(vehicleId: string): Observable<VehicleDto> {
    return this.#demo.setOutOfService(vehicleId, null);
  }
  /** Baja: deja de aparecer y su historia queda. */
  remove(vehicleId: string): Observable<void> {
    return this.#demo.deleteVehicle(vehicleId);
  }
  /** `dryRun: true` valida sin guardar; `false` es todo o nada (422 IMPORT_HAS_ERRORS). */
  import(dryRun: boolean, rows: VehicleImportRow[]): Observable<ImportReport> {
    return this.#demo.importVehicles(dryRun, rows);
  }
}
