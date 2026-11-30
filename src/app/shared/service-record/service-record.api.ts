import { HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { OperationsApi } from 'src/app/core/api/operations';
import {
  createAcademy,
  createAcademyCancellation,
  createAcademyReopening,
  createAttendanceClaimDecision,
  createAttendancePeriodClosing,
  createAttendancePeriodReopening,
  createAwardGrants,
  createLeaveDecision,
  createMyAttendanceClaim,
  createMyLeave,
  createMyLeaveWithdrawal,
  exportCompanyAttendance,
  findAcademyRoll,
  findAllAcademies,
  findAllAttendancePeriods,
  findAllCompanyAttendanceClaims,
  findAllCompanyLeaves,
  findAllDueAwards,
  findAllFirefighterServiceRecordActs,
  findAllMyServiceRecordActs,
  findCompanyAttendance,
  findFirefighterServiceRecord,
  findMyServiceRecord,
  findTenantAttendanceSettings,
  updateAcademy,
  updateAcademyRoll,
  updateTenantAttendanceSettings,
} from 'src/app/core/api/operations/functions';
import {
  AwardGrantRequestDto,
  CreateAcademyRequestDto,
  MembershipType,
  RollEntryRequestDto,
  UpdateAcademyRequestDto,
  UpdateAttendanceSettingsRequestDto,
} from 'src/app/core/api/operations/models';
import { withEtag } from 'src/app/core/interceptor';
import { FleetApi } from 'src/app/modules/dispatch/data-access/fleet.api';
import { CsvFile } from 'src/app/modules/dispatch/data-access/fleet.models';
import {
  Academy,
  AcademyRoll,
  AttendanceClaim,
  AttendancePeriod,
  AttendanceSettings,
  AttendanceClaimStatus,
  AwardDueEntry,
  ClaimedAttendance,
  CompanyAttendanceRow,
  GrantResult,
  Leave,
  LeaveStatus,
  ServiceActKind,
  ServiceActs,
  ServiceRecord,
} from './service-record';

export type AttendanceFilters = Readonly<{ from: string; to: string; membership?: MembershipType | null; belowTarget?: boolean }>;

/**
 * Hoja de servicios y asistencia (contrato 44). Las acciones llevan un id del equipo para reintentar sin duplicar.
 * El voluntario no tiene sala en vivo: se vuelve a pedir al abrir y después de cada acción.
 */
@Injectable({ providedIn: 'root' })
export class ServiceRecordApi {
  readonly #api = inject(OperationsApi);
  readonly #fleet = inject(FleetApi);

  // ---------- Voluntario ----------
  mine(year?: number): Observable<ServiceRecord> {
    return this.#api.invoke(findMyServiceRecord, year ? { year } : {}, withEtag());
  }

  myActs(year: number, cursor?: string | null): Observable<ServiceActs> {
    return this.#api.invoke(findAllMyServiceRecordActs, { year, limit: 50, ...(cursor ? { cursor } : {}) });
  }

  claim(actKind: ServiceActKind, actId: string, claimed: ClaimedAttendance, reason: string): Observable<AttendanceClaim> {
    return this.#api.invoke(createMyAttendanceClaim, { body: { id: crypto.randomUUID(), actKind, actId, claimed, reason } });
  }

  requestLeave(from: string, to: string, reason: string): Observable<Leave> {
    return this.#api.invoke(createMyLeave, { body: { id: crypto.randomUUID(), from, to, reason } });
  }

  withdrawLeave(id: string): Observable<Leave> {
    return this.#api.invoke(createMyLeaveWithdrawal, { id });
  }

  // ---------- Compañía (attendance:manage) ----------
  firefighter(id: string, year?: number): Observable<ServiceRecord> {
    return this.#api.invoke(findFirefighterServiceRecord, { id, ...(year ? { year } : {}) }, withEtag());
  }

  firefighterActs(id: string, year: number, cursor?: string | null): Observable<ServiceActs> {
    return this.#api.invoke(findAllFirefighterServiceRecordActs, { id, year, limit: 50, ...(cursor ? { cursor } : {}) });
  }

  company(companyId: string, filters: AttendanceFilters): Observable<CompanyAttendanceRow[]> {
    return this.#api.invoke(findCompanyAttendance, { id: companyId, ...this.#query(filters) }, withEtag());
  }

  /** Como archivo: leerlo como texto le quita el BOM y Excel pierde las tildes. */
  exportCompany(companyId: string, filters: AttendanceFilters, fallbackName: string): Observable<CsvFile> {
    let params = new HttpParams();
    for (const [key, value] of Object.entries(this.#query(filters))) if (value !== undefined) params = params.set(key, String(value));
    return this.#fleet.downloadCsv(exportCompanyAttendance.PATH.replace('{id}', encodeURIComponent(companyId)), params, fallbackName);
  }

  leaves(companyId: string, status?: LeaveStatus): Observable<Leave[]> {
    return this.#api.invoke(findAllCompanyLeaves, { id: companyId, ...(status ? { status } : {}) });
  }

  decideLeave(id: string, approved: boolean, note?: string | null): Observable<Leave> {
    return this.#api.invoke(createLeaveDecision, { id, body: { approved, ...(note ? { note } : {}) } });
  }

  claims(companyId: string, status?: AttendanceClaimStatus): Observable<AttendanceClaim[]> {
    return this.#api.invoke(findAllCompanyAttendanceClaims, { id: companyId, ...(status ? { status } : {}) });
  }

  /** `accepted: true` es «Corregir»; `false`, «Mantener». */
  decideClaim(id: string, accepted: boolean, response?: string | null): Observable<AttendanceClaim> {
    return this.#api.invoke(createAttendanceClaimDecision, { id, body: { accepted, ...(response ? { response } : {}) } });
  }

  // ---------- Academias ----------
  academies(from: string, to: string, companyId?: string | null): Observable<Academy[]> {
    return this.#api.invoke(findAllAcademies, { from, to, ...(companyId ? { companyId } : {}) }, withEtag());
  }

  createAcademy(body: CreateAcademyRequestDto): Observable<Academy> {
    return this.#api.invoke(createAcademy, { body });
  }

  updateAcademy(id: string, body: UpdateAcademyRequestDto): Observable<Academy> {
    return this.#api.invoke(updateAcademy, { id, body });
  }

  cancelAcademy(id: string, note: string): Observable<Academy> {
    return this.#api.invoke(createAcademyCancellation, { id, body: { note } });
  }

  roll(id: string): Observable<AcademyRoll> {
    return this.#api.invoke(findAcademyRoll, { id }, withEtag());
  }

  saveRoll(id: string, entries: readonly RollEntryRequestDto[], close = false): Observable<AcademyRoll> {
    return this.#api.invoke(updateAcademyRoll, { id, body: { entries: [...entries], ...(close ? { close: true } : {}) } });
  }

  reopenRoll(id: string): Observable<AcademyRoll> {
    return this.#api.invoke(createAcademyReopening, { id });
  }

  // ---------- Administración (tenant-settings:manage) ----------
  settings(): Observable<AttendanceSettings> {
    return this.#api.invoke(findTenantAttendanceSettings, undefined);
  }

  saveSettings(body: UpdateAttendanceSettingsRequestDto): Observable<AttendanceSettings> {
    return this.#api.invoke(updateTenantAttendanceSettings, { body });
  }

  dueAwards(companyId?: string | null): Observable<AwardDueEntry[]> {
    return this.#api.invoke(findAllDueAwards, companyId ? { companyId } : {});
  }

  grantAwards(grants: readonly AwardGrantRequestDto[]): Observable<GrantResult[]> {
    return this.#api.invoke(createAwardGrants, { body: { grants: [...grants] } });
  }

  periods(): Observable<AttendancePeriod[]> {
    return this.#api.invoke(findAllAttendancePeriods, undefined);
  }

  closePeriod(year: number): Observable<AttendancePeriod> {
    return this.#api.invoke(createAttendancePeriodClosing, { year });
  }

  reopenPeriod(year: number): Observable<AttendancePeriod> {
    return this.#api.invoke(createAttendancePeriodReopening, { year });
  }

  #query(filters: AttendanceFilters) {
    return {
      from: filters.from,
      to: filters.to,
      ...(filters.membership ? { membership: filters.membership } : {}),
      ...(filters.belowTarget ? { belowTarget: 'true' } : {}),
    };
  }
}
