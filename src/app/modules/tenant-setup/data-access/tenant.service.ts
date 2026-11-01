import { HttpClient } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { finalize, Observable, tap } from 'rxjs';
import { AuthService } from 'src/app/modules/auth/pages/data-access';
import { SessionDto } from 'src/app/modules/auth/pages/dtos';
import { ApiPathEnum } from 'src/environments';

export type DispatchMode = 'CENTRAL_DISPATCH' | 'SELF_DISPATCH';

export type CreateTenantInputDto = Readonly<{ name: string; timeZone?: string; dispatchMode?: DispatchMode }>;

export type CreateTenantOutputDto = Readonly<{
  tenant: Readonly<{ id: string; name: string; timeZone: string; dispatchMode: DispatchMode }>;
  session: SessionDto;
}>;

/** Alta del cuerpo (gerab-chile-backend: docs/contracts/01-create-tenant.md). */
@Injectable({ providedIn: 'root' })
export class TenantService {
  readonly #http = inject(HttpClient);
  readonly #auth = inject(AuthService);

  readonly $isLoading = signal(false);

  /** Crea el cuerpo y deja a la cuenta como su administradora (OWNER). La sesión nueva reemplaza a la anterior. */
  create(input: CreateTenantInputDto): Observable<CreateTenantOutputDto> {
    this.$isLoading.set(true);
    return this.#http.post<CreateTenantOutputDto>(`${ApiPathEnum.AUTH}/tenants`, input).pipe(
      tap(({ session }) => this.#auth.startSession(session)),
      finalize(() => this.$isLoading.set(false)),
    );
  }
}
