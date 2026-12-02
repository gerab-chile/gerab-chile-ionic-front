import { ChipVariant } from 'src/ui';
import {
  LearningAnswersReveal as LearningAnswersRevealEnum,
  LearningAssignmentResponseDto,
  LearningAttemptResponseDto,
  LearningAttemptSummaryResponseDto,
  LearningEditorQuestionResponseDto,
  LearningExamBlock as LearningExamBlockEnum,
  LearningExamSettingsResponseDto,
  LearningExamSummaryResponseDto,
  LearningQuestionKind as LearningQuestionKindEnum,
  LearningSubmissionResponseDto,
  LearningAssignmentTarget as LearningAssignmentTargetEnum,
  LearningAudience as LearningAudienceEnum,
  LearningCompanyResponseDto,
  LearningCourseResponseDto,
  LearningCourseSummaryResponseDto,
  LearningEditorLessonResponseDto,
  LearningEditorMaterialResponseDto,
  LearningMaterialResponseDto,
  LearningMaterialVersionResponseDto,
  LearningProgressResponseDto,
  LearningProgressState as LearningProgressStateEnum,
  LearningSpaceResponseDto,
  LearningSpaceStatus as LearningSpaceStatusEnum,
  LearningSpaceSummaryResponseDto,
} from 'src/app/core/api/operations/models';

/** Estudio de los cursos (contrato 49, T-133). Nombres del front sobre los tipos generados. */
export type StudyCourseSummary = Readonly<LearningCourseSummaryResponseDto>;
export type StudyCourse = Readonly<LearningCourseResponseDto>;
export type StudyMaterial = Readonly<LearningMaterialResponseDto>;
export type StudyProgress = Readonly<LearningProgressResponseDto>;
export type Space = Readonly<LearningSpaceResponseDto>;
export type SpaceSummary = Readonly<LearningSpaceSummaryResponseDto>;
export type EditorLesson = Readonly<LearningEditorLessonResponseDto>;
export type EditorMaterial = Readonly<LearningEditorMaterialResponseDto>;
export type MaterialVersion = Readonly<LearningMaterialVersionResponseDto>;
export type Assignment = Readonly<LearningAssignmentResponseDto>;
export type CompanyLearning = Readonly<LearningCompanyResponseDto>;
export type ProgressState = `${LearningProgressStateEnum}`;
export type SpaceStatus = `${LearningSpaceStatusEnum}`;
export type Audience = `${LearningAudienceEnum}`;
export type AssignmentTarget = `${LearningAssignmentTargetEnum}`;
// Etapa B: la evaluación.
export type ExamSummary = Readonly<LearningExamSummaryResponseDto>;
export type ExamSettings = Readonly<LearningExamSettingsResponseDto>;
export type EditorQuestion = Readonly<LearningEditorQuestionResponseDto>;
export type Attempt = Readonly<LearningAttemptResponseDto>;
export type AttemptSummary = Readonly<LearningAttemptSummaryResponseDto>;
export type Submission = Readonly<LearningSubmissionResponseDto>;
export type QuestionKind = `${LearningQuestionKindEnum}`;
export type AnswersReveal = `${LearningAnswersRevealEnum}`;
export type ExamBlock = `${LearningExamBlockEnum}`;
export type AttemptScore = Readonly<{ correct: number; total: number; percent: number; passed: boolean; passPercent: number }>;

export const QUESTION_KINDS: readonly Readonly<{ value: QuestionKind; label: string; hint: string }>[] = [
  { value: 'SINGLE', label: 'Una correcta', hint: 'De 2 a 8 opciones, una correcta.' },
  { value: 'MULTIPLE', label: 'Varias correctas', hint: 'De 2 a 8 opciones, una o más correctas. Hay que marcar todas.' },
  { value: 'TRUE_FALSE', label: 'Verdadero o falso', hint: '«Verdadero» y «Falso», una correcta.' },
];

