import { ChipVariant } from 'src/ui';
import {
  AcademyResponseDto,
  AcademyRollResponseDto,
  AcademyStatus as AcademyStatusEnum,
  AttendanceClaimStatus as AttendanceClaimStatusEnum,
  AttendancePeriodResponseDto,
  AttendanceSettingsResponseDto,
  AwardDueEntryResponseDto,
  AwardDueStatus as AwardDueStatusEnum,
  AwardKind as AwardKindEnum,
  AwardResponseDto,
  ClaimedAttendance as ClaimedAttendanceEnum,
  ClaimResponseDto,
  CompanyAttendanceRowResponseDto,
  GrantResultResponseDto,
  KindSummaryResponseDto,
  LeaveResponseDto,
  LeaveStatus as LeaveStatusEnum,
  RollEntryResponseDto,
  RollEntryStatus as RollEntryStatusEnum,
  ServiceActKind as ServiceActKindEnum,
  ServiceActResponseDto,
  ServiceActSource as ServiceActSourceEnum,
  ServiceActStatus as ServiceActStatusEnum,
  ServiceRecordResponseDto,
} from 'src/app/core/api/operations/models';

/** Hoja de servicios, asistencia y premios (contrato 44). Nombres del front sobre los tipos generados. */
export type ServiceRecord = Readonly<ServiceRecordResponseDto>;
export type ServiceAct = Readonly<ServiceActResponseDto>;
export type ServiceActs = Readonly<{ items: readonly ServiceAct[]; nextCursor: string | null }>;
export type KindSummary = Readonly<KindSummaryResponseDto>;
export type Leave = Readonly<LeaveResponseDto>;
export type AttendanceClaim = Readonly<ClaimResponseDto>;
export type Academy = Readonly<AcademyResponseDto>;
export type AcademyRoll = Readonly<AcademyRollResponseDto>;
export type RollEntry = Readonly<RollEntryResponseDto>;
export type CompanyAttendanceRow = Readonly<CompanyAttendanceRowResponseDto>;
export type AttendanceSettings = Readonly<AttendanceSettingsResponseDto>;
export type Award = Readonly<AwardResponseDto>;
export type AwardDueEntry = Readonly<AwardDueEntryResponseDto>;
export type GrantResult = Readonly<GrantResultResponseDto>;
export type AttendancePeriod = Readonly<AttendancePeriodResponseDto>;

export type ServiceActKind = `${ServiceActKindEnum}`;
export type ServiceActStatus = `${ServiceActStatusEnum}`;
export type ServiceActSource = `${ServiceActSourceEnum}`;
export type AcademyStatus = `${AcademyStatusEnum}`;
export type RollEntryStatus = `${RollEntryStatusEnum}`;
export type LeaveStatus = `${LeaveStatusEnum}`;
export type AwardKind = `${AwardKindEnum}`;
export type AwardDueStatus = `${AwardDueStatusEnum}`;
export type AttendanceClaimStatus = `${AttendanceClaimStatusEnum}`;
export type ClaimedAttendance = `${ClaimedAttendanceEnum}`;
/** Un reclamo por escribir: el acto y lo que dice el voluntario. */
export type ServiceClaimTarget = Readonly<{ act: ServiceAct; claimed: ClaimedAttendance }>;

type Tag = Readonly<{ label: string; icon: string; tone: ChipVariant }>;

export const ACT_KIND: Record<ServiceActKind, { label: string; plural: string; icon: string }> = {
  EMERGENCY: { label: 'Emergencia', plural: 'Emergencias', icon: 'siren' },
  ACADEMY: { label: 'Academia', plural: 'Academias', icon: 'graduation-cap' },
  NIGHT_GUARD: { label: 'Guardia nocturna', plural: 'Guardias', icon: 'moon' },
  MEETING: { label: 'Citación', plural: 'Citaciones', icon: 'calendar-days' },
};

/** Estado de un acto: con texto e ícono, nunca solo con color. */
export const ACT_STATUS: Record<ServiceActStatus, Tag> = {
  ATTENDED: { label: 'Asistió', icon: 'circle-check', tone: 'success' },
  ABSENT: { label: 'No asistió', icon: 'x', tone: 'critical' },
  EXCUSED: { label: 'Con licencia', icon: 'calendar-x', tone: 'info' },
  EXTRA: { label: 'Extra', icon: 'plus', tone: 'neutral' },
};

export const ACT_SOURCE: Record<ServiceActSource, string> = {
  DISPATCH: 'asistencia de la emergencia',
  KIOSK: 'marcador del cuartel',
  ROLL_CALL: 'lista',
  NIGHT_GUARD: 'turno de guardia',
  CLAIM: 'reclamo aceptado',
};

