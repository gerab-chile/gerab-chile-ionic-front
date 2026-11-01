import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { catchError, finalize, map, Observable, shareReplay, switchMap, tap, throwError } from 'rxjs';
import { WhoamiService } from 'src/app/core/services/whoami';
import { ApiPathEnum } from 'src/environments';
import { ChangePasswordInputDto, RegisterInputDto, ResetPasswordInputDto, SessionDto, SessionUserDataDto } from '../dtos';

const AUTH = ApiPathEnum.AUTH;

/** Sesión contra el backend de auth (gerab-chile-backend). */
@Injectable({ providedIn: 'root' })
export class AuthService {
  readonly #http = inject(HttpClient);
  readonly #whoami = inject(WhoamiService);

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

  login(email: string, password: string): Observable<SessionDto> {
    return this.#loading(
      this.#http
        .post<SessionDto>(`${AUTH}/login/authenticate-user`, { email: email.trim().toLowerCase(), password })
        .pipe(tap((session) => this.startSession(session))),
    );
  }

  /** Crea la cuenta y envía un código de 6 dígitos al correo. */
  register(input: RegisterInputDto): Observable<{ email: string }> {
    return this.#loading(this.#http.post<{ email: string; message: string }>(`${AUTH}/login/register`, input));
  }

  /** Valida el código del correo: la cuenta queda activa y con sesión iniciada. */
  verifyEmail(email: string, code: string): Observable<SessionDto> {
    return this.#loading(
      this.#http.post<SessionDto>(`${AUTH}/login/verify-email`, { email, code }).pipe(tap((session) => this.startSession(session))),
    );
  }

  resendVerificationEmail(email: string): Observable<unknown> {
    return this.#http.post(`${AUTH}/login/resend-verification-email`, { email });
  }

  /** Envía un código temporal al correo (responde lo mismo exista o no la cuenta). */
  forgotPassword(email: string): Observable<unknown> {
    return this.#loading(this.#http.post(`${AUTH}/auth/forgot-password`, { email: email.trim().toLowerCase() }));
  }

  /** Revisa el código temporal sin cambiar nada. */
  validateTemporaryPassword(email: string, password: string): Observable<unknown> {
    return this.#loading(this.#http.post(`${AUTH}/login/new-password-validate`, { email, password }));
  }

  /** Crea la contraseña nueva con el código temporal y entra con ella. */
  resetPasswordAndLogin(input: ResetPasswordInputDto): Observable<SessionDto> {
    return this.#loading(
      this.#http
        .put(`${AUTH}/login/reset-password`, input)
        .pipe(switchMap(() => this.login(input.email, input.newPassword))),
    );
  }

  /** Cambia la contraseña: el backend revoca todas las sesiones, así que se cierra la local. */
  changePassword(code: string, input: ChangePasswordInputDto): Observable<void> {
    return this.#loading(
      this.#http.patch<void>(`${AUTH}/auth/change-password/${code}`, input).pipe(tap(() => this.clearSession())),
    );
  }

  logout(): Observable<void> {
    return this.#http.post<void>(`${AUTH}/login/logout`, {}).pipe(finalize(() => this.clearSession()));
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
      .post<{ accessToken: string; refreshToken: string }>(`${AUTH}/auth/refresh-token`, { refreshToken: this.#refreshToken })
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

  startSession(session: SessionDto) {
    this.#saveTokens(session.token, session.refreshToken);
    // Las URL de la foto y de la insignia son firmadas y vencen en 1 hora: no se guardan.
    const { profileImageUrl: _, tenantLogoUrl: __, ...userData } = session.userData;
    localStorage.setItem(this.userDataKey, JSON.stringify(userData));
    this.$user.set(session.userData);
    this.#whoami.forget();
  }

  /** Actualiza el nombre guardado tras editar el perfil. */
  patchUser(changes: Partial<SessionUserDataDto>) {
    const user = this.$user();
    if (!user) return;
    const next = { ...user, ...changes };
    localStorage.setItem(this.userDataKey, JSON.stringify(next));
    this.$user.set(next);
  }

  // Borra la sesión local (sin llamar al backend).
  clearSession() {
    localStorage.removeItem(this.tokenKey);
    localStorage.removeItem(this.refreshTokenKey);
    localStorage.removeItem(this.userDataKey);
    this.#token = null;
    this.#refreshToken = null;
    this.$user.set(null);
    this.#whoami.forget();
  }

  #loading<T>(request: Observable<T>): Observable<T> {
    this.$isLoading.set(true);
    return request.pipe(finalize(() => this.$isLoading.set(false)));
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
