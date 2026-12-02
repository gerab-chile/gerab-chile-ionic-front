import { ChipVariant } from 'src/ui';
import {
  CertificationResponseDto,
  CompanyCoursesResponseDto,
  CourseCategory as CourseCategoryEnum,
  CourseCellStatus as CourseCellStatusEnum,
  CourseInstitution as CourseInstitutionEnum,
  CourseRequiredFor as CourseRequiredForEnum,
  CourseResponseDto,
  CourseSettingsResponseDto,
  CourseStatus as CourseStatusEnum,
  CourseValidation as CourseValidationEnum,
  MissingCourseResponseDto,
  PendingCertificationResponseDto,
  PersonCoursesResponseDto,
} from 'src/app/core/api/operations/models';

/** Cursos y certificaciones (contrato 48). Nombres del front sobre los tipos generados. */
export type Course = Readonly<CourseResponseDto>;
export type Certification = Readonly<CertificationResponseDto>;
export type PendingCertification = Readonly<PendingCertificationResponseDto>;
export type PersonCourses = Readonly<PersonCoursesResponseDto>;
export type MissingCourse = Readonly<MissingCourseResponseDto>;
export type CompanyCourses = Readonly<CompanyCoursesResponseDto>;
export type CourseSettings = Readonly<CourseSettingsResponseDto>;
export type CourseStatus = `${CourseStatusEnum}`;
export type CourseCellStatus = `${CourseCellStatusEnum}`;
export type CourseValidation = `${CourseValidationEnum}`;
export type CourseCategory = `${CourseCategoryEnum}`;
export type CourseInstitution = `${CourseInstitutionEnum}`;
export type CourseRequiredFor = `${CourseRequiredForEnum}`;

type Tag = Readonly<{ label: string; icon: string; tone: ChipVariant }>;

export const COURSE_CATEGORIES: readonly { value: CourseCategory; label: string }[] = [
  { value: 'OPERATIONAL', label: 'Operativo' },
  { value: 'SPECIALTY', label: 'Especialidad' },
  { value: 'DRIVING', label: 'Conducción' },
  { value: 'COMMAND', label: 'Mando' },
  { value: 'ADMINISTRATIVE', label: 'Administrativo' },
  { value: 'OTHER', label: 'Otro' },
];
export const CATEGORY_LABEL = Object.fromEntries(COURSE_CATEGORIES.map((c) => [c.value, c.label])) as Record<CourseCategory, string>;

export const INSTITUTIONS: readonly { value: CourseInstitution; label: string }[] = [
  { value: 'ANB', label: 'Academia Nacional de Bomberos' },
  { value: 'TENANT', label: 'El cuerpo' },
  { value: 'OTHER', label: 'Otra institución' },
];

export const REQUIRED_FOR: readonly { value: CourseRequiredFor; label: string }[] = [
  { value: 'NONE', label: 'No se exige' },
  { value: 'ALL_ACTIVE', label: 'Todos los activos' },
  { value: 'ROLES', label: 'Algunos cargos' },
];

/** El estado de un curso o de una celda de la tabla: siempre con texto e ícono. */
export const STATUS_TAG: Record<CourseCellStatus, Tag> = {
  VALID: { label: 'Vigente', icon: 'circle-check', tone: 'success' },
  EXPIRING: { label: 'Por vencer', icon: 'hourglass', tone: 'warning' },
  EXPIRED: { label: 'Vencido', icon: 'triangle-alert', tone: 'critical' },
  NO_EXPIRY: { label: 'Sin vencimiento', icon: 'circle-check', tone: 'success' },
  MISSING: { label: 'Falta', icon: 'circle-alert', tone: 'critical' },
  NOT_REQUIRED: { label: '—', icon: 'minus', tone: 'neutral' },
};

export const VALIDATION_TAG: Record<CourseValidation, Tag> = {
  PENDING: { label: 'Por validar', icon: 'hourglass', tone: 'info' },
  VALIDATED: { label: 'Validado', icon: 'circle-check', tone: 'success' },
  REJECTED: { label: 'Rechazado', icon: 'x', tone: 'critical' },
};

