import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { AuthApi } from 'src/app/core/api/auth';
import {
  assignRoleToUser,
  deactivateUserForPassword,
  deleteUser,
  findAllUsers,
  findUserRoles,
  internalCreateUser,
  setServiceStaffPin,
  updateUser,
} from 'src/app/core/api/auth/functions';
import { StandardizedPagination } from 'src/app/core/standarized-response';
import { CreateUserDto, RoleDto, UpdateUserDto, UserDto, UsersQuery } from './admin.models';

/** Usuarios del cuerpo (/users, contrato 03-auth-api-naming). */
@Injectable({ providedIn: 'root' })
export class UsersService {
  readonly #api = inject(AuthApi);

  list(query: UsersQuery): Observable<StandardizedPagination<UserDto>> {
    return this.#api
      .invoke(findAllUsers, { ...query, name: query.name || undefined })
      .pipe(map(({ data, pagination }) => ({ data: data ?? [], pagination: pagination! })));
  }

  /** Crea al usuario y le envía la invitación con un código temporal. */
  create(input: CreateUserDto): Observable<{ code: string }> {
    return this.#api.invoke(internalCreateUser, { body: input });
  }

  update(userCode: string, input: UpdateUserDto): Observable<unknown> {
    return this.#api.invoke(updateUser, { userId: userCode, body: input });
  }

  /** Baja lógica: queda desactivado. */
  delete(userCode: string): Observable<unknown> {
    return this.#api.invoke(deleteUser, { userId: userCode });
  }

  roles(userCode: string): Observable<RoleDto[]> {
    return this.#api.invoke(findUserRoles, { userId: userCode });
  }

  /** Reemplaza todos los roles del usuario. */
  assignRoles(userCode: string, roleIds: number[]): Observable<void> {
    return this.#api.invoke(assignRoleToUser, { userId: userCode, body: { roleIds } });
  }

  /** PIN de 4 dígitos. */
  setPin(userCode: string, pin: string): Observable<void> {
    return this.#api.invoke(setServiceStaffPin, { userId: userCode, body: { pin } });
  }

  /** Obliga a crear una contraseña nueva: cierra sus sesiones y le envía un código por correo. */
  forcePasswordReset(userCode: string): Observable<unknown> {
    return this.#api.invoke(deactivateUserForPassword, { userId: userCode });
  }
}
