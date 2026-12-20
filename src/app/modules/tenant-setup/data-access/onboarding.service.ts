import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { withEtag } from 'src/app/core/interceptor/etag.interceptor';
import { OperationsApi } from 'src/app/core/api/operations';
import {
  createFirefighterAccessLinks,
  createKioskEnrollmentCode,
  createOnboardingTestAlarm,
  createOnboardingTestAlarmClose,
  createTenantSetupInstallLinkRotation,
  deleteKioskEnrollmentCode,
  deleteSetupStepAssignee,
  findAllFirefighterAccessLinks,
  findAllIncidentTypeTemplates,
  findKioskEnrollmentCode,
  findLatestOnboardingTestAlarm,
  findOnboardingReadiness,
  findOnboardingReport,
  findTenantSetup,
  findTenantSetupInstallLink,
  importIncidentTypeTemplate,
  updateSetupStepAssignee,
} from 'src/app/core/api/operations/functions';
import {
  AccessLinkStatus,
  CodeTemplateResponseDto,
  FirefighterAccessLinkResponseDto,
  InstallLinkResponseDto,
  KioskEnrollmentCodeResponseDto,
  OnboardingReportResponseDto,
  ReadinessResponseDto,
  TemplateImportMode,
  TemplateImportResponseDto,
  TenantSetupResponseDto,
  TenantSetupStep,
  TestAlarmResponseDto,
} from 'src/app/core/api/operations/models';

export type TenantSetup = Readonly<TenantSetupResponseDto>;
export type CodeTemplate = Readonly<CodeTemplateResponseDto>;
export type EnrollmentCode = Readonly<KioskEnrollmentCodeResponseDto>;
export type AccessLink = Readonly<FirefighterAccessLinkResponseDto>;
export type Readiness = Readonly<ReadinessResponseDto>;
export type TestAlarm = Readonly<TestAlarmResponseDto>;
export type InstallLink = Readonly<InstallLinkResponseDto>;
export type OnboardingReport = Readonly<OnboardingReportResponseDto>;

/** Puesta en marcha (T-157, contrato 67): avance completo, plantillas, código de equipos, acceso, prueba e informe. */
@Injectable({ providedIn: 'root' })
export class OnboardingService {
  readonly #api = inject(OperationsApi);

  /** Los nueve pasos con su grupo de la lámina, responsable y permisos; `startedAt` y `completedAt`. */
  setup(): Observable<TenantSetup> {
    return this.#api.invoke(findTenantSetup);
  }
  assign(step: TenantSetupStep, userCode: string): Observable<unknown> {
    return this.#api.invoke(updateSetupStepAssignee, { step, body: { userCode } });
  }
  unassign(step: TenantSetupStep): Observable<void> {
    return this.#api.invoke(deleteSetupStepAssignee, { step });
  }

  // ---------- Claves ----------
  templates(): Observable<CodeTemplate[]> {
    return this.#api.invoke(findAllIncidentTypeTemplates);
  }
  /** `REPLACE` archiva las claves que no se han usado (409 TEMPLATE_REPLACE_NOT_ALLOWED con emergencias reales). */
  applyTemplate(template: string, mode: TemplateImportMode): Observable<TemplateImportResponseDto> {
    return this.#api.invoke(importIncidentTypeTemplate, { body: { template, mode } });
  }

  // ---------- Equipos ----------
  /** El código vigente, o `null` (204) si no hay. */
  enrollmentCode(): Observable<EnrollmentCode | null> {
    return this.#api.invoke(findKioskEnrollmentCode).pipe(map((code) => code ?? null));
  }
  createEnrollmentCode(): Observable<EnrollmentCode> {
    return this.#api.invoke(createKioskEnrollmentCode, { body: {} });
  }
  closeEnrollmentCode(): Observable<void> {
    return this.#api.invoke(deleteKioskEnrollmentCode);
  }

  // ---------- Acceso de los voluntarios ----------
  /** El último enlace de cada voluntario sin cuenta (`url` solo si está activo). */
  accessLinks(status?: AccessLinkStatus): Observable<AccessLink[]> {
    return this.#api.invoke(findAllFirefighterAccessLinks, status ? { status } : {});
  }
  /** Sin ids: todos los activos sin cuenta. Generar otra vez reemplaza el enlace anterior. */
  createAccessLinks(firefighterIds?: string[], sendEmail = false): Observable<AccessLink[]> {
    return this.#api.invoke(createFirefighterAccessLinks, { body: { firefighterIds, sendEmail } });
  }
  installLink(): Observable<InstallLink> {
    return this.#api.invoke(findTenantSetupInstallLink);
  }
  rotateInstallLink(): Observable<InstallLink> {
    return this.#api.invoke(createTenantSetupInstallLinkRotation);
  }

  // ---------- Alarma de prueba ----------
  readiness(): Observable<Readiness> {
    return this.#api.invoke(findOnboardingReadiness, {}, withEtag());
  }
  /** Idempotente por `id`. 409 NOT_READY { items } sin `force`; 409 TEST_ALARM_OPEN si hay una abierta. */
  sendTestAlarm(id: string, force: boolean): Observable<TestAlarm> {
    return this.#api.invoke(createOnboardingTestAlarm, { body: { id, force } });
  }
  closeTestAlarm(id: string): Observable<TestAlarm> {
    return this.#api.invoke(createOnboardingTestAlarmClose, { id });
  }
  /** La última, o `null` (204) si nunca hubo. */
  latestTestAlarm(): Observable<TestAlarm | null> {
    return this.#api.invoke(findLatestOnboardingTestAlarm, {}, withEtag()).pipe(map((alarm) => alarm ?? null));
  }

  report(): Observable<OnboardingReport> {
    return this.#api.invoke(findOnboardingReport);
  }
}
