import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { OperationsApi } from 'src/app/core/api/operations';
import {
  createIncidentShareLink,
  createIncidentShareLinkRevocation,
  findAllIncidentShareLinks,
  findPublicShareLink,
  updateIncidentShareLink,
} from 'src/app/core/api/operations/functions';
import { withEtag } from 'src/app/core/interceptor';
import { PublicShareLink, ShareLink, ShareLinkExpiresRule } from './share-links';

/**
 * Enlaces para instituciones (contrato 43). Sin `providedIn`: se provee en cada componente que lo usa, así en la tablet
 * de mando va con el `OperationsApi` de la ruta (la sesión del oficial).
 */
@Injectable()
export class ShareLinksApi {
  readonly #api = inject(OperationsApi);

  list(incidentId: string): Observable<ShareLink[]> {
    return this.#api.invoke(findAllIncidentShareLinks, { id: incidentId });
  }

  /** Con un id del equipo: si se reintenta, responde el mismo enlace (200). */
  create(incidentId: string, body: { id: string; audience: string; expires: ShareLinkExpiresRule; note?: string }): Observable<ShareLink> {
    return this.#api.invoke(createIncidentShareLink, { id: incidentId, body });
  }

  /** `null` borra la nota. */
  updateNote(incidentId: string, linkId: string, note: string | null): Observable<ShareLink> {
    return this.#api.invoke(updateIncidentShareLink, { id: incidentId, linkId, body: { note } });
  }

  /** Idempotente. */
  revoke(incidentId: string, linkId: string): Observable<ShareLink> {
    return this.#api.invoke(createIncidentShareLinkRevocation, { id: incidentId, linkId });
  }
}

/**
 * La vista pública (`/s/<token>`), sin sesión: el `AuthInterceptor` no le pone `Authorization` (ruta `/public/`).
 * Con ETag: cada refresco sin cambios responde 304.
 */
@Injectable({ providedIn: 'root' })
export class PublicShareLinkApi {
  readonly #api = inject(OperationsApi);

  find(token: string): Observable<PublicShareLink> {
    return this.#api.invoke(findPublicShareLink, { token }, withEtag());
  }
}
