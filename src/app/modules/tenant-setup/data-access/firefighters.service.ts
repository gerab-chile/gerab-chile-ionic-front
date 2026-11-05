import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { StandardizedPagination } from 'src/app/core/standarized-response';
import { OperationsDemoStore } from './operations-demo';
import { CompanyDto, DriverQualificationDto, FirefighterDto, FirefighterImportRow, FirefighterInput, FirefightersQuery, ImportReport, VehicleDto, WithWarnings } from './operations.models';
import { SetupAccess } from './setup-access';

/**
 * Paso 4 · voluntarios y habilitaciones de maquinista (contrato 02, etapa C).
 * DEMO: usa el simulador. Al integrar: /operations/api/firefighters (paginado), /:id/deactivate, /:id/reactivate,
 * /driver-qualifications y /firefighters/import. Los datos sensibles los oculta el backend según personnel:see-sensitive.
 */
@Injectable({ providedIn: 'root' })
export class FirefightersService {
  readonly #demo = inject(OperationsDemoStore);
  readonly #access = inject(SetupAccess);

  /**
   * DEMO: compañías y carros de ejemplo, los que calzan con los voluntarios de ejemplo. Los usa el paso 4 mientras está
   * en vista previa; al integrar la etapa C se cambian por TenantStructureService y VehiclesService.
   */
  previewCompanies(): Observable<CompanyDto[]> {
    return this.#demo.companies();
  }
  previewVehicles(): Observable<VehicleDto[]> {
    return this.#demo.vehicles();
  }

  list(query: FirefightersQuery): Observable<StandardizedPagination<FirefighterDto>> {
    return this.#demo.firefighters(query, this.#access.canSeeSensitive());
  }
  create(input: FirefighterInput): Observable<FirefighterDto> {
    return this.#demo.createFirefighter(input, this.#access.canSeeSensitive());
  }
  update(firefighterId: string, input: Partial<FirefighterInput>): Observable<FirefighterDto> {
    return this.#demo.updateFirefighter(firefighterId, input, this.#access.canSeeSensitive());
  }
  setActive(firefighterId: string, active: boolean): Observable<FirefighterDto> {
    return this.#demo.setFirefighterActive(firefighterId, active, this.#access.canSeeSensitive());
  }
  addQualification(firefighterId: string, vehicleId: string, validFrom: string, validTo: string | null): Observable<WithWarnings<DriverQualificationDto>> {
    return this.#demo.addQualification(firefighterId, vehicleId, validFrom, validTo);
  }
  /** Termina la habilitación hoy (la historia queda). */
  endQualification(qualificationId: string): Observable<void> {
    return this.#demo.endQualification(qualificationId);
  }
  import(dryRun: boolean, rows: FirefighterImportRow[]): Observable<ImportReport> {
    return this.#demo.importFirefighters(dryRun, rows);
  }
}
