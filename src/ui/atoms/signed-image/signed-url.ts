import { InjectionToken } from '@angular/core';

/** Una URL firmada (contrato 29): vence en `expiresAt`; null si no vence (la insignia). */
export type SignedUrl = Readonly<{ url: string; expiresAt: string | null }>;

/**
 * Pide una URL nueva de un archivo por su `fileId` (`GET /files/{fileId}/url`). La app lo provee; `null` si el archivo
 * ya no existe o quien mira no puede verlo.
 */
export type SignedUrlRenewer = (fileId: string) => Promise<SignedUrl | null>;

export const SIGNED_URL_RENEWER = new InjectionToken<SignedUrlRenewer>('SIGNED_URL_RENEWER', {
  factory: () => () => Promise.resolve(null),
});

/** Se renueva un minuto antes de que venza (lo que pide el backend). */
export const SIGNED_URL_MARGIN_MS = 60_000;

/** Ya venció o vence dentro del margen. */
export function signedUrlExpired(expiresAt: string | null | undefined, now = Date.now()): boolean {
  if (!expiresAt) return false;
  const at = Date.parse(expiresAt);
  return Number.isFinite(at) && at - SIGNED_URL_MARGIN_MS <= now;
}
