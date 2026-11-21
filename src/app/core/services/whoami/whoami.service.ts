import { computed, inject, Injectable, signal } from '@angular/core';
import { catchError, firstValueFrom, map, Observable, of, shareReplay, tap } from 'rxjs';
import { AuthApi } from 'src/app/core/api/auth';
import { whoami } from 'src/app/core/api/auth/functions';
import { signedUrlExpired } from 'src/ui';
import { WhoamiDto } from './whoami.dto';

/** Quién está conectado: datos, roles y permisos (GET /users/whoami). Se carga al iniciar sesión y al abrir la app. */
@Injectable({ providedIn: 'root' })
export class WhoamiService {
  readonly #api = inject(AuthApi);

  readonly $whoami = signal<WhoamiDto | null>(null);
  readonly $roles = computed(() => this.$whoami()?.roles ?? []);
  readonly $permissions = computed(() => new Set(this.$whoami()?.permissions ?? []));

  #inFlight$: Observable<WhoamiDto | null> | null = null;

  /** Carga una vez (o espera la carga en curso). Si la URL de la foto de perfil venció (12 horas, contrato 29), se vuelve a pedir. */
  load(): Promise<WhoamiDto | null> {
    const current = this.$whoami();
    if (current && !signedUrlExpired(current.user.profileImageUrlExpiresAt)) return Promise.resolve(current);
    return firstValueFrom(this.refetch());
  }

  refetch(): Observable<WhoamiDto | null> {
    this.#inFlight$ ??= this.#api.invoke(whoami).pipe(
      tap((response: WhoamiDto) => this.$whoami.set(response)),
      catchError(() => of(null)),
      tap(() => (this.#inFlight$ = null)),
      map((response) => response),
      shareReplay({ bufferSize: 1, refCount: false }),
    );
    return this.#inFlight$;
  }

  /** Actualiza localmente tras editar el perfil. */
  patchUser(changes: Partial<WhoamiDto['user']>) {
    this.$whoami.update((whoami) => (whoami ? { ...whoami, user: { ...whoami.user, ...changes } } : whoami));
  }

  forget() {
    this.$whoami.set(null);
  }
}
