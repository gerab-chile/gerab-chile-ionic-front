import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { OperationsApi } from 'src/app/core/api/operations';
import { findFileUrl } from 'src/app/core/api/operations/functions';
import { SignedUrl, signedUrlExpired } from 'src/ui';

/**
 * Archivos privados (contrato 29). Cada URL firmada vence (10 minutos; la foto de perfil, 12 horas): se renueva con
 * `GET /files/{fileId}/url`. Se guarda la última por `fileId`, para que varias imágenes del mismo archivo pidan una
 * sola, y se comparte el pedido en curso. `null`: el archivo ya no existe o quien mira no puede verlo (404).
 */
@Injectable({ providedIn: 'root' })
export class FilesService {
  readonly #api = inject(OperationsApi);
  readonly #urls = new Map<string, SignedUrl>();
  readonly #inFlight = new Map<string, Promise<SignedUrl | null>>();

  renew(fileId: string): Promise<SignedUrl | null> {
    const known = this.#urls.get(fileId);
    if (known && !signedUrlExpired(known.expiresAt)) return Promise.resolve(known);
    const pending = this.#inFlight.get(fileId);
    if (pending) return pending;
    const request = firstValueFrom(this.#api.invoke(findFileUrl, { fileId }))
      .then((fresh) => {
        this.#urls.set(fileId, fresh);
        return fresh as SignedUrl;
      })
      .catch(() => {
        this.#urls.delete(fileId);
        return null;
      })
      .finally(() => this.#inFlight.delete(fileId));
    this.#inFlight.set(fileId, request);
    return request;
  }

  /** La URL que ya trae la respuesta, si sigue vigente; si no, una nueva. Para abrir un PDF o un documento al toque. */
  async freshUrl(url: string | null | undefined, expiresAt: string | null | undefined, fileId: string | null | undefined): Promise<string | null> {
    if (url && !signedUrlExpired(expiresAt)) return url;
    if (!fileId) return url ?? null;
    return (await this.renew(fileId))?.url ?? null;
  }

  /** Sube el archivo a la URL prefirmada con exactamente los encabezados que pide (son parte de la firma). */
  async put(uploadUrl: string, headers: Readonly<Record<string, string>>, file: Blob): Promise<void> {
    const response = await fetch(uploadUrl, { method: 'PUT', body: file, headers: { ...headers } });
    if (!response.ok) throw new Error(`UPLOAD_FAILED ${response.status}`);
  }
}
