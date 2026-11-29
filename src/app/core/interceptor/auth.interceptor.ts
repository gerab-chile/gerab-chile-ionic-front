import { HttpErrorResponse, HttpInterceptorFn, HttpRequest } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, switchMap, throwError } from 'rxjs';
import { AuthService } from 'src/app/modules/auth/pages/data-access';
import { WhoamiService } from 'src/app/core/services/whoami';
import { readApiError } from 'src/app/core/utils';
import { ApiPathEnum } from 'src/environments';
import { ToastService } from 'src/ui';
import { isKioskRequest } from './kiosk.interceptor';

// Endpoints públicos (@Public en el backend, todos bajo /login/): van sin token y su 401 significa "credenciales inválidas", no "token vencido".
// Ojo: logout está bajo /login/ pero sí requiere token.
const PROTECTED_UNDER_LOGIN = ['/login/logout'];
// La vista pública de un enlace para instituciones (contrato 43) va sin sesión aunque haya una abierta.
const PUBLIC_PATHS = [`${ApiPathEnum.AUTH}/login/`, `${ApiPathEnum.OPERATIONS}/public/`];
const isPublic = (url: string) =>
  PUBLIC_PATHS.some((path) => url.startsWith(path)) && !PROTECTED_UNDER_LOGIN.some((path) => url.endsWith(path));

let lastSessionEnd = 0;

const withToken = (req: HttpRequest<unknown>, token: string) =>
  req.clone({ setHeaders: { Authorization: `Bearer ${token}` } });

export const AuthInterceptor: HttpInterceptorFn = (req, next) => {
  const authService = inject(AuthService);
  const router = inject(Router);
  const toast = inject(ToastService);
  const whoami = inject(WhoamiService);
  const token = authService.getToken();

  if (!token || isPublic(req.url) || isKioskRequest(req)) return next(req);

  const endSession = () => {
    authService.clearSession();
    // Varias peticiones pueden fallar a la vez: un solo aviso y una sola redirección.
    if (Date.now() - lastSessionEnd < 3000 || router.url.startsWith('/auth')) return;
    lastSessionEnd = Date.now();
    toast.show('Tu sesión expiró. Inicia sesión nuevamente.', 'warning');
    router.navigate(['/auth/sign-in']);
  };

  return next(withToken(req, token)).pipe(
    catchError((error: HttpErrorResponse) => {
      // Permiso quitado mientras se usaba la app: se refrescan los permisos (el menú se actualiza solo).
      if (error.status === 403 && readApiError(error).code === 'PERMISSION_DENIED') whoami.refetch().subscribe();
      if (error.status !== 401) return throwError(() => error);
      // Refresh con cola: si ya hay uno en curso, se espera ese mismo.
      return authService.refreshAccessToken().pipe(
        catchError((refreshError) => {
          endSession();
          return throwError(() => (refreshError instanceof HttpErrorResponse ? error : refreshError));
        }),
        switchMap((newToken) =>
          next(withToken(req, newToken)).pipe(
            // Un 401 con el token recién renovado: la sesión ya no sirve (revocada o token no registrado).
            catchError((retryError: HttpErrorResponse) => {
              if (retryError.status === 401) endSession();
              return throwError(() => retryError);
            }),
          ),
        ),
      );
    }),
  );
};
