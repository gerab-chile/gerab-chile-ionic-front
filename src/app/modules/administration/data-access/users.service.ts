import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { StandardizedPagination } from 'src/app/core/standarized-response';
import { ApiPathEnum } from 'src/environments';
import { CreateUserDto, RoleDto, UpdateUserDto, UserDto, UsersQuery } from './admin.models';

const AUTH = ApiPathEnum.AUTH;

/** Usuarios del cuerpo (/users, /internal-user, /login/deactivate-user-for-password). */
@Injectable({ providedIn: 'root' })
export class UsersService {
  readonly #http = inject(HttpClient);

  list(query: UsersQuery): Observable<StandardizedPagination<UserDto>> {
    let params = new HttpParams().set('page', query.page).set('perPage', query.perPage);
    if (query.name) params = params.set('name', query.name);
    if (query.activated !== undefined) params = params.set('activated', String(query.activated));
    return this.#http.get<StandardizedPagination<UserDto>>(`${AUTH}/users`, { params });
  }

  /** Crea al usuario y le envía la invitación con un código temporal. */
  create(input: CreateUserDto): Observable<{ code: string }> {
    return this.#http.post<{ code: string }>(`${AUTH}/internal-user`, input);
  }

  update(userCode: string, input: UpdateUserDto): Observable<unknown> {
    return this.#http.patch(`${AUTH}/users/${userCode}`, input);
  }

  /** Baja lógica: queda desactivado. */
  delete(userCode: string): Observable<unknown> {
    return this.#http.delete(`${AUTH}/users/${userCode}`);
  }

  roles(userCode: string): Observable<RoleDto[]> {
    return this.#http.get<RoleDto[]>(`${AUTH}/users/${userCode}/roles`);
  }

  /** Reemplaza todos los roles del usuario. */
  assignRoles(userCode: string, roleIds: number[]): Observable<unknown> {
    return this.#http.post(`${AUTH}/users/${userCode}/roles`, { roleIds });
  }

  /** PIN de 4 dígitos. */
  setPin(userCode: string, pin: string): Observable<unknown> {
    return this.#http.put(`${AUTH}/users/${userCode}/service-pin`, { pin });
  }

  /** Obliga a crear una contraseña nueva: cierra sus sesiones y le envía un código por correo. */
  forcePasswordReset(userCode: string): Observable<unknown> {
    return this.#http.put(`${AUTH}/login/deactivate-user-for-password`, { userCode });
  }
}
