import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { OperationsApi } from 'src/app/core/api/operations';
import {
  createDriverQualification,
  createFirefighter,
  deactivateFirefighter,
  endDriverQualification,
  findAllFirefighters,
  findFirefighter,
  importFirefighters,
  reactivateFirefighter,
  updateFirefighter,
} from 'src/app/core/api/operations/functions';
import { StandardizedPagination } from 'src/app/core/standarized-response';
import { DriverQualificationDto, FirefighterDto, FirefighterImportRow, FirefighterInput, FirefightersQuery, ImportReport, WithWarnings } from './operations.models';

/**
 * Paso 4 · voluntarios y habilitaciones de maquinista (gerab-chile-backend: docs/contracts/02-tenant-setup.md, etapa C).
 * El backend filtra por el alcance del usuario y oculta los datos sensibles (`sensitiveHidden`).
 */
@Injectable({ providedIn: 'root' })
export class FirefightersService {
  readonly #api = inject(OperationsApi);

  /** Paginado. `search`: nombre sin tildes, o el RUT exacto. `active` es `true` por defecto. */
  list(query: FirefightersQuery): Observable<StandardizedPagination<FirefighterDto>> {
    return this.#api.invoke(findAllFirefighters, { ...query, search: query.search || undefined }).pipe(
      // El OpenAPI no marca `data` ni `pagination` como obligatorios, pero siempre vienen.
      map(({ data, pagination }) => ({ data: data ?? [], pagination: pagination! })),
    );
  }
  get(firefighterId: string): Observable<FirefighterDto> {
    return this.#api.invoke(findFirefighter, { id: firefighterId });
  }
  create(input: FirefighterInput): Observable<FirefighterDto> {
    return this.#api.invoke(createFirefighter, { body: input });
  }
  /** `null` borra un campo opcional. */
  update(firefighterId: string, input: Partial<FirefighterInput>): Observable<FirefighterDto> {
    return this.#api.invoke(updateFirefighter, { id: firefighterId, body: input });
  }
  /** Desactivar termina hoy sus habilitaciones; la historia queda. */
  /** Al desactivar trae `equipmentAssigned` (contrato 50) y `duesOwed` (contrato 51): solo avisos, no bloquean. */
  setActive(firefighterId: string, active: boolean): Observable<FirefighterDto & { equipmentAssigned?: number; duesOwed?: { months: number; amount: number } }> {
    return active ? this.#api.invoke(reactivateFirefighter, { id: firefighterId }) : this.#api.invoke(deactivateFirefighter, { id: firefighterId });
  }
  /** Avisos LICENSE_EXPIRED / LICENSE_MISSING: se guarda igual. `validTo` es exclusivo; `null` = sin término. */
  addQualification(firefighterId: string, vehicleId: string, validFrom: string, validTo: string | null): Observable<WithWarnings<DriverQualificationDto>> {
    return this.#api.invoke(createDriverQualification, { body: { firefighterId, vehicleId, validFrom, validTo } });
  }
  /** Termina la habilitación hoy (la historia queda). */
  endQualification(qualificationId: string): Observable<void> {
    return this.#api.invoke(endDriverQualification, { id: qualificationId });
  }
  /** `dryRun: true` valida sin guardar; `false` es todo o nada (422 IMPORT_HAS_ERRORS). El RUT es la llave de la fila. */
  import(dryRun: boolean, rows: FirefighterImportRow[]): Observable<ImportReport> {
    // Avisos: UNKNOWN_SPECIALTY (contrato 16), con la forma de los del paso 3.
    return this.#api.invoke(importFirefighters, { body: { dryRun, rows } }).pipe(map((report) => report as unknown as ImportReport));
  }
}
