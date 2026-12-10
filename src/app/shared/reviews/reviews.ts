import {
  ImprovementTaskResponseDto,
  ImprovementTaskStatus,
  IncidentReviewResponseDto,
  IncidentReviewStatus,
  IncidentReviewRowResponseDto,
  ReviewCategory,
  ReviewItemKind,
  ReviewItemResponseDto,
  ReviewSignalResponseDto,
  ReviewSignalSeverity,
} from 'src/app/core/api/operations/models';

/** Revisión post-emergencia (T-071, contrato 39). */
export type IncidentReview = Readonly<IncidentReviewResponseDto>;
export type IncidentReviewRow = Readonly<IncidentReviewRowResponseDto>;
export type ReviewItem = Readonly<ReviewItemResponseDto>;
export type ReviewSignal = Readonly<ReviewSignalResponseDto>;
export type ImprovementTask = Readonly<ImprovementTaskResponseDto>;
export type { ImprovementTaskStatus, ReviewCategory, ReviewItemKind, ReviewSignalSeverity };
export type IncidentReviewStatusFilter = IncidentReviewStatus;

export const REVIEW_CATEGORIES: readonly Readonly<{ value: ReviewCategory; label: string; icon: string }>[] = [
  { value: 'RESPONSE', label: 'Tiempos y salida', icon: 'clock' },
  { value: 'COMMAND', label: 'Mando y comunicaciones', icon: 'flag' },
  { value: 'SAFETY', label: 'Seguridad del bombero', icon: 'shield-check' },
  { value: 'WATER', label: 'Agua y grifos', icon: 'droplet' },
  { value: 'EQUIPMENT', label: 'Material y carros', icon: 'truck' },
  { value: 'TRAINING', label: 'Capacitación', icon: 'graduation-cap' },
  { value: 'OTHER', label: 'Otra', icon: 'pencil' },
];
export const CATEGORY_LABELS = Object.fromEntries(REVIEW_CATEGORIES.map((item) => [item.value, item.label])) as Record<ReviewCategory, string>;
export const CATEGORY_ICONS = Object.fromEntries(REVIEW_CATEGORIES.map((item) => [item.value, item.icon])) as Record<ReviewCategory, string>;

export const ITEM_KIND_LABELS: Record<ReviewItemKind, string> = { WORKED: 'Qué funcionó', IMPROVE: 'Qué mejorar' };

export const TASK_STATUS_LABELS: Record<ImprovementTaskStatus, string> = { OPEN: 'Abierta', DONE: 'Hecha', CANCELLED: 'Cancelada' };

export const SEVERITY_ICONS: Record<ReviewSignalSeverity, string> = { CRITICAL: 'siren', WARNING: 'triangle-alert', GOOD: 'circle-check' };
export const SEVERITY_LABELS: Record<ReviewSignalSeverity, string> = { CRITICAL: 'Crítico', WARNING: 'A revisar', GOOD: 'Bien' };

/** Lo que salió bien se ofrece como «Qué funcionó»; lo demás, como «Qué mejorar». */
export function signalKind(signal: ReviewSignal): ReviewItemKind {
  return signal.severity === 'GOOD' ? 'WORKED' : 'IMPROVE';
}

/** La categoría sugerida de una señal, por su código. */
export function signalCategory(signal: ReviewSignal): ReviewCategory {
  const code = signal.code;
  if (/^(CALL_TO_ALARM|DEPARTURE|ARRIVAL|CONTROL)_/.test(code)) return 'RESPONSE';
  if (/^(COMMAND|REASSESSMENT|REQUESTS|MUTUAL_AID)_/.test(code)) return 'COMMAND';
  if (/^(ACCOUNTABILITY|ERA|RESCUE_TEAM|MAYDAY|SEARCH_RELIEF)/.test(code)) return 'SAFETY';
  if (code === 'VEHICLE_LOGS_PENDING') return 'EQUIPMENT';
  return 'OTHER';
}

/** «N° 97», «S-12». */
export function incidentNumber(incident: Readonly<{ number: number; isDrill: boolean }>): string {
  return incident.isDrill ? `S-${incident.number}` : `N° ${incident.number}`;
}

/** «1:12», «12:05», «1:02:10»; «—» sin dato. */
export function reviewDuration(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined) return '—';
  const pad = (value: number) => String(value).padStart(2, '0');
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  return hours ? `${hours}:${pad(minutes)}:${pad(seconds % 60)}` : `${minutes}:${pad(seconds % 60)}`;
}

/** «15/12» o «15/12/2027» si es de otro año. */
export function shortDate(isoDate: string): string {
  const [year, month, day] = isoDate.slice(0, 10).split('-');
  return `${day}/${month}${Number(year) !== new Date().getFullYear() ? '/' + year : ''}`;
}

/** «Vence hoy», «Vence en 3 días», «Venció hace 2 días», «Hecha el 12/12». */
export function taskDueText(task: ImprovementTask, today = new Date()): string {
  if (task.status === 'DONE') return task.doneAt ? `Hecha el ${shortDate(task.doneAt)}` : 'Hecha';
  if (task.status === 'CANCELLED') return 'Cancelada';
  const due = Date.parse(`${task.dueOn.slice(0, 10)}T00:00:00`);
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
  const days = Math.round((due - start) / 86_400_000);
  if (days === 0) return 'Vence hoy';
  if (days > 0) return days === 1 ? 'Vence mañana' : `Vence en ${days} días · ${shortDate(task.dueOn)}`;
  return days === -1 ? 'Venció ayer' : `Venció hace ${-days} días · ${shortDate(task.dueOn)}`;
}

/** «Cap. J. Soto», «Teniente de máquinas» o «Sin responsable». */
export function taskOwner(task: ImprovementTask): string {
  return task.owner?.name ?? task.ownerRole ?? 'Sin responsable';
}

export const REVIEW_ERROR_TEXT: Record<string, string> = {
  REVIEW_NOT_FOUND: 'Esta emergencia todavía no tiene revisión: nace con el cierre operativo.',
  REVIEW_COMPLETED: 'La revisión está cerrada. Reábrela para cambiarla.',
  STALE_IMPROVEMENT_TASK: 'Alguien cambió la tarea recién. Cargamos la versión nueva: revisa y vuelve a guardar.',
  OWNER_NOT_FOUND: 'Esa persona no existe o no está activa.',
  INVALID_DUE_DATE: 'La fecha tiene que ser desde el día de la emergencia hasta un año después.',
  ID_CONFLICT: 'Se repitió un identificador. Vuelve a intentarlo.',
};

export function reviewErrorText(code: string | null | undefined, status?: number): string {
  if (code && REVIEW_ERROR_TEXT[code]) return REVIEW_ERROR_TEXT[code]!;
  if (status === 403) return 'No tienes permiso para hacer eso.';
  return 'No pudimos guardar. Revisa la conexión e inténtalo de nuevo.';
}
