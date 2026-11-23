import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { OperationsApi } from 'src/app/core/api/operations';
import { createTacticalMark, deleteIncidentWind, deleteTacticalMark, findIncidentTacticalMap, updateIncidentWind, updateTacticalMark } from 'src/app/core/api/operations/functions';
import { withEtag } from 'src/app/core/interceptor';
import { TacticalMap, TacticalMark, TacticalMarkDraft, TacticalWindInput, toGeoJson } from './tactical-map';

/**
 * El mapa táctico con sesión de usuario (contrato 32): la central (`dispatch-center:operate`) y el oficial
 * (`incidents:command`). La lectura va con ETag. Una marca nueva lleva su id: reintentarla no la repite.
 */
@Injectable({ providedIn: 'root' })
export class TacticalMapApi {
  readonly #api = inject(OperationsApi);

  get(incidentId: string): Observable<TacticalMap> {
    return this.#api.invoke(findIncidentTacticalMap, { id: incidentId }, withEtag());
  }

  /** Nueva sin `version`; con ella, edita (`409 STALE_TACTICAL_MARK` si otra persona la cambió antes). */
  save(incidentId: string, draft: TacticalMarkDraft): Observable<TacticalMark> {
    const fields = {
      geometry: toGeoJson(draft.geometry),
      label: draft.label,
      detail: draft.detail,
      floor: draft.floor,
      ...(draft.kind === 'VICTIM' ? { victimStatus: draft.victimStatus } : {}),
      ...(draft.kind === 'SIDES' ? { bearingDegrees: draft.bearingDegrees } : {}),
    };
    if (draft.version === undefined) return this.#api.invoke(createTacticalMark, { id: incidentId, body: { id: draft.id, kind: draft.kind, ...fields } });
    return this.#api.invoke(updateTacticalMark, { id: incidentId, markId: draft.id, body: { version: draft.version, ...fields } });
  }

  remove(incidentId: string, markId: string): Observable<void> {
    return this.#api.invoke(deleteTacticalMark, { id: incidentId, markId });
  }

  wind(incidentId: string, wind: TacticalWindInput | null): Observable<unknown> {
    return wind ? this.#api.invoke(updateIncidentWind, { id: incidentId, body: wind }) : this.#api.invoke(deleteIncidentWind, { id: incidentId });
  }
}
