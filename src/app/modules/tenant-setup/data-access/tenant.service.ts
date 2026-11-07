import { inject, Injectable, signal } from '@angular/core';
import { finalize, Observable, tap } from 'rxjs';
import { AuthApi, CreateTenantRequestDto, CreateTenantResponseDto } from 'src/app/core/api/auth';
import { createTenant } from 'src/app/core/api/auth/functions';
import { AuthService } from 'src/app/modules/auth/pages/data-access';

export type { DispatchMode } from 'src/app/core/api/auth';
export type CreateTenantInputDto = Readonly<CreateTenantRequestDto>;
export type CreateTenantOutputDto = Readonly<CreateTenantResponseDto>;

/** Alta del cuerpo (gerab-chile-backend: docs/contracts/01-create-tenant.md). */
@Injectable({ providedIn: 'root' })
export class TenantService {
  readonly #api = inject(AuthApi);
  readonly #auth = inject(AuthService);

  readonly $isLoading = signal(false);

  /** Crea el cuerpo y deja a la cuenta como su administradora (OWNER). La sesión nueva reemplaza a la anterior. */
  create(input: CreateTenantInputDto): Observable<CreateTenantOutputDto> {
    this.$isLoading.set(true);
    return this.#api.invoke(createTenant, { body: input }).pipe(
      tap(({ session }) => this.#auth.startSession(session)),
      finalize(() => this.$isLoading.set(false)),
    );
  }
}
