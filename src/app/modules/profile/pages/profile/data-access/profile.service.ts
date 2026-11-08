import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { AuthApi, GetUserByIdResponseDto } from 'src/app/core/api/auth';
import { getUserById, setProfileImage, updateMyServicePin, updateUser } from 'src/app/core/api/auth/functions';

/** GET /users/:userId/profile. `rut` llega en null cuando no se registró, aunque el OpenAPI lo declare como texto. */
export type ProfileDto = Readonly<Omit<GetUserByIdResponseDto, 'rut'> & { rut: string | null }>;

export type UpdateNameDto = Readonly<{ name: string; fatherLastName: string; motherLastName?: string }>;

@Injectable({ providedIn: 'root' })
export class ProfileService {
  readonly #api = inject(AuthApi);

  get(userCode: string): Observable<ProfileDto> {
    return this.#api.invoke(getUserById, { userId: userCode });
  }

  /** PATCH /users/:userId (requiere users:update-user). */
  updateName(userCode: string, input: UpdateNameDto): Observable<unknown> {
    return this.#api.invoke(updateUser, { userId: userCode, body: input });
  }

  /** PUT /profile/image con fileId null quita la foto. Subir una foto nueva requiere el servicio de archivos (aún no existe). */
  removeImage(): Observable<{ profileImageUrl: string | null }> {
    return this.#api.invoke(setProfileImage, { body: { fileId: null } });
  }

  /** PUT /profile/service-pin: el PIN de 4 dígitos para marcar en el marcador del cuartel (contrato 09). */
  setPin(pin: string): Observable<void> {
    return this.#api.invoke(updateMyServicePin, { body: { pin } });
  }
}
