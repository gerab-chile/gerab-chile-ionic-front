import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { OperationsApi } from 'src/app/core/api/operations';
import { createHydrant, createHydrantStatusChange, deleteHydrant, findAllHydrants, importHydrants, updateHydrant } from 'src/app/core/api/operations/functions';
import {
  CreateHydrantRequestDto,
  HydrantStatusChangeResponseDto,
  ImportHydrantRowRequestDto,
  ImportHydrantsResponseDto,
  UpdateHydrantRequestDto,
} from 'src/app/core/api/operations/models';
import { withEtag } from 'src/app/core/interceptor';
import { Hydrant, HydrantStatus } from './hydrants';

export type HydrantInput = Readonly<CreateHydrantRequestDto>;
export type HydrantChanges = Readonly<UpdateHydrantRequestDto>;
export type HydrantImportRow = Readonly<ImportHydrantRowRequestDto>;
export type HydrantImportResult = Readonly<ImportHydrantsResponseDto>;
export type HydrantStatusChange = Readonly<{ status: HydrantStatus; note?: string; incidentId?: string }>;

/**
 * Catastro de grifos con sesión de usuario (contrato 20): la central, el oficial y quien edita el catastro. La lista va
 * con ETag (casi siempre 304). El cambio de estado lleva un id propio: reintentarlo no lo repite.
 */
@Injectable({ providedIn: 'root' })
export class HydrantsApi {
  readonly #api = inject(OperationsApi);

  /** Sin los archivados, ordenados por código. */
  list(): Observable<Hydrant[]> {
    return this.#api.invoke(findAllHydrants, {}, withEtag());
  }

  create(input: HydrantInput): Observable<Hydrant> {
    return this.#api.invoke(createHydrant, { body: input });
  }

  /** El estado no se cambia aquí: se cambia con `changeStatus`, para que quede en el historial. */
  update(id: string, changes: HydrantChanges): Observable<Hydrant> {
    return this.#api.invoke(updateHydrant, { id, body: changes });
  }

  /** Lo archiva: el historial queda y el código vuelve a estar libre. */
  archive(id: string): Observable<void> {
    return this.#api.invoke(deleteHydrant, { id });
  }

  /** Todo o nada: con `dryRun` revisa sin guardar; sin él, `422 IMPORT_HAS_ERRORS` si alguna fila falla. */
  import(dryRun: boolean, rows: readonly HydrantImportRow[]): Observable<HydrantImportResult> {
    return this.#api.invoke(importHydrants, { body: { dryRun, rows: [...rows] } });
  }

  /** `applied: false`: un cambio más nuevo ya estaba aplicado; este queda solo en el historial. */
  changeStatus(id: string, change: HydrantStatusChange, changeId: string = crypto.randomUUID()): Observable<HydrantStatusChangeResponseDto> {
    return this.#api.invoke(createHydrantStatusChange, { id, body: { id: changeId, occurredAt: new Date().toISOString(), ...change } });
  }
}
