import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { StandardizedPagination } from 'src/app/core/standarized-response';
import { ApiPathEnum } from 'src/environments';
import { CreateRoleDto, ModulePermissionsDto, RoleDto, RolesQuery } from './admin.models';

const BASE = `${ApiPathEnum.AUTH}/roles-and-permissions`;

/** Roles y sus permisos (/roles-and-permissions/roles). */
@Injectable({ providedIn: 'root' })
export class RolesService {
  readonly #http = inject(HttpClient);

  list(query: RolesQuery): Observable<StandardizedPagination<RoleDto>> {
    let params = new HttpParams().set('page', query.page).set('perPage', query.perPage);
    if (query.name) params = params.set('name', query.name);
    return this.#http.get<StandardizedPagination<RoleDto>>(`${BASE}/roles`, { params });
  }

  /** Todos los roles visibles (para elegir): el backend permite hasta 100 por página. */
  options(): Observable<RoleDto[]> {
    return this.list({ page: 1, perPage: 100 }).pipe(map((response) => response.data));
  }

  create(input: CreateRoleDto): Observable<unknown> {
    return this.#http.post(`${BASE}/roles`, input);
  }

  update(id: number, input: Partial<Pick<CreateRoleDto, 'code' | 'name'>>): Observable<unknown> {
    return this.#http.patch(`${BASE}/roles/${id}`, input);
  }

  delete(id: number): Observable<unknown> {
    return this.#http.delete(`${BASE}/roles/${id}`);
  }

  /** Ids de los permisos del rol. */
  permissionIds(roleId: number): Observable<number[]> {
    return this.#http.get<{ id: number }[]>(`${BASE}/roles/${roleId}/permissions`).pipe(map((list) => list.map((item) => item.id)));
  }

  /** Reemplaza todos los permisos del rol. */
  assignPermissions(roleId: number, permissionIds: number[]): Observable<unknown> {
    return this.#http.post(`${BASE}/roles/${roleId}/permissions`, { permissionIds });
  }

  /** Catálogo de permisos agrupado por módulo. */
  permissionCatalog(): Observable<ModulePermissionsDto[]> {
    return this.#http.get<ModulePermissionsDto[]>(`${BASE}/permissions`);
  }
}
