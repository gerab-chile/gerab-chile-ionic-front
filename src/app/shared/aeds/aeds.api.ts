import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { OperationsApi } from 'src/app/core/api/operations';
import { createAed, createAedStatusChange, deleteAed, findAllAeds, importAeds, updateAed } from 'src/app/core/api/operations/functions';
import { AedStatusChangeResponseDto, CreateAedRequestDto, ImportAedRowRequestDto, ImportAedsResponseDto, UpdateAedRequestDto } from 'src/app/core/api/operations/models';
import { withEtag } from 'src/app/core/interceptor';
import { Aed, AedStatus } from './aeds';

export type AedInput = Readonly<CreateAedRequestDto>;
export type AedChanges = Readonly<UpdateAedRequestDto>;
export type AedImportRow = Readonly<ImportAedRowRequestDto>;
export type AedImportResult = Readonly<ImportAedsResponseDto>;
export type AedStatusChange = Readonly<{ status: AedStatus; note?: string; incidentId?: string }>;

/**
 * Catastro de desfibriladores con sesión de usuario (contrato 31): la central, el oficial y quien edita el catastro.
 * La lista va con ETag. El cambio de estado lleva un id propio: reintentarlo no lo repite.
 */
@Injectable({ providedIn: 'root' })
export class AedsApi {
  readonly #api = inject(OperationsApi);

  /** Sin los archivados. */
  list(): Observable<Aed[]> {
    return this.#api.invoke(findAllAeds, {}, withEtag());
  }

  create(input: AedInput): Observable<Aed> {
    return this.#api.invoke(createAed, { body: input });
  }

  /** El estado no se cambia aquí: se cambia con `changeStatus`, para que quede en el historial. */
  update(id: string, changes: AedChanges): Observable<Aed> {
    return this.#api.invoke(updateAed, { id, body: changes });
  }

  archive(id: string): Observable<void> {
    return this.#api.invoke(deleteAed, { id });
  }

  /** Todo o nada: con `dryRun` revisa sin guardar; sin él, `422 IMPORT_HAS_ERRORS` si alguna fila falla. */
  import(dryRun: boolean, rows: readonly AedImportRow[]): Observable<AedImportResult> {
    return this.#api.invoke(importAeds, { body: { dryRun, rows: [...rows] } });
  }

  /** `applied: false`: un cambio más nuevo ya estaba aplicado. */
  changeStatus(id: string, change: AedStatusChange, changeId: string = crypto.randomUUID()): Observable<AedStatusChangeResponseDto> {
    return this.#api.invoke(createAedStatusChange, { id, body: { id: changeId, occurredAt: new Date().toISOString(), ...change } });
  }
}
