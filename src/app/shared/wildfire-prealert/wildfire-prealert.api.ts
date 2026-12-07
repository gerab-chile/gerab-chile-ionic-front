import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { OperationsApi } from 'src/app/core/api/operations';
import {
  createInterfaceZone,
  createInterfaceZoneFile,
  createInterfaceZoneFileConfirmation,
  createInterfaceZoneRestoration,
  createWildfireAvailabilityRequest,
  createWildfireHotspotAlertConafNotice,
  createWildfireHotspotAlertDismissal,
  createWildfireHotspotAlertIncidentLink,
  createWildfirePreventiveGuard,
  createWildfirePreventiveGuardActivation,
  createWildfirePreventiveGuardDismissal,
  deleteInterfaceZone,
  findAllInterfaceZones,
  findAllMyWildfireAvailabilityRequests,
  findAllWildfireAvailabilityRequests,
  findAllWildfireHotspotAlerts,
  findAllWildfireHotspots,
  findAllWildfirePreventiveGuards,
  findInterfaceZone,
  findTenantWildfirePrealertSettings,
  findWildfireHotspotAlert,
  findWildfirePrealertRisk,
  updateInterfaceZone,
  updateMyWildfireAvailabilityRequest,
  updateTenantWildfirePrealertSettings,
} from 'src/app/core/api/operations/functions';
import {
  AvailabilityAnswer,
  CreateInterfaceZoneRequestDto,
  GuardCompanyRequestDto,
  HotspotDismissReason,
  PrealertSettingsRequestDto,
  UpdateInterfaceZoneRequestDto,
  ZoneFileUploadResponseDto,
} from 'src/app/core/api/operations/models';
import { withEtag } from 'src/app/core/interceptor';
import {
  AvailabilityRequest,
  Hotspot,
  HotspotAlert,
  HotspotAlerts,
  InterfaceZone,
  InterfaceZoneSummary,
  MyAvailabilityRequest,
  PrealertSettings,
  PreventiveGuard,
  Risk,
} from './wildfire-prealert';

/** Prealerta forestal y zonas de interfaz (contrato 55) con sesión de usuario. */
@Injectable({ providedIn: 'root' })
export class WildfirePrealertApi {
  readonly #api = inject(OperationsApi);

  // ---------- Ajustes ----------
  settings(): Observable<PrealertSettings> {
    return this.#api.invoke(findTenantWildfirePrealertSettings, undefined);
  }

  saveSettings(body: PrealertSettingsRequestDto): Observable<PrealertSettings> {
    return this.#api.invoke(updateTenantWildfirePrealertSettings, { body });
  }

  // ---------- Riesgo, guardia y disponibilidad ----------
  risk(): Observable<Risk> {
    return this.#api.invoke(findWildfirePrealertRisk, undefined, withEtag());
  }

  guards(from: string, to: string): Observable<PreventiveGuard[]> {
    return this.#api.invoke(findAllWildfirePreventiveGuards, { from, to });
  }

  activateGuard(guard: PreventiveGuard, companies: GuardCompanyRequestDto[], from = guard.from, to = guard.to): Observable<PreventiveGuard> {
    return this.#api.invoke(createWildfirePreventiveGuardActivation, { id: guard.id, body: { from, to, companies, version: guard.version } });
  }

  dismissGuard(id: string, reason?: string | null): Observable<PreventiveGuard> {
    return this.#api.invoke(createWildfirePreventiveGuardDismissal, { id, body: reason ? { reason } : {} });
  }

  createGuard(date: string, from: string, to: string, companies: GuardCompanyRequestDto[]): Observable<PreventiveGuard> {
    return this.#api.invoke(createWildfirePreventiveGuard, { body: { id: crypto.randomUUID(), date, from, to, companies } });
  }

  availabilityRequests(date: string): Observable<AvailabilityRequest[]> {
    return this.#api.invoke(findAllWildfireAvailabilityRequests, { date });
  }

  requestAvailability(body: { date: string; from: string; to: string; companyId: string; guardId?: string | null }): Observable<AvailabilityRequest> {
    return this.#api.invoke(createWildfireAvailabilityRequest, { body: { id: crypto.randomUUID(), ...body } });
  }

  myRequests(): Observable<MyAvailabilityRequest[]> {
    return this.#api.invoke(findAllMyWildfireAvailabilityRequests, undefined);
  }

  answer(id: string, answer: AvailabilityAnswer): Observable<MyAvailabilityRequest> {
    return this.#api.invoke(updateMyWildfireAvailabilityRequest, { id, body: { answer } });
  }

  // ---------- Focos de calor ----------
  hotspotAlerts(status: 'OPEN' | 'ALL' = 'OPEN', since?: string): Observable<HotspotAlerts> {
    return this.#api.invoke(findAllWildfireHotspotAlerts, { status, ...(since ? { since } : {}) });
  }

  hotspotAlert(id: string): Observable<HotspotAlert> {
    return this.#api.invoke(findWildfireHotspotAlert, { id });
  }

  hotspots(hours = 24): Observable<Hotspot[]> {
    return this.#api.invoke(findAllWildfireHotspots, { hours });
  }

  dismissHotspot(id: string, reason: HotspotDismissReason, text?: string | null): Observable<HotspotAlert> {
    return this.#api.invoke(createWildfireHotspotAlertDismissal, { id, body: { reason, ...(text ? { text } : {}) } });
  }

  conafNotice(id: string): Observable<HotspotAlert> {
    return this.#api.invoke(createWildfireHotspotAlertConafNotice, { id });
  }

  linkHotspot(id: string, incidentId: string): Observable<HotspotAlert> {
    return this.#api.invoke(createWildfireHotspotAlertIncidentLink, { id, body: { incidentId } });
  }

  // ---------- Zonas de interfaz ----------
  zones(options: { near?: string; radiusM?: number; archived?: boolean } = {}): Observable<InterfaceZoneSummary[]> {
    return this.#api.invoke(findAllInterfaceZones, options, withEtag());
  }

  zone(id: string): Observable<InterfaceZone> {
    return this.#api.invoke(findInterfaceZone, { id });
  }

  createZone(body: Omit<CreateInterfaceZoneRequestDto, 'id'>): Observable<InterfaceZone> {
    return this.#api.invoke(createInterfaceZone, { body: { id: crypto.randomUUID(), ...body } });
  }

  updateZone(id: string, body: UpdateInterfaceZoneRequestDto): Observable<InterfaceZone> {
    return this.#api.invoke(updateInterfaceZone, { id, body });
  }

  archiveZone(id: string, archive: boolean): Observable<InterfaceZone> {
    return archive ? this.#api.invoke(deleteInterfaceZone, { id }) : this.#api.invoke(createInterfaceZoneRestoration, { id });
  }

  startZoneFile(zoneId: string, file: { name: string; contentType: string; sizeBytes: number }): Observable<ZoneFileUploadResponseDto> {
    return this.#api.invoke(createInterfaceZoneFile, { id: zoneId, body: { id: crypto.randomUUID(), ...file } });
  }

  confirmZoneFile(zoneId: string, fileId: string): Observable<InterfaceZone> {
    return this.#api.invoke(createInterfaceZoneFileConfirmation, { id: zoneId, fileId });
  }
}