export const LEAVE_STATUS: Record<LeaveStatus, Tag> = {
  PENDING: { label: 'Pendiente', icon: 'hourglass', tone: 'warning' },
  APPROVED: { label: 'Aprobada', icon: 'circle-check', tone: 'success' },
  REJECTED: { label: 'Rechazada', icon: 'x', tone: 'critical' },
  WITHDRAWN: { label: 'Retirada', icon: 'undo', tone: 'neutral' },
};

export const CLAIM_STATUS: Record<AttendanceClaimStatus, Tag> = {
  OPEN: { label: 'Reclamo pendiente', icon: 'hourglass', tone: 'warning' },
  ACCEPTED: { label: 'Reclamo aceptado', icon: 'circle-check', tone: 'success' },
  REJECTED: { label: 'Reclamo rechazado', icon: 'x', tone: 'neutral' },
};

export const CLAIMED_LABEL: Record<ClaimedAttendance, string> = { ATTENDED: 'Sí estuve', ABSENT: 'No estuve' };

export const ACADEMY_STATUS: Record<AcademyStatus, Tag> = {
  SCHEDULED: { label: 'Citada', icon: 'calendar-days', tone: 'info' },
  CLOSED: { label: 'Lista cerrada', icon: 'lock', tone: 'success' },
  CANCELLED: { label: 'Anulada', icon: 'ban', tone: 'neutral' },
};

export const ROLL_STATUS: Record<RollEntryStatus, Tag> = {
  PRESENT: { label: 'Presente', icon: 'circle-check', tone: 'success' },
  ABSENT: { label: 'Ausente', icon: 'x', tone: 'critical' },
  EXCUSED: { label: 'Con licencia', icon: 'calendar-x', tone: 'info' },
};

export const AWARD_STATUS: Record<AwardDueStatus, Tag> = {
  GRANTED: { label: 'Entregado', icon: 'award', tone: 'success' },
  DUE: { label: 'Le corresponde', icon: 'award', tone: 'warning' },
  UPCOMING: { label: 'Próximo', icon: 'calendar-days', tone: 'info' },
  IN_PROGRESS: { label: 'En curso', icon: 'hourglass', tone: 'neutral' },
};

export const AWARD_KIND: Record<AwardKind, string> = { SENIORITY: 'Antigüedad', ATTENDANCE: 'Constancia' };

export const MEMBERSHIP_LABEL: Record<string, string> = { ACTIVE: 'Activo', HONORARY: 'Honorario' };

export const LEAVE_REASON_MAX = 300;
export const CLAIM_REASON_MAX = 300;

const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
export const MONTH_NAMES = MONTHS;

/** «72 %», o «—» sin actos obligatorios (un honorario, o nada todavía). */
export function rateText(rate: number | null | undefined): string {
  return rate === null || rate === undefined ? '—' : `${Math.round(rate * 100)} %`;
}

/** «18 de 25 actos». */
export function actsText(attended: number, required: number): string {
  return `${attended} de ${required} ${required === 1 ? 'acto' : 'actos'}`;
}

/** Tono del porcentaje frente a la meta del premio de constancia. */
export function rateTone(rate: number | null, target: number | null | undefined): 'success' | 'warning' | 'primary' {
  if (rate === null || !target) return 'primary';
  return rate >= target ? 'success' : 'warning';
}

/** «12 de marzo de 2016» (fecha local `AAAA-MM-DD`, sin pasar por UTC). */
export function longDate(date: string | null | undefined): string {
  if (!date) return '';
  const [y, m, d] = date.slice(0, 10).split('-').map(Number);
  return `${d} de ${MONTHS[m - 1]} de ${y}`;
}

/** «12 mar 2026». */
export function shortDate(date: string | null | undefined): string {
  if (!date) return '';
  const [y, m, d] = date.slice(0, 10).split('-').map(Number);
  return `${d} ${MONTHS[m - 1].slice(0, 3)} ${y}`;
}

/** «1 al 15 de julio» o «28 jun al 3 jul 2026». */
export function rangeText(from: string, to: string): string {
  if (from === to) return longDate(from);
  const [fy, fm, fd] = from.split('-').map(Number);
  const [ty, tm, td] = to.split('-').map(Number);
  if (fy === ty && fm === tm) return `${fd} al ${td} de ${MONTHS[tm - 1]} de ${ty}`;
  return `${shortDate(from)} al ${shortDate(to)}`;
}

