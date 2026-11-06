import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { StandardizedPagination } from 'src/app/core/standarized-response';
import { ApiPathEnum } from 'src/environments';
import { DriverQualificationDto, FirefighterDto, FirefighterImportRow, FirefighterInput, FirefightersQuery, ImportReport, WithWarnings } from './operations.models';

const FIREFIGHTERS = `${ApiPathEnum.OPERATIONS}/firefighters`;
const QUALIFICATIONS = `${ApiPathEnum.OPERATIONS}/driver-qualifications`;

/**
 * Paso 4 · voluntarios y habilitaciones de maquinista (gerab-chile-backend: docs/contracts/02-tenant-setup.md, etapa C).
 * El backend filtra por el alcance del usuario y oculta los datos sensibles (`sensitiveHidden`).
 */
@Injectable({ providedIn: 'root' })
export class FirefightersService {
  readonly #http = inject(HttpClient);

  /** Paginado. `search`: nombre sin tildes, o el RUT exacto. `active` es `true` por defecto. */
  list(query: FirefightersQuery): Observable<StandardizedPagination<FirefighterDto>> {
    let params = new HttpParams();
    for (const [key, value] of Object.entries(query)) if (value !== undefined && value !== '') params = params.set(key, String(value));
    return this.#http.get<StandardizedPagination<FirefighterDto>>(FIREFIGHTERS, { params });
  }
  get(firefighterId: string): Observable<FirefighterDto> {
    return this.#http.get<FirefighterDto>(`${FIREFIGHTERS}/${firefighterId}`);
  }
  create(input: FirefighterInput): Observable<FirefighterDto> {
    return this.#http.post<FirefighterDto>(FIREFIGHTERS, input);
  }
  /** `null` borra un campo opcional. */
  update(firefighterId: string, input: Partial<FirefighterInput>): Observable<FirefighterDto> {
    return this.#http.patch<FirefighterDto>(`${FIREFIGHTERS}/${firefighterId}`, input);
  }
  /** Desactivar termina hoy sus habilitaciones; la historia queda. */
  setActive(firefighterId: string, active: boolean): Observable<FirefighterDto> {
    return this.#http.post<FirefighterDto>(`${FIREFIGHTERS}/${firefighterId}/${active ? 'reactivate' : 'deactivate'}`, {});
  }
  /** Avisos LICENSE_EXPIRED / LICENSE_MISSING: se guarda igual. `validTo` es exclusivo; `null` = sin término. */
  addQualification(firefighterId: string, vehicleId: string, validFrom: string, validTo: string | null): Observable<WithWarnings<DriverQualificationDto>> {
    return this.#http.post<WithWarnings<DriverQualificationDto>>(QUALIFICATIONS, { firefighterId, vehicleId, validFrom, validTo });
  }
  /** Termina la habilitación hoy (la historia queda). */
  endQualification(qualificationId: string): Observable<void> {
    return this.#http.delete<void>(`${QUALIFICATIONS}/${qualificationId}`);
  }
  /** `dryRun: true` valida sin guardar; `false` es todo o nada (422 IMPORT_HAS_ERRORS). El RUT es la llave de la fila. */
  import(dryRun: boolean, rows: FirefighterImportRow[]): Observable<ImportReport> {
    return this.#http.post<ImportReport>(`${FIREFIGHTERS}/import`, { dryRun, rows });
  }
}