export const ANSWERS_REVEAL: readonly Readonly<{ value: AnswersReveal; label: string }>[] = [
  { value: 'AFTER_SUBMIT', label: 'Al enviar cada intento' },
  { value: 'WHEN_FINISHED', label: 'Al aprobar o al quedarse sin intentos' },
  { value: 'NEVER', label: 'Nunca' },
];

/** Por qué no se puede rendir todavía. */
export const EXAM_BLOCK_TEXT: Record<ExamBlock, string> = {
  LESSONS_INCOMPLETE: 'Termina todas las lecciones para rendir.',
  NO_ATTEMPTS_LEFT: 'No te quedan intentos. Habla con tu oficial.',
  ALREADY_PASSED: 'Ya aprobaste este curso.',
};

/** «5 preguntas · aprueba con 70 % · 20 minutos · te quedan 2 intentos». */
export function examMeta(exam: ExamSummary): string {
  return [
    `${exam.questions} ${exam.questions === 1 ? 'pregunta' : 'preguntas'}`,
    `aprueba con ${exam.passPercent} %`,
    exam.timeLimitMinutes ? `${exam.timeLimitMinutes} minutos` : 'sin tiempo',
    exam.attemptsLeft === null ? 'intentos sin tope' : `te ${exam.attemptsLeft === 1 ? 'queda 1 intento' : `quedan ${exam.attemptsLeft} intentos`}`,
  ].join(' · ');
}

type Tag = Readonly<{ label: string; icon: string; tone: ChipVariant }>;

/** El estado del estudio: siempre con texto e ícono. */
export const PROGRESS_TAG: Record<ProgressState, Tag> = {
  NOT_STARTED: { label: 'Sin empezar', icon: 'circle-dashed', tone: 'neutral' },
  IN_PROGRESS: { label: 'En curso', icon: 'book-open', tone: 'info' },
  COMPLETED: { label: 'Completo', icon: 'circle-check', tone: 'success' },
  READY_FOR_EXAM: { label: 'Listo para rendir', icon: 'flag', tone: 'warning' },
  PASSED: { label: 'Aprobado', icon: 'award', tone: 'success' },
  FAILED: { label: 'Reprobado', icon: 'x', tone: 'critical' },
};

export const SPACE_STATUS: Record<SpaceStatus, Tag> = {
  NONE: { label: 'Sin contenido', icon: 'circle-dashed', tone: 'neutral' },
  DRAFT: { label: 'Borrador', icon: 'pencil', tone: 'warning' },
  PUBLISHED: { label: 'Publicado', icon: 'circle-check', tone: 'success' },
};

/** Tipos de archivo y tamaños de la etapa A (el backend vuelve a validar). */
export const MATERIAL_TYPES: Readonly<Record<string, number>> = {
  'application/pdf': 25 * 1024 * 1024,
  'image/jpeg': 25 * 1024 * 1024,
  'image/png': 25 * 1024 * 1024,
  'image/webp': 25 * 1024 * 1024,
  'video/mp4': 100 * 1024 * 1024,
};

/** «Actualizado el 3 dic». */
export function updatedText(iso: string | null | undefined): string {
  return iso ? `Actualizado el ${new Date(iso).toLocaleDateString('es-CL', { day: 'numeric', month: 'short' })}` : '';
}

/** «15 dic 2026». */
export function dueText(date: string | null | undefined): string {
  if (!date) return '';
  const [y, m, d] = date.slice(0, 10).split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('es-CL', { day: 'numeric', month: 'short', year: 'numeric' });
}

