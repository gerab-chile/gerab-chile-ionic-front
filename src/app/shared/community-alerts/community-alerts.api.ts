import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { OperationsApi } from 'src/app/core/api/operations';
import {
  createIncidentCommunityAlert,
  createIncidentCommunityAlertEnd,
  createIncidentCommunityAlertSenapredRequest,
  findAllIncidentCommunityAlerts,
  findPublicCommunityAlert,
  findTenantCommunityAlertSettingChanges,
  findTenantCommunityAlertSettings,
  updateIncidentCommunityAlert,
  updateTenantCommunityAlertSettings,
} from 'src/app/core/api/operations/functions';
import { CommunityAlertSettingsRequestDto, CreateCommunityAlertRequestDto, UpdateCommunityAlertRequestDto } from 'src/app/core/api/operations/models';
import { withEtag } from 'src/app/core/interceptor';
import { CommunityAlert, CommunityAlertSettings, CommunityAlertSettingsChange, PublicCommunityAlert } from './community-alerts';

/**
 * Avisos a la comunidad (contrato 72). Sin `providedIn`: se provee en cada componente que lo usa, así en la tablet de
 * mando va con el `OperationsApi` de la ruta (la sesión del oficial).
 */
@Injectable()
export class CommunityAlertsApi {
  readonly #api = inject(OperationsApi);

  list(incidentId: string): Observable<CommunityAlert[]> {
    return this.#api.invoke(findAllIncidentCommunityAlerts, { id: incidentId });
  }

  /** Con un id del equipo: si se reintenta, responde el mismo aviso (200). El token viene solo aquí. */
  create(incidentId: string, body: CreateCommunityAlertRequestDto): Observable<CommunityAlert> {
    return this.#api.invoke(createIncidentCommunityAlert, { id: incidentId, body });
  }

  /** El aviso completo con la `version` leída (`409 STALE_COMMUNITY_ALERT { current }`). */
  update(incidentId: string, alertId: string, body: UpdateCommunityAlertRequestDto): Observable<CommunityAlert> {
    return this.#api.invoke(updateIncidentCommunityAlert, { id: incidentId, alertId, body });
  }

  /** Idempotente. Sin mensaje, el de cierre por defecto del tipo. */
  end(incidentId: string, alertId: string, message?: string): Observable<CommunityAlert> {
    return this.#api.invoke(createIncidentCommunityAlertEnd, { id: incidentId, alertId, body: message ? { message } : {} });
  }

  /** Solo deja la línea en la bitácora: GERAB nunca dispara la alerta oficial. */
  senapredRequest(incidentId: string, alertId: string, id: string): Observable<{ id: string; requestedAt: string }> {
    return this.#api.invoke(createIncidentCommunityAlertSenapredRequest, { id: incidentId, alertId, body: { id } });
  }
}

/** Los destinos del cuerpo (juntas de vecinos, municipio, redes): leen la central, el mando y Administración. */
@Injectable()
export class CommunityAlertSettingsApi {
  readonly #api = inject(OperationsApi);

  get(): Observable<CommunityAlertSettings> {
    return this.#api.invoke(findTenantCommunityAlertSettings, {});
  }

  save(body: CommunityAlertSettingsRequestDto): Observable<CommunityAlertSettings> {
    return this.#api.invoke(updateTenantCommunityAlertSettings, { body });
  }

  /** Los últimos 50 cambios; solo con `tenant-settings:manage`. */
  changes(): Observable<CommunityAlertSettingsChange[]> {
    return this.#api.invoke(findTenantCommunityAlertSettingChanges, {});
  }
}

/**
 * La página pública (`/a/<token>`), sin sesión: el `AuthInterceptor` no le pone `Authorization` (ruta `/public/`).
 * Con ETag: cada refresco sin cambios responde 304. Solo la primera carga lleva `open=1` y cuenta una vista.
 */
@Injectable({ providedIn: 'root' })
export class PublicCommunityAlertApi {
  readonly #api = inject(OperationsApi);

  find(token: string, open: boolean): Observable<PublicCommunityAlert> {
    return this.#api.invoke(findPublicCommunityAlert, { token, ...(open ? { open: '1' } : {}) }, withEtag());
  }
}
