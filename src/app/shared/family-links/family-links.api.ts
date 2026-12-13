import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { OperationsApi } from 'src/app/core/api/operations';
import {
  createIncidentFamilyLink,
  createIncidentFamilyLinkRevocation,
  findIncidentFamilyLinks,
  findPublicFamilyLink,
  updateIncidentFamilyLink,
  updateIncidentSearchFamilyMessage,
} from 'src/app/core/api/operations/functions';
import { FamilyMessageResponseDto, UpdateFamilyLinkRequestDto } from 'src/app/core/api/operations/models';
import { withEtag } from 'src/app/core/interceptor';
import { FamilyLink, PublicFamilyLink } from './family-links';

/** Enlaces para la familia de una búsqueda (contrato 62). Se provee en el componente que lo usa, como el del 43. */
@Injectable()
export class FamilyLinksApi {
  readonly #api = inject(OperationsApi);

  list(incidentId: string): Observable<FamilyLink[]> {
    return this.#api.invoke(findIncidentFamilyLinks, { id: incidentId });
  }

  /** Idempotente por `id`: si se reintenta, responde el mismo enlace. */
  create(incidentId: string, body: { id: string; label: string | null; contactPhone: string; showName: boolean }): Observable<FamilyLink> {
    return this.#api.invoke(createIncidentFamilyLink, { id: incidentId, body });
  }

  update(incidentId: string, linkId: string, body: UpdateFamilyLinkRequestDto): Observable<FamilyLink> {
    return this.#api.invoke(updateIncidentFamilyLink, { id: incidentId, linkId, body });
  }

  /** Idempotente. */
  revoke(incidentId: string, linkId: string): Observable<FamilyLink> {
    return this.#api.invoke(createIncidentFamilyLinkRevocation, { id: incidentId, linkId });
  }

  /** Uno para todos los enlaces; `null` lo borra. */
  setMessage(incidentId: string, message: string | null): Observable<FamilyMessageResponseDto> {
    return this.#api.invoke(updateIncidentSearchFamilyMessage, { id: incidentId, body: { message } });
  }
}

/** La página pública (`/f/<token>`), sin sesión (ruta `/public/`), con ETag. */
@Injectable({ providedIn: 'root' })
export class PublicFamilyLinkApi {
  readonly #api = inject(OperationsApi);

  find(token: string): Observable<PublicFamilyLink> {
    return this.#api.invoke(findPublicFamilyLink, { token }, withEtag());
  }
}
