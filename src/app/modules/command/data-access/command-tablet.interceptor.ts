import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { COMMAND_SESSION, KIOSK_TOKEN } from 'src/app/core/interceptor';
import { readApiError } from 'src/app/core/utils';
import { CommandDeviceStore } from './command-device.store';

/** Las rutas que llevan la sesión del oficial: las de su emergencia, el ticket del tiempo real y la sesión actual. */
const SESSION_PATHS = ['/incidents/', '/kiosk/realtime-tickets', '/command-tablet/sessions/current'];

/**
 * Todo lo que pide la tablet de mando (contrato 37) va con el token del equipo y, en las rutas del oficial, con la
 * sesión de quien ingresó (o la que trae el evento de la cola). Sin `Authorization`: el `AuthInterceptor` deja pasar las
 * peticiones con `KIOSK_TOKEN`. Si el equipo o la sesión dejan de servir, vuelve al código o a «¿Quién eres?».
 */
export const commandTabletInterceptor: HttpInterceptorFn = (req, next) => {
  const device = inject(CommandDeviceStore);
  const router = inject(Router);
  const token = device.$pairing()?.kioskToken;
  if (!token || req.url.includes('/kiosk-pairings')) return next(req);

  const context = req.context;
  if (!context.get(KIOSK_TOKEN)) context.set(KIOSK_TOKEN, token);
  const current = device.$session();
  if (context.get(COMMAND_SESSION) === null && current && SESSION_PATHS.some((path) => req.url.includes(path))) context.set(COMMAND_SESSION, current.sessionToken);
  const sent = context.get(COMMAND_SESSION) || null;

  return next(req.clone({ context })).pipe(
    catchError((error: unknown) => {
      if (!(error instanceof HttpErrorResponse) || error.status !== 401) return throwError(() => error);
      const { code, details } = readApiError(error);
      const session = device.$session();
      // Solo cuenta si falló la sesión de ahora (no la de un evento viejo de la cola).
      const mine = !!session && sent === session.sessionToken;
      if (code === 'KIOSK_REVOKED' || (code === 'KIOSK_TOKEN_INVALID' && !sent)) {
        device.clear();
        void router.navigate(['/command/pair'], { replaceUrl: true });
      } else if ((code === 'COMMAND_SESSION_ENDED' || code === 'KIOSK_TOKEN_INVALID') && mine) {
        device.clearSession();
        const closed = details['reason'] === 'INCIDENT_CLOSED';
        void router.navigate(closed ? ['/command'] : ['/command', session.incidentId, 'who'], { replaceUrl: true, state: { ended: details['reason'] ?? code } });
      }
      return throwError(() => error);
    }),
  );
};
