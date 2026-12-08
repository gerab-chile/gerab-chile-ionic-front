import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { OperationsApi } from 'src/app/core/api/operations';
import {
  createMyPositionBatch,
  createMyTrackingPause,
  createMyTrackingResume,
  createMyTrackingTest,
  createMyTrackingTestFinish,
  findAllMyTrackingTests,
  findAllTrackingTests,
  findIncidentResponderCoverage,
  findIncidentResponderPositions,
  findMyTracking,
  findMyTrackingTrail,
  findTenantResponderTrackingSettings,
  updateMyTrackingDevice,
  updateTenantResponderTrackingSettings,
} from 'src/app/core/api/operations/functions';
import { MyTrailResponseDto, PositionsBatchRequestDto, PositionsBatchResponseDto, TrackingDeviceRequestDto, TrackingSettingsRequestDto, TrackingTestPageResponseDto } from 'src/app/core/api/operations/models';
import { withEtag } from 'src/app/core/interceptor';
import { MyTracking, ResponderCoverage, ResponderPositions, TrackingSettings, TrackingTest } from './responder-positions';

/** Posiciones de los voluntarios (contrato 57) con sesión: el celular, el mando y Administración. */
@Injectable({ providedIn: 'root' })
export class ResponderPositionsApi {
  readonly #api = inject(OperationsApi);

  // ---------- El celular ----------
  myTracking(): Observable<MyTracking> {
    return this.#api.invoke(findMyTracking, undefined);
  }

  sendBatch(body: PositionsBatchRequestDto): Observable<PositionsBatchResponseDto> {
    return this.#api.invoke(createMyPositionBatch, { body });
  }

  pause(minutes = 15): Observable<MyTracking> {
    return this.#api.invoke(createMyTrackingPause, { body: { minutes } });
  }

  resume(): Observable<MyTracking> {
    return this.#api.invoke(createMyTrackingResume, undefined);
  }

  device(body: TrackingDeviceRequestDto): Observable<MyTracking> {
    return this.#api.invoke(updateMyTrackingDevice, { body });
  }

  myTrail(minutes = 60): Observable<MyTrailResponseDto> {
    return this.#api.invoke(findMyTrackingTrail, { minutes });
  }

  // ---------- Prueba de terreno ----------
  myTests(): Observable<TrackingTest[]> {
    return this.#api.invoke(findAllMyTrackingTests, undefined);
  }

  startTest(): Observable<TrackingTest> {
    return this.#api.invoke(createMyTrackingTest, { body: { id: crypto.randomUUID() } });
  }

  finishTest(id: string): Observable<TrackingTest> {
    return this.#api.invoke(createMyTrackingTestFinish, { id });
  }

  tests(cursor?: string): Observable<TrackingTestPageResponseDto> {
    return this.#api.invoke(findAllTrackingTests, { limit: 50, ...(cursor ? { cursor } : {}) });
  }

  // ---------- El mando ----------
  positions(incidentId: string, trailMinutes = 60): Observable<ResponderPositions> {
    return this.#api.invoke(findIncidentResponderPositions, { id: incidentId, trailMinutes }, withEtag());
  }

  coverage(incidentId: string): Observable<ResponderCoverage[]> {
    return this.#api.invoke(findIncidentResponderCoverage, { id: incidentId });
  }

  // ---------- Ajustes ----------
  settings(): Observable<TrackingSettings> {
    return this.#api.invoke(findTenantResponderTrackingSettings, undefined);
  }

  saveSettings(body: TrackingSettingsRequestDto): Observable<TrackingSettings> {
    return this.#api.invoke(updateTenantResponderTrackingSettings, { body });
  }
}
