import { HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom, map, Observable } from 'rxjs';
import { OperationsApi } from 'src/app/core/api/operations';
import {
  createCourse,
  createCourseArchive,
  createCourseCertificateUpload,
  createCourseCertifications,
  createCourseRestore,
  createFirefighterCourse,
  createFirefighterCourseReview,
  createFirefighterCourseVoid,
  createMyCourse,
  createMyCourseWithdrawal,
  exportCompanyCourses,
  findAllCourses,
  findAllMyCourses,
  findCompanyCourses,
  findCompanyPendingCourses,
  findCourseSettings,
  findFirefighterCourses,
  updateCourse,
  updateCourseSettings,
} from 'src/app/core/api/operations/functions';
import {
  BatchResultResponseDto,
  CourseCertificateContentType,
  CreateCertificationRequestDto,
  CreateCourseRequestDto,
  UpdateCourseRequestDto,
  UpdateCourseSettingsRequestDto,
} from 'src/app/core/api/operations/models';
import { withEtag } from 'src/app/core/interceptor';
import { FilesService } from 'src/app/core/services/files';
import { FleetApi } from 'src/app/modules/dispatch/data-access/fleet.api';
import { CsvFile } from 'src/app/modules/dispatch/data-access/fleet.models';
import { Certification, CompanyCourses, Course, CourseSettings, PendingCertification, PersonCourses } from './courses';

/** Cursos y certificaciones (contrato 48). Las altas llevan un id del equipo para reintentar sin duplicar. */
@Injectable({ providedIn: 'root' })
export class CoursesApi {
  readonly #api = inject(OperationsApi);
  readonly #files = inject(FilesService);
  readonly #fleet = inject(FleetApi);

  // ---------- Voluntario ----------
  mine(): Observable<PersonCourses> {
    return this.#api.invoke(findAllMyCourses, undefined, withEtag());
  }

  addMine(body: Omit<CreateCertificationRequestDto, 'id'>): Observable<Certification> {
    return this.#api.invoke(createMyCourse, { body: { id: crypto.randomUUID(), ...body } }).pipe(map((r) => r.certification));
  }

  withdraw(id: string): Observable<Certification> {
    return this.#api.invoke(createMyCourseWithdrawal, { id });
  }

  /** Sube el certificado y devuelve su `fileId`. */
  async upload(file: File): Promise<string> {
    const upload = await firstValueFrom(this.#api.invoke(createCourseCertificateUpload, { body: { contentType: file.type as CourseCertificateContentType, sizeBytes: file.size, name: file.name } }));
    await this.#files.put(upload.uploadUrl, upload.uploadHeaders, file);
    return upload.fileId;
  }

  /** La URL firmada vigente del certificado (dura 10 minutos). */
  fileUrl(c: Pick<Certification, 'file'>): Promise<string | null> {
    return c.file ? this.#files.freshUrl(c.file.url, c.file.urlExpiresAt, c.file.fileId) : Promise.resolve(null);
  }

  // ---------- Oficial (courses:manage) ----------
  ofFirefighter(id: string, includeVoided = false): Observable<PersonCourses> {
    return this.#api.invoke(findFirefighterCourses, { id, ...(includeVoided ? { includeVoided } : {}) }, withEtag());
  }

  addFor(firefighterId: string, body: Omit<CreateCertificationRequestDto, 'id'>): Observable<Certification> {
    return this.#api.invoke(createFirefighterCourse, { id: firefighterId, body: { id: crypto.randomUUID(), ...body } }).pipe(map((r) => r.certification));
  }

  review(id: string, decision: 'VALIDATE' | 'REJECT', reason?: string | null): Observable<Certification> {
    return this.#api.invoke(createFirefighterCourseReview, { id, body: { decision, ...(reason ? { reason } : {}) } });
  }

  void(id: string, reason: string): Observable<Certification> {
    return this.#api.invoke(createFirefighterCourseVoid, { id, body: { reason } });
  }

  batch(courseId: string, passedOn: string, firefighterIds: readonly string[], expiresOn?: string | null): Observable<BatchResultResponseDto> {
    return this.#api.invoke(createCourseCertifications, {
      id: courseId,
      body: { passedOn, ...(expiresOn ? { expiresOn } : {}), items: firefighterIds.map((firefighterId) => ({ id: crypto.randomUUID(), firefighterId })) },
    });
  }

  company(companyId: string, onlyAlerts = false, courseIds: readonly string[] = []): Observable<CompanyCourses> {
    return this.#api.invoke(findCompanyCourses, { id: companyId, ...(onlyAlerts ? { onlyAlerts } : {}), ...(courseIds.length ? { courseIds: [...courseIds] } : {}) }, withEtag());
  }

  pending(companyId: string): Observable<PendingCertification[]> {
    return this.#api.invoke(findCompanyPendingCourses, { id: companyId }, withEtag());
  }

  /** Como archivo: leerlo como texto le quita el BOM y Excel pierde las tildes. */
  exportCompany(companyId: string, onlyAlerts: boolean, fallbackName: string): Observable<CsvFile> {
    const params = onlyAlerts ? new HttpParams().set('onlyAlerts', 'true') : new HttpParams();
    return this.#fleet.downloadCsv(exportCompanyCourses.PATH.replace('{id}', encodeURIComponent(companyId)), params, fallbackName);
  }

  // ---------- Catálogo y ajustes (tenant-settings:manage) ----------
  catalog(includeArchived = false): Observable<Course[]> {
    return this.#api.invoke(findAllCourses, includeArchived ? { includeArchived } : {});
  }

  createCourse(body: Omit<CreateCourseRequestDto, 'id'>): Observable<Course> {
    return this.#api.invoke(createCourse, { body: { id: crypto.randomUUID(), ...body } }).pipe(map((r) => r.course));
  }

  updateCourse(id: string, body: UpdateCourseRequestDto): Observable<Course> {
    return this.#api.invoke(updateCourse, { id, body });
  }

  archive(id: string, archive: boolean): Observable<Course> {
    return this.#api.invoke(archive ? createCourseArchive : createCourseRestore, { id });
  }

  settings(): Observable<CourseSettings> {
    return this.#api.invoke(findCourseSettings, undefined);
  }

  saveSettings(body: UpdateCourseSettingsRequestDto): Observable<CourseSettings> {
    return this.#api.invoke(updateCourseSettings, { body });
  }
}
