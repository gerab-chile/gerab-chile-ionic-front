import { HttpErrorResponse } from '@angular/common/http';

/**
 * Códigos estables que el backend envía en `{ statusCode, code, message, details? }`
 * Se reacciona por código, nunca por el texto.
 * Sin código de negocio, el backend deriva uno del status (NOT_FOUND, CONFLICT, VALIDATION_ERROR…).
 */
export const ApiErrorCode = {
  NOT_FOUND: 'NOT_FOUND',
  CONFLICT: 'CONFLICT',
  DUPLICATE_RECORD: 'DUPLICATE_RECORD',
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  CURRENT_PASSWORD_INVALID: 'CURRENT_PASSWORD_INVALID',
} as const;

export type ApiErrorCode = (typeof ApiErrorCode)[keyof typeof ApiErrorCode];

export type ApiError = Readonly<{
  status: number;
  code: string | null;
  message: string;
  details: Record<string, unknown>;
}>;

/** Normaliza cualquier error HTTP al formato del backend. */
export function readApiError(error: unknown): ApiError {
  if (!(error instanceof HttpErrorResponse)) return { status: -1, code: null, message: '', details: {} };
  const body = parseBody(error.error) as { code?: unknown; message?: unknown; details?: unknown };
  const raw = body.message;
  return {
    status: error.status,
    code: typeof body.code === 'string' ? body.code : null,
    message: String(Array.isArray(raw) ? (raw[0] ?? '') : (raw ?? '')),
    details: body.details && typeof body.details === 'object' ? (body.details as Record<string, unknown>) : {},
  };
}

// Las rutas sin cuerpo del cliente generado piden `responseType: 'text'`: su error llega como JSON en texto.
function parseBody(body: unknown): object {
  if (typeof body !== 'string') return body ?? {};
  try {
    return JSON.parse(body) ?? {};
  } catch {
    return {};
  }
}

export function hasApiErrorCode(error: unknown, code: ApiErrorCode | string): boolean {
  return readApiError(error).code === code;
}
