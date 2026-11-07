import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { AuthApi } from 'src/app/core/api/auth';
import { createModule, createPermission, deleteModule, deletePermission, findAllModules, updateModule, updatePermission } from 'src/app/core/api/auth/functions';
import { StandardizedPagination } from 'src/app/core/standarized-response';
import { ModuleDto, ModuleInput } from './admin.models';

/** Catálogo de la plataforma: módulos y permisos (solo SUPERADMIN según los seeds). */
@Injectable({ providedIn: 'root' })
export class CatalogService {
  readonly #api = inject(AuthApi);

  modules(query: { page: number; perPage: number; name?: string }): Observable<StandardizedPagination<ModuleDto>> {
    return this.#api
      .invoke(findAllModules, { ...query, name: query.name || undefined })
      .pipe(map(({ data, pagination }) => ({ data: data ?? [], pagination: pagination! })));
  }

  createModule(input: ModuleInput): Observable<void> {
    return this.#api.invoke(createModule, { body: input });
  }

  renameModule(id: number, name: string): Observable<void> {
    return this.#api.invoke(updateModule, { id, body: { name } });
  }

  deleteModule(id: number): Observable<void> {
    return this.#api.invoke(deleteModule, { id });
  }

  /** El código final queda «<módulo>:<código>» (lo arma el backend). */
  createPermission(input: { moduleId: number; code: string; name: string }): Observable<void> {
    return this.#api.invoke(createPermission, { body: input });
  }

  updatePermission(id: number, input: { name: string }): Observable<void> {
    return this.#api.invoke(updatePermission, { id, body: input });
  }

  deletePermission(id: number): Observable<void> {
    return this.#api.invoke(deletePermission, { id });
  }
}
