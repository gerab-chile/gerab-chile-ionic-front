import { HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { catchError, finalize, from, map, Observable, shareReplay, switchMap, tap, throwError } from 'rxjs';
import { AccessLinkViewResponseDto, AuthApi } from 'src/app/core/api/auth';
import {
  authenticateUser,
  createAccessLinkAccountLink,
  createAccessLinkClaim,
  findAccessLink,
  changePassword,
  forgotPassword,
  logout,
  newUserPasswordValidate,
  refreshToken,
  registerOwner,
  resendVerificationEmail,
  resetPassword,
  verifyEmail,
} from 'src/app/core/api/auth/functions';
import { SessionStorageService } from 'src/app/core/services/session-storage';
import { WhoamiService } from 'src/app/core/services/whoami';
import { ChangePasswordInputDto, RegisterInputDto, ResetPasswordInputDto, SessionDto, SessionUserDataDto } from '../dtos';

/** Sesión contra el backend de auth (gerab-chile-backend). */
@Injectable({ providedIn: 'root' })
export class AuthService {
  readonly #api = inject(AuthApi);
  readonly #whoami = inject(WhoamiService);
  // Keychain/Keystore en la app, localStorage en la web (T-014).
  readonly #storage = inject(SessionStorageService);

  private readonly tokenKey = 'token';
  private readonly refreshTokenKey = 'refreshToken';
  private readonly userDataKey = 'userData';

  #token: string | null = null;
  #refreshToken: string | null = null;

  /** Lo que hay que hacer con la sesión todavía viva antes de cerrarla (dar de baja el equipo de push). */
  readonly #beforeLogout: (() => Promise<void>)[] = [];

  readonly $isLoading = signal(false);
  readonly $user = signal<SessionUserDataDto | null>(null);

  /** Recupera la sesión guardada. Se llama una vez al iniciar la app, antes de las rutas (main.ts). */
  async restore(): Promise<void> {
    await this.#storage.load([this.tokenKey, this.refreshTokenKey, this.userDataKey]);
    this.#token = this.#storage.get(this.tokenKey);
    this.#refreshToken = this.#storage.get(this.refreshTokenKey);
    this.$user.set(this.#loadUser());
  }

  getToken(): string | null {
    return this.#token;
  }

  isLogin(): boolean {
    return this.#token !== null;
  }

  login(email: string, password: string): Observable<SessionDto> {
    return this.#loading(
      this.#api
        .invoke(authenticateUser, { body: { email: email.trim().toLowerCase(), password } })
        .pipe(tap((session) => this.startSession(session))),
    );
  }

  // ---------- Enlace personal de acceso (T-157, contrato 67) ----------
  /** Sin sesión: el cuerpo, el voluntario y el correo sugerido. 404 ACCESS_LINK_INVALID si se usó, venció o se reemplazó. */
  accessLink(token: string): Observable<AccessLinkViewResponseDto> {
    return this.#api.invoke(findAccessLink, { token });
  }

  /** Crea la cuenta con el enlace (activa, ligada a la ficha) y entra. */
  claimAccessLink(token: string, email: string, password: string): Observable<SessionDto> {
    return this.#loading(
      this.#api
        .invoke(createAccessLinkClaim, { token, body: { email: email.trim().toLowerCase(), password } })
        .pipe(tap((session) => this.startSession(session as SessionDto))),
    ) as Observable<SessionDto>;
  }

  /** «Ya tengo cuenta»: con la sesión ya iniciada, liga la cuenta a la ficha del enlace; vuelve la sesión con el cuerpo. */
  linkAccessLink(token: string): Observable<SessionDto> {
    return this.#loading(this.#api.invoke(createAccessLinkAccountLink, { token }).pipe(tap((session) => this.startSession(session as SessionDto)))) as Observable<SessionDto>;
  }

  /** Crea la cuenta y envía un código de 6 dígitos al correo. */
  register(input: RegisterInputDto): Observable<{ email: string }> {
    return this.#loading(this.#api.invoke(registerOwner, { body: input }));
  }

  /** Valida el código del correo: la cuenta queda activa y con sesión iniciada. */
  verifyEmail(email: string, code: string): Observable<SessionDto> {
    return this.#loading(
      this.#api.invoke(verifyEmail, { body: { email, code } }).pipe(tap((session) => this.startSession(session))),
    );
  }

  resendVerificationEmail(email: string): Observable<unknown> {
    return this.#api.invoke(resendVerificationEmail, { body: { email } });
  }

  /** Envía un código temporal al correo (responde lo mismo exista o no la cuenta). */
  forgotPassword(email: string): Observable<unknown> {
    return this.#loading(this.#api.invoke(forgotPassword, { body: { email: email.trim().toLowerCase() } }));
  }

  /** Revisa el código temporal sin cambiar nada. */
  validateTemporaryPassword(email: string, password: string): Observable<unknown> {
    return this.#loading(this.#api.invoke(newUserPasswordValidate, { body: { email, password } }));
  }

  /** Crea la contraseña nueva con el código temporal y entra con ella. */
  resetPasswordAndLogin(input: ResetPasswordInputDto): Observable<SessionDto> {
    return this.#loading(
      this.#api
        .invoke(resetPassword, { body: input })
        .pipe(switchMap(() => this.login(input.email, input.newPassword))),
    );
  }

  /** Cambia la contraseña: el backend revoca todas las sesiones, así que se cierra la local. */
  changePassword(input: ChangePasswordInputDto): Observable<void> {
    return this.#loading(
      this.#api.invoke(changePassword, { body: input }).pipe(tap(() => this.clearSession())),
    );
  }

  onBeforeLogout(task: () => Promise<void>) {
    this.#beforeLogout.push(task);
  }

  logout(): Observable<void> {
    return from(Promise.allSettled(this.#beforeLogout.map((task) => task()))).pipe(
      switchMap(() => this.#api.invoke(logout)),
      map(() => undefined),
      finalize(() => this.clearSession()),
    );
  }

  // Un solo refresh a la vez: las peticiones que reciben 401 en paralelo esperan este mismo resultado.
  #refreshInFlight$: Observable<string> | null = null;

  refreshAccessToken(): Observable<string> {
    if (!this.#refreshToken) {
      this.clearSession();
      return throwError(() => new Error('No refresh token available'));
    }
    if (this.#refreshInFlight$) return this.#refreshInFlight$;

    this.#refreshInFlight$ = this.#api
      .invoke(refreshToken, { body: { refreshToken: this.#refreshToken } })
      .pipe(
        // El refresh token rota: se reemplazan ambos.
        tap((response) => this.#saveTokens(response.token, response.refreshToken)),
        map((response) => response.token),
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
    this.#storage.set(this.userDataKey, JSON.stringify(userData));
    this.$user.set(session.userData);
    this.#whoami.forget();
  }

  /** Actualiza el nombre guardado tras editar el perfil. */
  patchUser(changes: Partial<SessionUserDataDto>) {
    const user = this.$user();
    if (!user) return;
    const next = { ...user, ...changes };
    this.#storage.set(this.userDataKey, JSON.stringify(next));
    this.$user.set(next);
  }

  // Borra la sesión local (sin llamar al backend).
  clearSession() {
    this.#storage.remove(this.tokenKey);
    this.#storage.remove(this.refreshTokenKey);
    this.#storage.remove(this.userDataKey);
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
    this.#storage.set(this.tokenKey, token);
    if (refreshToken) this.#storage.set(this.refreshTokenKey, refreshToken);
    else this.#storage.remove(this.refreshTokenKey);
    this.#token = token;
    this.#refreshToken = refreshToken;
  }

  #loadUser(): SessionUserDataDto | null {
    try {
      return JSON.parse(this.#storage.get(this.userDataKey) ?? 'null');
    } catch {
      return null;
    }
  }
}
