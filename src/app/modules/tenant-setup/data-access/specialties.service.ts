import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { OperationsApi } from 'src/app/core/api/operations';
import { archiveSpecialty, createSpecialty, findAllSpecialties, restoreSpecialty, updateSpecialty } from 'src/app/core/api/operations/functions';
import { SpecialtyDto } from './operations.models';

/** Contrato 16 · catálogo de especialidades del cuerpo (agua, escala, rescate, HazMat…), con la plantilla al crear el cuerpo. */
@Injectable({ providedIn: 'root' })
export class SpecialtiesService {
  readonly #api = inject(OperationsApi);

  /** En el orden del cuerpo. Sin `includeArchived`, solo las que se ofrecen para asignar. */
  list(includeArchived = false): Observable<SpecialtyDto[]> {
    return this.#api.invoke(findAllSpecialties, includeArchived ? { includeArchived } : {});
  }
  /** Idempotente por `id`. `409 SPECIALTY_NAME_TAKEN` si el nombre ya existe (con `details.archived`, se ofrece restaurarla). */
  create(input: { id: string; name: string; prefix: string | null }): Observable<SpecialtyDto> {
    return this.#api.invoke(createSpecialty, { body: input });
  }
  update(specialtyId: string, input: { name?: string; prefix?: string | null }): Observable<SpecialtyDto> {
    return this.#api.invoke(updateSpecialty, { id: specialtyId, body: input });
  }
  /** Deja de ofrecerse; donde ya estaba asignada sigue, marcada `archived`. */
  archive(specialtyId: string): Observable<void> {
    return this.#api.invoke(archiveSpecialty, { id: specialtyId });
  }
  restore(specialtyId: string): Observable<SpecialtyDto> {
    return this.#api.invoke(restoreSpecialty, { id: specialtyId });
  }
}
