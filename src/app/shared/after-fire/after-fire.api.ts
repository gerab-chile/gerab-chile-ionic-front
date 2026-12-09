import { HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom, Observable } from 'rxjs';
import { OperationsApi } from 'src/app/core/api/operations';
import {
  createIncidentDamage,
  createIncidentDamagePhoto,
  createIncidentDamagePhotoConfirmation,
  createIncidentDamageVoid,
  createIncidentInjury,
  createIncidentWildfireReportClose,
  createIncidentWildfireReportReopen,
  exportIncidentDamages,
  exportIncidentWildfireReport,
  findAllHealthRecords,
  findAllIncidentDamages,
  findAllMyHealthChecks,
  findAllWildfireReports,
  findIncidentHealthSummary,
  findIncidentWildfireReport,
  findMyExposure,
  findTenantWildfireCostSettings,
  updateIncidentDamage,
  updateIncidentWildfireReport,
  updateMyHealthCheck,
  updateTenantWildfireCostSettings,
} from 'src/app/core/api/operations/functions';
import {
  CreateDamageRequestDto,
  HealthAnswerRequestDto,
  OfficerInjuryRequestDto,
  UpdateDamageRequestDto,
  WildfireCostSettingsRequestDto,
  WildfireReportPatchRequestDto,
} from 'src/app/core/api/operations/models';
import { withEtag } from 'src/app/core/interceptor';
import { FilesService } from 'src/app/core/services/files';
import { CsvFile, FleetApi } from 'src/app/modules/dispatch/data-access';
import { Damage, Damages, Exposure, HealthCheck, HealthRecord, HealthSummary, WildfireCostSettings, WildfireReport, WildfireReportRow } from './after-fire';

/** Fotos de un daño: imagen de hasta 10 MB (contrato 56). */
export const DAMAGE_PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const DAMAGE_PHOTO_MAX_BYTES = 10 * 1024 * 1024;

/** Después del incendio (contrato 56) con sesión: el oficial, la central, Informes y el voluntario. */
@Injectable({ providedIn: 'root' })
export class AfterFireApi {
  readonly #api = inject(OperationsApi);
  readonly #fleet = inject(FleetApi);
  readonly #files = inject(FilesService);

  // ---------- Daños ----------
  damages(incidentId: string): Observable<Damages> {
    return this.#api.invoke(findAllIncidentDamages, { id: incidentId }, withEtag());
  }

  createDamage(incidentId: string, body: CreateDamageRequestDto): Observable<Damage> {
    return this.#api.invoke(createIncidentDamage, { id: incidentId, body });
  }

  updateDamage(incidentId: string, damageId: string, body: UpdateDamageRequestDto): Observable<Damage> {
    return this.#api.invoke(updateIncidentDamage, { id: incidentId, damageId, body });
  }

  voidDamage(incidentId: string, damageId: string, reason: string): Observable<Damage> {
    return this.#api.invoke(createIncidentDamageVoid, { id: incidentId, damageId, body: { reason } });
  }

  /** Pide la subida, sube la foto con los encabezados firmados y la confirma. */
  async uploadPhoto(incidentId: string, damageId: string, file: File): Promise<Damage> {
    const upload = await firstValueFrom(this.#api.invoke(createIncidentDamagePhoto, { id: incidentId, damageId, body: { contentType: file.type, sizeBytes: file.size, name: file.name.slice(0, 150) } }));
    await this.#files.put(upload.uploadUrl, upload.uploadHeaders, file);
    return firstValueFrom(this.#api.invoke(createIncidentDamagePhotoConfirmation, { id: incidentId, damageId, fileId: upload.fileId }));
  }

  exportDamages(incidentId: string, fallbackName: string): Observable<CsvFile> {
    return this.#fleet.downloadCsv(exportIncidentDamages.PATH.replace('{id}', encodeURIComponent(incidentId)), new HttpParams(), fallbackName);
  }

  // ---------- Informe ----------
  report(incidentId: string): Observable<WildfireReport> {
    return this.#api.invoke(findIncidentWildfireReport, { id: incidentId }, withEtag());
  }

  saveReport(incidentId: string, body: WildfireReportPatchRequestDto): Observable<WildfireReport> {
    return this.#api.invoke(updateIncidentWildfireReport, { id: incidentId, body });
  }

  closeReport(incidentId: string, version: number): Observable<WildfireReport> {
    return this.#api.invoke(createIncidentWildfireReportClose, { id: incidentId, body: { version } });
  }

  reopenReport(incidentId: string, reason: string): Observable<WildfireReport> {
    return this.#api.invoke(createIncidentWildfireReportReopen, { id: incidentId, body: { reason } });
  }

  exportReport(incidentId: string, fallbackName: string): Observable<CsvFile> {
    return this.#fleet.downloadCsv(exportIncidentWildfireReport.PATH.replace('{id}', encodeURIComponent(incidentId)), new HttpParams(), fallbackName);
  }

  reports(params: { from?: string; to?: string; isDrill?: boolean } = {}): Observable<WildfireReportRow[]> {
    return this.#api.invoke(findAllWildfireReports, params);
  }

  // ---------- Tarifas ----------
  costSettings(): Observable<WildfireCostSettings> {
    return this.#api.invoke(findTenantWildfireCostSettings, undefined);
  }

  saveCostSettings(body: WildfireCostSettingsRequestDto): Observable<WildfireCostSettings> {
    return this.#api.invoke(updateTenantWildfireCostSettings, { body });
  }

  // ---------- Salud ----------
  myHealthChecks(): Observable<HealthCheck[]> {
    return this.#api.invoke(findAllMyHealthChecks, undefined);
  }

  answerHealthCheck(id: string, body: HealthAnswerRequestDto): Observable<HealthCheck> {
    return this.#api.invoke(updateMyHealthCheck, { id, body });
  }

  myExposure(year?: number): Observable<Exposure> {
    return this.#api.invoke(findMyExposure, year ? { year } : {});
  }

  reportInjury(incidentId: string, body: Omit<OfficerInjuryRequestDto, 'id'>): Observable<unknown> {
    return this.#api.invoke(createIncidentInjury, { id: incidentId, body: { id: crypto.randomUUID(), ...body } });
  }

  healthSummary(incidentId: string): Observable<HealthSummary> {
    return this.#api.invoke(findIncidentHealthSummary, { id: incidentId });
  }

  healthRecords(params: { incidentId?: string; firefighterId?: string; year?: number }): Observable<HealthRecord[]> {
    return this.#api.invoke(findAllHealthRecords, params);
  }

}