/** El nombre del curso: el del catálogo o el libre. */
export function courseName(c: Pick<Certification, 'course' | 'freeName'>): string {
  return c.course?.name ?? c.freeName ?? 'Curso';
}

/** «ANB», «El cuerpo» o el nombre de la institución. */
export function institutionText(c: Pick<Certification, 'course' | 'freeInstitution'>): string {
  if (c.course) return c.course.institution === 'ANB' ? 'ANB' : c.course.institution === 'TENANT' ? 'El cuerpo' : (c.course.institutionName ?? 'Otra institución');
  return c.freeInstitution ?? '';
}

/** «13 dic 2026». */
export function dayText(date: string | null | undefined): string {
  if (!date) return '';
  const [y, m, d] = date.slice(0, 10).split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('es-CL', { day: 'numeric', month: 'short', year: 'numeric' });
}

/** «Vence en 45 días», «Vence hoy», «Vencido hace 3 meses» o «Sin vencimiento». */
export function expiryText(c: Pick<Certification, 'status' | 'daysToExpire' | 'expiresOn'>): string {
  if (c.status === 'NO_EXPIRY' || !c.expiresOn) return 'Sin vencimiento';
  const days = c.daysToExpire ?? 0;
  if (days > 0) return days > 90 ? `Vence el ${dayText(c.expiresOn)}` : `Vence en ${days} ${days === 1 ? 'día' : 'días'}`;
  if (days === 0) return 'Vence hoy';
  const ago = -days;
  if (ago < 60) return `Vencido hace ${ago} ${ago === 1 ? 'día' : 'días'}`;
  const months = Math.round(ago / 30);
  return `Vencido hace ${months} ${months === 1 ? 'mes' : 'meses'}`;
}

export const COURSE_FILE_TYPES: readonly string[] = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
export const COURSE_FILE_MAX = 10 * 1024 * 1024;

/** Errores del contrato 48 en lenguaje humano. */
export function courseErrorText(code: string | null | undefined, status: number, details?: Readonly<Record<string, unknown>> | null): string {
  switch (code) {
    case 'COURSE_ARCHIVED':
      return 'Ese curso ya no se ofrece. Elige otro o usa «Otro curso».';
    case 'COURSE_DUPLICATE':
      return 'Ese curso ya está registrado con esa fecha.';
    case 'NOT_PENDING':
      return 'Ese curso ya se revisó.';
    case 'COURSE_VOIDED':
      return 'Ese curso se anuló.';
    case 'FILE_TOO_LARGE':
      return 'El archivo pesa más de 10 MB.';
    case 'FILE_TYPE_NOT_ALLOWED':
      return 'Solo PDF, JPEG, PNG o WEBP.';
    case 'COURSE_NAME_TAKEN':
      return 'Ya hay un curso con ese nombre (puede estar archivado).';
    case 'COURSE_CODE_TAKEN':
      return 'Ya hay un curso con ese código (puede estar archivado).';
    case 'SPECIALTY_MANAGED_BY_COURSE':
      return 'Esa especialidad la da un curso vigente: se cambia desde sus cursos.';
    case 'STALE_UPDATE':
      return 'Otra persona hizo cambios. Se cargó lo último.';
    case 'ID_CONFLICT':
      return 'Ese registro ya existe con otros datos. Recarga y vuelve a intentar.';
    case 'PERMISSION_DENIED':
    case 'FORBIDDEN':
      return 'No tienes permiso para los cursos de esa compañía.';
    case 'VALIDATION_ERROR':
      return details?.['field'] === 'reminderDays' ? 'El recordatorio va antes del aviso de «por vencer».' : 'Revisa los datos: falta un campo o las fechas están al revés.';
  }
  if (status === 0) return 'No hay conexión. Vuelve a intentarlo al recuperarla.';
  if (status === 403) return 'No tienes permiso para hacer esto.';
  if (status === 404) return 'No encontramos ese curso.';
  return 'No se pudo guardar. Vuelve a intentarlo.';
}
