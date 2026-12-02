import { HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom, map, Observable } from 'rxjs';
import { OperationsApi } from 'src/app/core/api/operations';
import {
  createLearningAssignment,
  createLearningAssignmentCancellation,
  createLearningAssignmentReminder,
  createLearningAttempt,
  createLearningAttemptGrant,
  createLearningAttemptSubmission,
  createLearningQuestion,
  createLearningQuestionArchive,
  createLearningQuestionRestore,
  findLearningAttempt,
  findMyLearningAttempts,
  updateLearningAttempt,
  updateLearningExam,
  updateLearningQuestion,
  updateLearningQuestionOrder,
  createLearningLesson,
  createLearningLessonArchive,
  createLearningLessonRestore,
  createLearningMaterial,
  createLearningMaterialArchive,
  createLearningMaterialDownload,
  createLearningMaterialRestore,
  createLearningMaterialUpload,
  createLearningMaterialVersion,
  createLearningMaterialView,
  createLearningSpaceDraft,
  createLearningSpacePublication,
  exportCompanyLearning,
  findAllLearningSpaces,
  findAllMyLearningCourses,
  findCompanyLearning,
  findLearningAssignments,
  findLearningMaterialVersions,
  findLearningSpace,
  findLearningSpacePreview,
  findMyLearningCourse,
  updateLearningAssignment,
  updateLearningLesson,
  updateLearningLessonOrder,
  updateLearningMaterial,
  updateLearningMaterialOrder,
  updateLearningSpace,
} from 'src/app/core/api/operations/functions';
import {
  CreateLearningAssignmentRequestDto,
  CreateLearningMaterialRequestDto,
  CreateLearningMaterialVersionRequestDto,
  CreateLearningQuestionRequestDto,
  LearningAnswerRequestDto,
  UpdateLearningExamRequestDto,
  UpdateLearningQuestionRequestDto,
  LearningMaterialContentType,
  UpdateLearningLessonRequestDto,
  UpdateLearningMaterialRequestDto,
} from 'src/app/core/api/operations/models';
import { withEtag } from 'src/app/core/interceptor';
import { FilesService } from 'src/app/core/services/files';
import { FleetApi } from 'src/app/modules/dispatch/data-access/fleet.api';
import { CsvFile } from 'src/app/modules/dispatch/data-access/fleet.models';
import { Assignment, Attempt, AttemptSummary, EditorQuestion, ExamSettings, Submission, Audience, CompanyLearning, EditorLesson, EditorMaterial, MaterialVersion, Space, SpaceSummary, StudyCourse, StudyCourseSummary, StudyProgress } from './learning';

/** Estudio de los cursos (contrato 49). Las altas llevan un id del equipo para reintentar sin duplicar. */
@Injectable({ providedIn: 'root' })
export class LearningApi {
  readonly #api = inject(OperationsApi);
  readonly #files = inject(FilesService);
  readonly #fleet = inject(FleetApi);

  // ---------- Voluntario ----------
  courses(search?: string): Observable<StudyCourseSummary[]> {
    return this.#api.invoke(findAllMyLearningCourses, search ? { search } : {}, withEtag()).pipe(map((r) => r.items));
  }

  course(courseId: string): Observable<StudyCourse> {
    return this.#api.invoke(findMyLearningCourse, { id: courseId });
  }

  /** «Visto», con la versión que se abrió. Idempotente. */
  seen(materialId: string, contentVersion?: number): Observable<{ seen: boolean; progress: StudyProgress }> {
    return this.#api.invoke(createLearningMaterialView, { id: materialId, body: contentVersion ? { contentVersion } : {} });
  }

  /** La URL de descarga (5 minutos, con el nombre del archivo). */
  download(materialId: string): Observable<string> {
    return this.#api.invoke(createLearningMaterialDownload, { id: materialId }).pipe(map((r) => r.url));
  }

  /** La URL de vista previa vigente (dura 60 minutos; se renueva sola). */
  previewUrl(file: { url: string | null; urlExpiresAt: string | null; fileId: string } | null): Promise<string | null> {
    return file ? this.#files.freshUrl(file.url, file.urlExpiresAt, file.fileId) : Promise.resolve(null);
  }