/** «10 años, 8 meses». */
export function serviceLength(years: number, months: number): string {
  const parts = [years ? `${years} ${years === 1 ? 'año' : 'años'}` : '', months ? `${months} ${months === 1 ? 'mes' : 'meses'}` : ''].filter(Boolean);
  return parts.join(', ') || 'menos de un mes';
}

/** «mar 14 · 19:30 a 21:30». */
export function academyWhen(academy: Pick<Academy, 'startsAt' | 'endsAt'>): string {
  const start = new Date(academy.startsAt);
  const end = new Date(academy.endsAt);
  const day = start.toLocaleDateString('es-CL', { weekday: 'short', day: 'numeric', month: 'short' });
  const clock = (d: Date) => d.toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', hour12: false });
  return `${day} · ${clock(start)} a ${clock(end)}`;
}

/** Fecha local `AAAA-MM-DD`. */
export function isoDay(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** La meta del premio de constancia, en texto: «Te faltan 2 actos para el 60 %» o «Vas sobre el 60 %». */
export function targetText(target: ServiceRecord['attendance']['target'], self = true): string | null {
  if (!target) return null;
  const goal = rateText(target.rate);
  if (target.met) return self ? `Vas sobre el ${goal}` : `Sobre el ${goal}`;
  const acts = `${target.missing} ${target.missing === 1 ? 'acto' : 'actos'}`;
  return self ? `Te faltan ${acts} para el ${goal}` : `Le faltan ${acts} para el ${goal}`;
}

/** El próximo premio en una línea: «10 años de servicio · el 12 de marzo de 2026». */
export function nextAwardText(award: ServiceRecord['awards']['next'][number], self = true): string {
  if (award.status === 'IN_PROGRESS') {
    const missing = award.missing ? ` · ${self ? 'te faltan' : 'le faltan'} ${award.missing} ${award.missing === 1 ? 'acto' : 'actos'}` : '';
    return `${awardName(award.name, award.periodYear)} · si ${self ? 'cierras' : 'cierra'} el año sobre la meta${missing}`;
  }
  if (award.status === 'DUE') return `${award.name} · ${self ? 'te corresponde' : 'le corresponde'}${award.dueOn ? ' desde el ' + longDate(award.dueOn) : ''}`;
  return `${award.name}${award.dueOn ? ' · el ' + longDate(award.dueOn) : ''}`;
}

/** «Constancia 2026»: el año solo si el nombre no lo trae ya. */
export function awardName(name: string, year?: number | null): string {
  return year && !name.includes(String(year)) ? `${name} ${year}` : name;
}

/** Errores del contrato 44 en lenguaje humano. */
export function serviceRecordErrorText(code: string | null | undefined, status: number, details?: Readonly<Record<string, unknown>> | null): string {
  switch (code) {
    case 'LEAVE_OVERLAPS':
      return 'Ya tienes una licencia en esas fechas.';
    case 'LEAVE_NOT_PENDING':
      return 'Esa licencia ya se decidió.';
    case 'ROLL_CLOSED':
      return 'La lista ya está cerrada.';
    case 'ACADEMY_CANCELLED':
      return 'Esa academia se anuló.';
    case 'AWARD_ALREADY_GRANTED':
      return 'Ese premio ya se registró.';
    case 'PERIOD_CLOSED':
      return 'Ese año ya se cerró. Pide que lo reabran.';
    case 'STALE_UPDATE':
      return 'Otra persona hizo cambios. Se cargó lo último; revisa y vuelve a intentar.';
    case 'CLAIM_ALREADY_OPEN':
      return 'Ya tienes un reclamo abierto por ese acto.';
    case 'CLAIM_NOT_OPEN':
      return 'Ese reclamo ya se resolvió.';
    case 'ACT_NOT_FOUND':
      return 'No encontramos ese acto en tu hoja de servicios.';
    case 'DUPLICATE_VALUE':
      return details?.['field'] === 'registryNumber' ? 'Ese N° de registro ya es de otro voluntario.' : 'Ya existe otro registro con ese valor.';
    case 'FIREFIGHTER_NOT_LINKED':
      return 'Tu cuenta aún no está ligada a un voluntario. Pide a tu cuerpo que te invite desde «Voluntarios».';
    case 'PERMISSION_DENIED':
    case 'FORBIDDEN':
      return 'No tienes permiso para ver esta asistencia.';
    case 'VALIDATION_ERROR':
      return 'Revisa los datos: la fecha «hasta» debe ser igual o posterior a «desde».';
  }
  if (status === 0) return 'No hay conexión. Vuelve a intentarlo al recuperarla.';
  if (status === 403) return 'No tienes permiso para ver esta asistencia.';
  if (status === 404) return 'No encontramos ese registro.';
  return 'No se pudo completar. Vuelve a intentarlo.';
}