/** «2,4 MB». */
export function sizeText(bytes: number | null | undefined): string {
  if (!bytes) return '';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(1).replace('.', ',').replace(/,0$/, '')} GB`;
}

/** El ícono del material según su tipo. */
export function materialIcon(m: Pick<StudyMaterial, 'kind' | 'file'>): string {
  if (m.kind === 'LINK') return 'external-link';
  if (m.kind === 'TEXT') return 'file-text';
  const type = m.file?.contentType ?? '';
  if (type.startsWith('image/')) return 'image';
  if (type.startsWith('video/')) return 'play';
  return 'file-text';
}

/** «PDF · 6 páginas · 2,4 MB», «Video · 18 MB», «Enlace», «Texto». */
export function materialMeta(m: Pick<StudyMaterial, 'kind' | 'file'>): string {
  if (m.kind === 'LINK') return 'Enlace';
  if (m.kind === 'TEXT') return 'Texto';
  const type = m.file?.contentType ?? '';
  const kind = type === 'application/pdf' ? 'PDF' : type.startsWith('image/') ? 'Imagen' : type.startsWith('video/') ? 'Video' : 'Archivo';
  return [kind, m.file?.pages ? `${m.file.pages} ${m.file.pages === 1 ? 'página' : 'páginas'}` : '', sizeText(m.file?.sizeBytes)].filter(Boolean).join(' · ');
}

/** Errores del contrato 49 en lenguaje humano. */
export function learningErrorText(code: string | null | undefined, status: number, details?: Readonly<Record<string, unknown>> | null): string {
  switch (code) {
    case 'COURSE_NOT_PUBLISHED':
      return 'Ese curso todavía no se publica.';
    case 'NOT_ASSIGNED':
      return 'Ese curso es solo para quienes lo tienen asignado.';
    case 'DOWNLOAD_NOT_ALLOWED':
      return 'Este material se ve en la app, no se descarga.';
    case 'FIREFIGHTER_NOT_LINKED':
      return 'Tu cuenta aún no está ligada a un voluntario. Pide a tu cuerpo que te invite.';
    case 'FILE_TOO_LARGE': {
      const max = Number(details?.['maxBytes'] ?? 0);
      return `El archivo es muy grande${max ? ` (máximo ${sizeText(max)})` : ''}.`;
    }
    case 'FILE_TYPE_NOT_ALLOWED':
      return 'Ese tipo de archivo no se puede subir. Usa PDF, JPEG, PNG, WEBP o MP4.';
    case 'LEARNING_STORAGE_FULL':
      return 'Se llenó el espacio de material del cuerpo. Archiva material que ya no se use.';
    case 'LEARNING_EMPTY':
      return 'Agrega al menos un material visible antes de publicar.';
    case 'LESSONS_INCOMPLETE':
      return 'Termina todas las lecciones para rendir.';
    case 'NO_ATTEMPTS_LEFT':
      return 'No te quedan intentos. Habla con tu oficial.';
    case 'ALREADY_PASSED':
      return 'Ya aprobaste este curso.';
    case 'EXAM_NOT_AVAILABLE':
      return 'La evaluación no está disponible: necesita al menos una pregunta activa.';
    case 'ATTEMPT_EXPIRED':
      return 'Se acabó el tiempo. Se enviaron tus respuestas.';
    case 'REMINDER_TOO_SOON':
      return 'Ya se recordó hace poco. Se puede de nuevo en 12 horas.';
    case 'STALE_UPDATE':
      return 'Otra persona hizo cambios. Se cargó lo último.';
    case 'ID_CONFLICT':
      return 'Ese registro ya existe con otros datos. Recarga y vuelve a intentar.';
    case 'PERMISSION_DENIED':
    case 'FORBIDDEN':
      return 'No tienes permiso para editar este curso.';
    case 'VALIDATION_ERROR':
      return 'Revisa los datos: falta el título o el enlace no es https.';
  }
  if (status === 0) return 'No hay conexión. Vuelve a intentarlo al recuperarla.';
  if (status === 403) return 'No tienes permiso para hacer esto.';
  if (status === 404) return 'No encontramos ese curso.';
  return 'No se pudo completar. Vuelve a intentarlo.';
}
