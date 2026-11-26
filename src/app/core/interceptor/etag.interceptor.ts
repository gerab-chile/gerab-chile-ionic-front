import { HttpContext, HttpContextToken, HttpErrorResponse, HttpInterceptorFn, HttpResponse } from '@angular/common/http';
import { catchError, of, tap, throwError } from 'rxjs';
import { COMMAND_SESSION } from './kiosk.interceptor';

/** Marca un GET para consultarlo con ETag: `invoke(fn, params, withEtag())`. */
export const USE_ETAG = new HttpContextToken<boolean>(() => false);

export function withEtag(): HttpContext {
  return new HttpContext().set(USE_ETAG, true);
}

const MAX_ENTRIES = 50;
// Última respuesta por URL (con su query). Solo en memoria: se pierde al recargar la página.
const cache = new Map<string, { etag: string; response: HttpResponse<unknown> }>();

/**
 * Consultas repetidas más livianas (contrato 07): manda `If-None-Match` con el último ETag y, si el backend responde
 * 304 (nada cambió), entrega la respuesta anterior. El backend responde `Cache-Control: no-store`, así que esto lo
 * hace el front y no el navegador. Solo actúa en los GET marcados con `withEtag()`.
 */
export const EtagInterceptor: HttpInterceptorFn = (req, next) => {
  if (req.method !== 'GET' || !req.context.get(USE_ETAG)) return next(req);
  // En la tablet de mando, cada oficial tiene su propia respuesta (`me`): la sesión va en la clave.
  const key = `${req.urlWithParams}|${req.context.get(COMMAND_SESSION) ?? ''}`;
  const cached = cache.get(key);
  const request = cached ? req.clone({ setHeaders: { 'If-None-Match': cached.etag } }) : req;

  return next(request).pipe(
    tap((event) => {
      if (!(event instanceof HttpResponse)) return;
      const etag = event.headers.get('ETag');
      if (!etag) return;
      cache.delete(key);
      cache.set(key, { etag, response: event });
      if (cache.size > MAX_ENTRIES) cache.delete(cache.keys().next().value!);
    }),
    catchError((error: unknown) => {
      if (error instanceof HttpErrorResponse && error.status === 304 && cached) return of(cached.response.clone());
      return throwError(() => error);
    }),
  );
};
