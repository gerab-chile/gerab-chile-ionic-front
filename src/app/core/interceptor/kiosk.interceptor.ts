import { HttpContext, HttpContextToken, HttpInterceptorFn, HttpRequest } from '@angular/common/http';

/** Token del marcador del cuartel (contrato 09): las rutas `/kiosk/*` van con `X-Kiosk-Token`, sin sesión de usuario. */
export const KIOSK_TOKEN = new HttpContextToken<string | null>(() => null);

/**
 * Sesión del oficial en la tablet de mando (contrato 37): va en `X-Command-Session` junto al `X-Kiosk-Token`, nunca en
 * `Authorization`. Cada evento de la cola sale con la sesión en que se registró.
 */
export const COMMAND_SESSION = new HttpContextToken<string | null>(() => null);

export function withKioskToken(token: string, context = new HttpContext()): HttpContext {
  return context.set(KIOSK_TOKEN, token);
}

/** La tablet sin vincular pide su código sin token (`@Public`). */
const PAIRING_PATH = '/kiosk-pairings';

/** Peticiones del equipo, no de una persona: no llevan `Authorization` ni renuevan la sesión. */
export const isKioskRequest = (req: HttpRequest<unknown>) => !!req.context.get(KIOSK_TOKEN) || req.url.includes(PAIRING_PATH);

export const KioskInterceptor: HttpInterceptorFn = (req, next) => {
  const token = req.context.get(KIOSK_TOKEN);
  const session = req.context.get(COMMAND_SESSION);
  if (!token) return next(req);
  return next(req.clone({ setHeaders: { 'X-Kiosk-Token': token, ...(session ? { 'X-Command-Session': session } : {}) } }));
};
