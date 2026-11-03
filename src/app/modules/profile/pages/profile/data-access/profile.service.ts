import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiPathEnum } from 'src/environments';

/** GET /profile/:userId/user */
export type ProfileDto = Readonly<{
  rut: string | null;
  name: string;
  fatherLastName: string;
  motherLastName: string | null;
  email: string;
  emailVerifiedAt?: string;
  profileImageFileId: string | null;
  profileImageUrl: string | null;
  statusCode: string;
  address?: string | null;
  phone?: string | null;
  cellphone?: string | null;
  city?: string | null;
  communeName?: string | null;
  provinceName?: string | null;
  regionName?: string | null;
  typeUserCode?: string;
  createdAt?: string;
}>;

export type UpdateNameDto = Readonly<{ name: string; fatherLastName: string; motherLastName?: string }>;

const AUTH = ApiPathEnum.AUTH;

@Injectable({ providedIn: 'root' })
export class ProfileService {
  readonly #http = inject(HttpClient);

  get(userCode: string): Observable<ProfileDto> {
    return this.#http.get<ProfileDto>(`${AUTH}/users/${userCode}/profile`);
  }

  /** PATCH /users/:userId (requiere users:update-user). */
  updateName(userCode: string, input: UpdateNameDto): Observable<unknown> {
    return this.#http.patch(`${AUTH}/users/${userCode}`, input);
  }

  /** PUT /profile/image con fileId null quita la foto. Subir una foto nueva requiere el servicio de archivos (aún no existe). */
  removeImage(): Observable<{ profileImageUrl: string | null }> {
    return this.#http.put<{ profileImageUrl: string | null }>(`${AUTH}/profile/image`, { fileId: null });
  }
}