  // ---------- Editor (learning:manage) ----------
  spaces(): Observable<SpaceSummary[]> {
    return this.#api.invoke(findAllLearningSpaces, undefined);
  }

  space(courseId: string): Observable<Space> {
    return this.#api.invoke(findLearningSpace, { id: courseId });
  }

  /** Cómo lo ve el voluntario (borrador incluido). */
  preview(courseId: string): Observable<StudyCourse> {
    return this.#api.invoke(findLearningSpacePreview, { id: courseId });
  }

  setAudience(courseId: string, audience: Audience, version: number): Observable<Space> {
    return this.#api.invoke(updateLearningSpace, { id: courseId, body: { audience, version } });
  }

  publish(courseId: string, publish: boolean): Observable<Space> {
    return this.#api.invoke(publish ? createLearningSpacePublication : createLearningSpaceDraft, { id: courseId });
  }

  addLesson(courseId: string, title: string, description?: string | null): Observable<EditorLesson> {
    return this.#api.invoke(createLearningLesson, { id: courseId, body: { id: crypto.randomUUID(), title, ...(description ? { description } : {}) } }).pipe(map((r) => r.lesson));
  }

  updateLesson(id: string, body: UpdateLearningLessonRequestDto): Observable<EditorLesson> {
    return this.#api.invoke(updateLearningLesson, { id, body });
  }

  archiveLesson(id: string, archive: boolean): Observable<EditorLesson> {
    return this.#api.invoke(archive ? createLearningLessonArchive : createLearningLessonRestore, { id });
  }

  orderLessons(courseId: string, lessonIds: readonly string[], version: number): Observable<Space> {
    return this.#api.invoke(updateLearningLessonOrder, { id: courseId, body: { lessonIds: [...lessonIds], version } });
  }

