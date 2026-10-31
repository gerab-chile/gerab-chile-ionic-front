import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { catchError, finalize, map, Observable, shareReplay, tap, throwError } from 'rxjs';
import { ApiPathEnum } from 'src/environments';
import { LoginInputDto, SessionDto, SessionUserDataDto } from '../dtos';

// TODO: ajustar los endpoints al backend de Gerab.
@Injectable({ providedIn: 'root' })
export class AuthService {
  readonly #http = inject(HttpClient);

  private readonly tokenKey = 'token';
  private readonly refreshTokenKey = 'refreshToken';
  private readonly userDataKey = 'userData';

  #token: string | null = localStorage.getItem(this.tokenKey);
  #refreshToken: string | null = localStorage.getItem(this.refreshTokenKey);

  readonly $isLoading = signal(false);
  readonly $user = signal<SessionUserDataDto | null>(this.#loadUser());

  getToken(): string | null {
    return this.#token;
  }

  isLogin(): boolean {
    return this.#token !== null;
  }

  login(input: LoginInputDto): Observable<SessionDto> {
    this.$isLoading.set(true);
    return this.#http.post<SessionDto>(`${ApiPathEnum.AUTH}/login/authenticate-user`, input).pipe(
      tap((session) => this.startSession(session)),
      finalize(() => this.$isLoading.set(false)),
    );
  }

  logout(): Observable<void> {
    return this.#http.post<void>(`${ApiPathEnum.AUTH}/login/logout`, {}).pipe(finalize(() => this.clearSession()));
  }

  // Un solo refresh a la vez: las peticiones que reciben 401 en paralelo esperan este mismo resultado.
  #refreshInFlight$: Observable<string> | null = null;

  refreshAccessToken(): Observable<string> {
    if (!this.#refreshToken) {
      this.clearSession();
      return throwError(() => new Error('No refresh token available'));
    }
    if (this.#refreshInFlight$) return this.#refreshInFlight$;

    this.#refreshInFlight$ = this.#http
      .post<{ accessToken: string; refreshToken: string }>(`${ApiPathEnum.AUTH}/auth/refresh-token`, {
        refreshToken: this.#refreshToken,
      })
      .pipe(
        // El refresh token rota: se reemplazan ambos.
        tap((response) => this.#saveTokens(response.accessToken, response.refreshToken)),
        map((response) => response.accessToken),
        catchError((error: HttpErrorResponse) => {
          this.clearSession();
          return throwError(() => error);
        }),
        finalize(() => (this.#refreshInFlight$ = null)),
        shareReplay({ bufferSize: 1, refCount: false }),
      );
    return this.#refreshInFlight$;
  }

  // Siempre responde 200 (no revela si el email existe).
  forgotPassword(email: string): Observable<unknown> {
    return this.#http.post(`${ApiPathEnum.AUTH}/auth/forgot-password`, { email });
  }

  startSession(session: SessionDto) {
    this.#saveTokens(session.token, session.refreshToken);
    localStorage.setItem(this.userDataKey, JSON.stringify(session.userData));
    this.$user.set(session.userData);
  }

  // Borra la sesión local (sin llamar al backend).
  clearSession() {
    localStorage.removeItem(this.tokenKey);
    localStorage.removeItem(this.refreshTokenKey);
    localStorage.removeItem(this.userDataKey);
    this.#token = null;
    this.#refreshToken = null;
    this.$user.set(null);
  }

  #saveTokens(token: string, refreshToken: string | null) {
    localStorage.setItem(this.tokenKey, token);
    if (refreshToken) localStorage.setItem(this.refreshTokenKey, refreshToken);
    else localStorage.removeItem(this.refreshTokenKey);
    this.#token = token;
    this.#refreshToken = refreshToken;
  }

  #loadUser(): SessionUserDataDto | null {
    try {
      return JSON.parse(localStorage.getItem(this.userDataKey) ?? 'null');
    } catch {
      return null;
    }
  }
}
