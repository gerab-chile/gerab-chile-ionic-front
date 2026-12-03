import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { OperationsApi } from 'src/app/core/api/operations';
import {
  createAirAsset,
  createAirAssetRelease,
  createAirDrop,
  createAirDropClear,
  createWaterSource,
  createWaterSourceArchive,
  createWaterSourceRestore,
  createWildfireAlertAcknowledgement,
  findAllWaterSources,
  findAllWildfirePerimeters,
  findIncidentWildfire,
  findWildfireSettings,
  updateAirAsset,
  updateIncidentWildfire,
  updateWaterSource,
  updateWildfireSettings,
} from 'src/app/core/api/operations/functions';
import { CreateAirAssetRequestDto, CreateWaterSourceRequestDto, UpdateAirAssetRequestDto, UpdateWaterSourceRequestDto, UpdateWildfireSettingsRequestDto } from 'src/app/core/api/operations/models';
import { withEtag } from 'src/app/core/interceptor';
import type { MapPoint } from 'src/ui';
import { AirAsset, PerimeterVersion, WaterSource, Wildfire, WildfireSettings } from './wildfire';

/** Modo forestal (contrato 52) con sesión de usuario: la central, el oficial y la tablet de mando. */
@Injectable({ providedIn: 'root' })
export class WildfireApi {
  readonly #api = inject(OperationsApi);

  get(incidentId: string): Observable<Wildfire> {
    return this.#api.invoke(findIncidentWildfire, { id: incidentId }, withEtag());
  }

  /** Lo que elige una persona manda sobre el tipo de emergencia. */
  setMode(incidentId: string, active: boolean, note?: string | null): Observable<Wildfire> {
    return this.#api.invoke(updateIncidentWildfire, { id: incidentId, body: { active, ...(note ? { note } : {}) } });
  }

  acknowledge(incidentId: string, alertId: string): Observable<void> {
    return this.#api.invoke(createWildfireAlertAcknowledgement, { id: incidentId, alertId });
  }

  perimeters(incidentId: string): Observable<PerimeterVersion[]> {
    return this.#api.invoke(findAllWildfirePerimeters, { id: incidentId });
  }

  addAirAsset(incidentId: string, body: Omit<CreateAirAssetRequestDto, 'id'>): Observable<AirAsset> {
    return this.#api.invoke(createAirAsset, { id: incidentId, body: { id: crypto.randomUUID(), ...body } }).pipe(map((r) => r.airAsset));
  }

  updateAirAsset(id: string, body: UpdateAirAssetRequestDto): Observable<AirAsset> {
    return this.#api.invoke(updateAirAsset, { id, body });
  }

  releaseAirAsset(id: string): Observable<AirAsset> {
    return this.#api.invoke(createAirAssetRelease, { id, body: {} });
  }

  /** «Registrar descarga»: crea la zona de no ingreso. */
  drop(incidentId: string, airAssetId: string, point: MapPoint): Observable<unknown> {
    return this.#api.invoke(createAirDrop, { id: incidentId, body: { id: crypto.randomUUID(), airAssetId, point: { type: 'Point', coordinates: [point.lng, point.lat] } } });
  }

  clearDrop(id: string): Observable<void> {
    return this.#api.invoke(createAirDropClear, { id });
  }

  // ---------- Capa permanente del cuerpo y ajustes ----------
  waterSources(includeArchived = false): Observable<WaterSource[]> {
    return this.#api.invoke(findAllWaterSources, includeArchived ? { includeArchived } : {});
  }

  createWaterSource(body: Omit<CreateWaterSourceRequestDto, 'id'>): Observable<WaterSource> {
    return this.#api.invoke(createWaterSource, { body: { id: crypto.randomUUID(), ...body } }).pipe(map((r) => r.waterSource));
  }

  updateWaterSource(id: string, body: UpdateWaterSourceRequestDto): Observable<WaterSource> {
    return this.#api.invoke(updateWaterSource, { id, body });
  }

  archiveWaterSource(id: string, archive: boolean): Observable<WaterSource> {
    return this.#api.invoke(archive ? createWaterSourceArchive : createWaterSourceRestore, { id });
  }

  settings(): Observable<WildfireSettings> {
    return this.#api.invoke(findWildfireSettings, undefined);
  }

  saveSettings(body: UpdateWildfireSettingsRequestDto): Observable<WildfireSettings> {
    return this.#api.invoke(updateWildfireSettings, { body });
  }
}
