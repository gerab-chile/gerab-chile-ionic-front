import { HttpClient } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { catchError, firstValueFrom, map, Observable, of, shareReplay, tap } from 'rxjs';
import { ApiPathEnum } from 'src/environments';
import { WhoamiDto } from './whoami.dto';

/** Quién está conectado: datos, roles y permisos (GET /users/whoami). Se carga al iniciar sesión y al abrir la app. */
@Injectable({ providedIn: 'root' })
export class WhoamiService {
  readonly #http = inject(HttpClient);

  readonly $whoami = signal<WhoamiDto | null>(null);
  readonly $roles = computed(() => this.$whoami()?.roles ?? []);
  readonly $permissions = computed(() => new Set(this.$whoami()?.permissions ?? []));

  #inFlight$: Observable<WhoamiDto | null> | null = null;

  /** Carga una vez (o espera la carga en curso). */
  load(): Promise<WhoamiDto | null> {
    if (this.$whoami()) return Promise.resolve(this.$whoami());
    return firstValueFrom(this.refetch());
  }

  refetch(): Observable<WhoamiDto | null> {
    this.#inFlight$ ??= this.#http.get<WhoamiDto>(`${ApiPathEnum.AUTH}/users/whoami`).pipe(
      tap((whoami) => this.$whoami.set(whoami)),
      catchError(() => of(null)),
      tap(() => (this.#inFlight$ = null)),
      map((whoami) => whoami),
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
