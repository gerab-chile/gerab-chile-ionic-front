import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { OperationsApi } from 'src/app/core/api/operations';
import { createIncidentCrewForecastDecision, findIncidentCrewForecast, findTenantCrewForecastSettings, updateTenantCrewForecastSettings } from 'src/app/core/api/operations/functions';
import { CrewForecastDecisionRequestDto, CrewForecastDecisionResponseDto, CrewForecastSettingsRequestDto } from 'src/app/core/api/operations/models';
import { withEtag } from 'src/app/core/interceptor';
import { CrewForecast, CrewForecastSettings } from './crew-forecast';

/** Dotación prevista (contrato 66): la central, el oficial y la tablet de mando, y Administración. */
@Injectable({ providedIn: 'root' })
export class CrewForecastApi {
  readonly #api = inject(OperationsApi);

  forecast(incidentId: string): Observable<CrewForecast> {
    return this.#api.invoke(findIncidentCrewForecast, { id: incidentId }, withEtag());
  }

  /** «Despachar» o «Descartar» el reemplazo (idempotente por `id` y `dispatchId`; la respuesta trae la previsión). */
  decide(incidentId: string, suggestionId: string, body: CrewForecastDecisionRequestDto): Observable<Readonly<CrewForecastDecisionResponseDto>> {
    return this.#api.invoke(createIncidentCrewForecastDecision, { id: incidentId, suggestionId, body });
  }

  settings(): Observable<CrewForecastSettings> {
    return this.#api.invoke(findTenantCrewForecastSettings, undefined);
  }

  saveSettings(body: CrewForecastSettingsRequestDto): Observable<CrewForecastSettings> {
    return this.#api.invoke(updateTenantCrewForecastSettings, { body });
  }
}
