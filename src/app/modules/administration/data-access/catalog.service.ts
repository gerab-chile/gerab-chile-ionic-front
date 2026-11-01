import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { StandardizedPagination } from 'src/app/core/standarized-response';
import { ApiPathEnum } from 'src/environments';
import { ModuleDto } from './admin.models';

const BASE = `${ApiPathEnum.AUTH}/roles-and-permissions`;

/** Catálogo de la plataforma: módulos y permisos (solo SUPERADMIN según los seeds). */
@Injectable({ providedIn: 'root' })
export class CatalogService {
  readonly #http = inject(HttpClient);

  modules(query: { page: number; perPage: number; name?: string }): Observable<StandardizedPagination<ModuleDto>> {
    let params = new HttpParams().set('page', query.page).set('perPage', query.perPage);
    if (query.name) params = params.set('name', query.name);
    return this.#http.get<StandardizedPagination<ModuleDto>>(`${BASE}/modules`, { params });
  }

  createModule(input: { code: string; name: string }): Observable<unknown> {
    return this.#http.post(`${BASE}/modules`, input);
  }

  renameModule(id: number, newName: string): Observable<unknown> {
    return this.#http.put(`${BASE}/modules/${id}/update`, { newName });
  }

  deleteModule(id: number): Observable<unknown> {
    return this.#http.put(`${BASE}/modules/${id}/delete`, null);
  }

  /** El código final queda «<módulo>:<código>» (lo arma el backend). */
  createPermission(input: { moduleId: number; code: string; name: string }): Observable<unknown> {
    return this.#http.post(`${BASE}/permissions`, input);
  }

  updatePermission(id: number, input: { name: string }): Observable<unknown> {
    return this.#http.patch(`${BASE}/permissions/${id}`, input);
  }

  deletePermission(id: number): Observable<unknown> {
    return this.#http.delete(`${BASE}/permissions/${id}`);
  }
}