  /** Sube un archivo de material y devuelve su `fileId`. */
  async upload(file: File): Promise<string> {
    const upload = await firstValueFrom(this.#api.invoke(createLearningMaterialUpload, { body: { contentType: file.type as LearningMaterialContentType, sizeBytes: file.size, name: file.name } }));
    await this.#files.put(upload.uploadUrl, upload.uploadHeaders, file);
    return upload.fileId;
  }

  addMaterial(lessonId: string, body: Omit<CreateLearningMaterialRequestDto, 'id'>): Observable<EditorMaterial> {
    return this.#api.invoke(createLearningMaterial, { id: lessonId, body: { id: crypto.randomUUID(), ...body } }).pipe(map((r) => r.material));
  }

  updateMaterial(id: string, body: UpdateLearningMaterialRequestDto): Observable<EditorMaterial> {
    return this.#api.invoke(updateLearningMaterial, { id, body });
  }

  addVersion(id: string, body: CreateLearningMaterialVersionRequestDto): Observable<EditorMaterial> {
    return this.#api.invoke(createLearningMaterialVersion, { id, body });
  }

  versions(id: string): Observable<MaterialVersion[]> {
    return this.#api.invoke(findLearningMaterialVersions, { id });
  }

  archiveMaterial(id: string, archive: boolean): Observable<EditorMaterial> {
    return this.#api.invoke(archive ? createLearningMaterialArchive : createLearningMaterialRestore, { id });
  }

  orderMaterials(lessonId: string, materialIds: readonly string[], version: number): Observable<EditorLesson> {
    return this.#api.invoke(updateLearningMaterialOrder, { id: lessonId, body: { materialIds: [...materialIds], version } });
  }

  // ---------- Asignaciones ----------
  assignments(courseId: string): Observable<Assignment[]> {
    return this.#api.invoke(findLearningAssignments, { id: courseId });
  }

  assign(courseId: string, body: Omit<CreateLearningAssignmentRequestDto, 'id'>): Observable<Assignment> {
    return this.#api.invoke(createLearningAssignment, { id: courseId, body: { id: crypto.randomUUID(), ...body } }).pipe(map((r) => r.assignment));
  }

  setDue(id: string, dueOn: string | null, version: number): Observable<Assignment> {
    return this.#api.invoke(updateLearningAssignment, { id, body: { dueOn, version } });
  }

  cancelAssignment(id: string): Observable<Assignment> {
    return this.#api.invoke(createLearningAssignmentCancellation, { id });
  }

  remind(id: string, target: 'PENDING' | 'NOT_STARTED' = 'PENDING'): Observable<number> {
    return this.#api.invoke(createLearningAssignmentReminder, { id, body: { target } }).pipe(map((r) => r.sent));
  }

  // ---------- Evaluación: voluntario (etapa B) ----------
  /** Empieza un intento; si ya hay uno abierto, devuelve ese. */
  startAttempt(courseId: string): Observable<Attempt> {
    return this.#api.invoke(createLearningAttempt, { id: courseId, body: { id: crypto.randomUUID() } }).pipe(map((r) => r.attempt));
  }

  attempt(id: string): Observable<Attempt> {
    return this.#api.invoke(findLearningAttempt, { id });
  }

  attempts(courseId: string): Observable<AttemptSummary[]> {
    return this.#api.invoke(findMyLearningAttempts, { id: courseId });
  }

  /** Guarda las respuestas de esas preguntas (las demás quedan). */
  saveAnswers(id: string, answers: LearningAnswerRequestDto[]): Observable<Attempt> {
    return this.#api.invoke(updateLearningAttempt, { id, body: { answers } });
  }

  submit(id: string, answers?: LearningAnswerRequestDto[]): Observable<Submission> {
    return this.#api.invoke(createLearningAttemptSubmission, { id, body: answers ? { answers } : {} });
  }

  // ---------- Evaluación: editor ----------
  saveExam(courseId: string, body: UpdateLearningExamRequestDto): Observable<ExamSettings> {
    return this.#api.invoke(updateLearningExam, { id: courseId, body });
  }

  addQuestion(courseId: string, body: Omit<CreateLearningQuestionRequestDto, 'id'>): Observable<EditorQuestion> {
    return this.#api.invoke(createLearningQuestion, { id: courseId, body: { id: crypto.randomUUID(), ...body } }).pipe(map((r) => r.question));
  }

  updateQuestion(id: string, body: UpdateLearningQuestionRequestDto): Observable<EditorQuestion> {
    return this.#api.invoke(updateLearningQuestion, { id, body });
  }

  archiveQuestion(id: string, archive: boolean): Observable<EditorQuestion> {
    return this.#api.invoke(archive ? createLearningQuestionArchive : createLearningQuestionRestore, { id });
  }

  orderQuestions(courseId: string, questionIds: readonly string[], version: number): Observable<ExamSettings> {
    return this.#api.invoke(updateLearningQuestionOrder, { id: courseId, body: { questionIds: [...questionIds], version } });
  }

  /** «Habla con tu oficial»: intentos extra a un voluntario. */
  grantAttempts(courseId: string, firefighterId: string, extra: number, reason: string | null): Observable<number | null> {
    return this.#api.invoke(createLearningAttemptGrant, { id: courseId, body: { id: crypto.randomUUID(), firefighterId, extra, reason } }).pipe(map((r) => r.attemptsLeft));
  }

  // ---------- Compañía (courses:manage) ----------
  company(companyId: string, courseId?: string | null): Observable<CompanyLearning> {
    return this.#api.invoke(findCompanyLearning, { id: companyId, ...(courseId ? { courseId } : {}) }, withEtag());
  }

  exportCompany(companyId: string, courseId: string, fallbackName: string): Observable<CsvFile> {
    return this.#fleet.downloadCsv(exportCompanyLearning.PATH.replace('{id}', encodeURIComponent(companyId)), new HttpParams().set('courseId', courseId), fallbackName);
  }
}

/** Cuenta las páginas de un PDF en el equipo (con pdf.js), para guardarlas con el material. Sin pdf.js o con error: null. */
export async function countPdfPages(file: File): Promise<number | null> {
  if (file.type !== 'application/pdf') return null;
  try {
    const pdfjs = await import('pdfjs-dist');
    pdfjs.GlobalWorkerOptions.workerSrc = `${location.origin}/assets/pdfjs/pdf.worker.min.mjs`;
    const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
    const pages = (await task.promise).numPages;
    await task.destroy();
    return pages;
  } catch {
    return null;
  }
}
