import { HttpContext } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { OperationsApi } from 'src/app/core/api/operations';
import {
  createIncidentRehabEventBatch,
  createIncidentWellbeingOffer,
  createIncidentWellbeingOfferDismissal,
  findAllMyRehabRecords,
  findAllMyWellbeingOffers,
  findAllWellbeingRequests,
  findIncidentResponderHealth,
  findResponderHealthReport,
  findTenantRehabSettingChanges,
  findTenantRehabSettings,
  findTenantWellbeingSettingChanges,
  findTenantWellbeingSettings,
  updateIncidentHighImpact,
  updateMyWellbeingOffer,
  updateTenantRehabSettings,
  updateTenantWellbeingSettings,
  updateWellbeingRequest,
} from 'src/app/core/api/operations/functions';
import { HighImpactReason, RehabSettingsRequestDto, WellbeingRequestStatus, WellbeingResponse, WellbeingSettingsRequestDto } from 'src/app/core/api/operations/models';
import { withEtag } from 'src/app/core/interceptor';
import {
  HighImpact,
  MyRehabRecord,
  MyWellbeingOffer,
  RehabEvent,
  RehabEventResult,
  RehabSettings,
  ResponderHealth,
  ResponderHealthReport,
  ResponderHealthSettingsChange,
  WellbeingOffer,
  WellbeingRequest,
  WellbeingSettings,
} from './responder-health';

/**
 * Salud del bombero (contrato 70). En la tablet de mando se provee de nuevo en la ruta, con su `HttpClient`, y cada
 * envío lleva la sesión del oficial.
 */
@Injectable({ providedIn: 'root' })
export class ResponderHealthApi {
  readonly #api = inject(OperationsApi);

  /** La pestaña «Salud» (con `ETag`): `enabled: false` sin la función en la emergencia. */
  get(incidentId: string): Observable<ResponderHealth> {
    return this.#api.invoke(findIncidentResponderHealth, { id: incidentId }, withEtag());
  }

  /** De 1 a 100 eventos `REHAB_*`, idempotentes por `id`. */
  sendEvents(incidentId: string, events: readonly RehabEvent[], context?: HttpContext): Observable<readonly RehabEventResult[]> {
    return this.#api.invoke(createIncidentRehabEventBatch, { id: incidentId, body: { events: events as never } }, context).pipe(map(({ results }) => results));
  }

  /** Marcar o quitar el alto impacto a mano (`OTHER` pide `text`). */
  setHighImpact(incidentId: string, body: Readonly<{ marked: boolean; reasons: readonly HighImpactReason[]; text?: string | null }>): Observable<HighImpact> {
    return this.#api.invoke(updateIncidentHighImpact, { id: incidentId, body: { marked: body.marked, reasons: [...body.reasons], ...(body.text ? { text: body.text } : {}) } });
  }

  /** 201 al crearla y 200 si ya existía. 422 NOT_HIGH_IMPACT · 409 OFFER_WINDOW_CLOSED { reason }. */
  offer(incidentId: string, id: string = crypto.randomUUID()): Observable<WellbeingOffer> {
    return this.#api.invoke(createIncidentWellbeingOffer, { id: incidentId, body: { id } });
  }

  /** «No por ahora». */
  dismissOffer(incidentId: string): Observable<HighImpact> {
    return this.#api.invoke(createIncidentWellbeingOfferDismissal, { id: incidentId });
  }

  // ---------- El voluntario ----------

  myOffers(): Observable<MyWellbeingOffer[]> {
    return this.#api.invoke(findAllMyWellbeingOffers, {});
  }

  /** Se puede cambiar. 404 OFFER_NOT_FOUND. */
  respond(offerId: string, response: WellbeingResponse): Observable<MyWellbeingOffer> {
    return this.#api.invoke(updateMyWellbeingOffer, { id: offerId, body: { response } });
  }

  myRehabRecords(): Observable<MyRehabRecord[]> {
    return this.#api.invoke(findAllMyRehabRecords, {});
  }

  // ---------- El contacto de apoyo ----------

  /** Cada lectura queda auditada. */
  requests(status?: WellbeingRequestStatus): Observable<WellbeingRequest[]> {
    return this.#api.invoke(findAllWellbeingRequests, status ? { status } : {});
  }

  attend(requestId: string): Observable<WellbeingRequest> {
    return this.#api.invoke(updateWellbeingRequest, { id: requestId, body: { status: 'ATTENDED' } });
  }

  // ---------- Ajustes del cuerpo ----------

  rehabSettings(): Observable<RehabSettings> {
    return this.#api.invoke(findTenantRehabSettings, {});
  }

  /** 409 STALE_REHAB_SETTINGS con lo vigente en `details.current`. */
  saveRehabSettings(body: RehabSettingsRequestDto): Observable<RehabSettings> {
    return this.#api.invoke(updateTenantRehabSettings, { body });
  }

  rehabChanges(): Observable<ResponderHealthSettingsChange[]> {
    return this.#api.invoke(findTenantRehabSettingChanges, {});
  }

  wellbeingSettings(): Observable<WellbeingSettings> {
    return this.#api.invoke(findTenantWellbeingSettings, {});
  }

  /** 409 STALE_WELLBEING_SETTINGS con lo vigente en `details.current`. */
  saveWellbeingSettings(body: WellbeingSettingsRequestDto): Observable<WellbeingSettings> {
    return this.#api.invoke(updateTenantWellbeingSettings, { body });
  }

  wellbeingChanges(): Observable<ResponderHealthSettingsChange[]> {
    return this.#api.invoke(findTenantWellbeingSettingChanges, {});
  }

  // ---------- Indicadores ----------

  report(year: number, companyId?: string | null): Observable<ResponderHealthReport> {
    return this.#api.invoke(findResponderHealthReport, { year, ...(companyId ? { companyId } : {}) });
  }
}
