import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { AuthApi } from 'src/app/core/api/auth';
import { assignPermissionToRole, createRole, deleteRole, findAllPermissions, findRolePermissions, updateRole } from 'src/app/core/api/auth/functions';
import { StandardizedPagination } from 'src/app/core/standarized-response';
import { ApiPathEnum } from 'src/environments';
import { CreateRoleDto, ModulePermissionsDto, RoleDto, RolesQuery } from './admin.models';

/** Roles y sus permisos (/roles-and-permissions/roles). */
@Injectable({ providedIn: 'root' })
export class RolesService {
  readonly #api = inject(AuthApi);
  readonly #http = inject(HttpClient);

  /** Va sin el cliente generado: el OpenAPI de `findAllRoles` todavía no declara `page` ni `perPage` (contrato 05, seguimiento). */
  list(query: RolesQuery): Observable<StandardizedPagination<RoleDto>> {
    let params = new HttpParams().set('page', query.page).set('perPage', query.perPage);
    if (query.name) params = params.set('name', query.name);
    return this.#http.get<StandardizedPagination<RoleDto>>(`${ApiPathEnum.AUTH}/roles-and-permissions/roles`, { params });
  }

  /** Todos los roles visibles (para elegir): el backend permite hasta 100 por página. */
  options(): Observable<RoleDto[]> {
    return this.list({ page: 1, perPage: 100 }).pipe(map((response) => response.data));
  }

  create(input: CreateRoleDto): Observable<void> {
    return this.#api.invoke(createRole, { body: input });
  }

  update(id: number, input: Partial<Pick<CreateRoleDto, 'code' | 'name'>>): Observable<void> {
    return this.#api.invoke(updateRole, { id, body: input });
  }

  delete(id: number): Observable<void> {
    return this.#api.invoke(deleteRole, { id });
  }

  /** Ids de los permisos del rol. */
  permissionIds(roleId: number): Observable<number[]> {
    return this.#api.invoke(findRolePermissions, { roleId: String(roleId) }).pipe(map((list) => list.map((item) => item.id)));
  }

  /** Reemplaza todos los permisos del rol. */
  assignPermissions(roleId: number, permissionIds: number[]): Observable<void> {
    return this.#api.invoke(assignPermissionToRole, { roleId, body: { permissionIds } });
  }

  /** Catálogo de permisos agrupado por módulo. */
  permissionCatalog(): Observable<ModulePermissionsDto[]> {
    return this.#api.invoke(findAllPermissions);
  }
}
