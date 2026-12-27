import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { OperationsApi } from 'src/app/core/api/operations';
import {
  createIncidentReplayExport,
  findIncidentReplay,
  findIncidentReplayTracks,
  findTenantReplaySettingChanges,
  findTenantReplaySettings,
  updateIncidentReviewItem,
  updateTenantReplaySettings,
} from 'src/app/core/api/operations/functions';
import { ReplaySettingsRequestDto, ReviewCategory, ReviewItemKind } from 'src/app/core/api/operations/models';
import { withEtag } from 'src/app/core/interceptor';
import { IncidentReplay, IncidentReplayTracks, ReplayExport, ReplaySettings, ReplaySettingsChange } from './replay';

/**
 * La repetición de una emergencia cerrada (T-155 · contrato 71). Las dos lecturas van en paralelo: `replay` es liviana
 * (hitos, bitácora, mapa) y `tracks` trae los recorridos. Sin `names` llegan sin nombres; con `names` cada lectura queda
 * auditada en el backend.
 */
@Injectable({ providedIn: 'root' })
export class IncidentReplayApi {
  readonly #api = inject(OperationsApi);

  replay(incidentId: string, names: boolean): Observable<IncidentReplay> {
    return this.#api.invoke(findIncidentReplay, { id: incidentId, names }, withEtag());
  }

  tracks(incidentId: string, names: boolean): Observable<IncidentReplayTracks> {
    return this.#api.invoke(findIncidentReplayTracks, { id: incidentId, names }, withEtag());
  }

  /** Un comentario en un momento de la repetición es un ítem de la revisión (contrato 39) con `at`. */
  comment(incidentId: string, itemId: string, body: Readonly<{ kind: ReviewItemKind; category: ReviewCategory; text: string; at: string }>) {
    return this.#api.invoke(updateIncidentReviewItem, { id: incidentId, itemId, body });
  }

  /** Registra la exportación (idempotente por `id`) y entrega el número y la huella que van al pie. */
  export(incidentId: string, id: string, names: boolean): Observable<ReplayExport> {
    return this.#api.invoke(createIncidentReplayExport, { id: incidentId, body: { id, names } });
  }

  settings(): Observable<ReplaySettings> {
    return this.#api.invoke(findTenantReplaySettings, {});
  }

  saveSettings(body: ReplaySettingsRequestDto): Observable<ReplaySettings> {
    return this.#api.invoke(updateTenantReplaySettings, { body });
  }

  changes(): Observable<ReplaySettingsChange[]> {
    return this.#api.invoke(findTenantReplaySettingChanges, {});
  }
}
