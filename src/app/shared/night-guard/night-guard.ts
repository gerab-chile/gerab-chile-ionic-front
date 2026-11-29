import { ChipVariant } from 'src/ui';
import {
  MyNightGuardsResponseDto,
  NightGuardCoverRequestResponseDto,
  NightGuardDetailResponseDto,
  NightGuardResponseDto,
  NightGuardSettingsResponseDto,
  NightGuardShiftResponseDto,
  NightGuardShiftSource as NightGuardShiftSourceEnum,
  NightGuardShiftStatus as NightGuardShiftStatusEnum,
  NightGuardQualificationKind as NightGuardQualificationKindEnum,
} from 'src/app/core/api/operations/models';

/** Guardia nocturna del cuartel (contrato 42). Nombres del front sobre los tipos generados. */
export type NightGuard = Readonly<NightGuardResponseDto>;
export type NightGuardDetail = Readonly<NightGuardDetailResponseDto>;
export type NightGuardShift = Readonly<NightGuardShiftResponseDto>;
export type NightGuardCoverRequest = Readonly<NightGuardCoverRequestResponseDto>;
export type MyNightGuards = Readonly<MyNightGuardsResponseDto>;
export type NightGuardSettings = Readonly<NightGuardSettingsResponseDto>;
export type NightGuardShiftStatus = `${NightGuardShiftStatusEnum}`;
export type NightGuardShiftSource = `${NightGuardShiftSourceEnum}`;
export type NightGuardQualificationKind = `${NightGuardQualificationKindEnum}`;
/** Un voluntario elegible para la plantilla o para inscribirlo. */
export type GuardPerson = Readonly<{ id: string; companyId: string; name: string }>;

/** Lo que manda `status-changes`: soltar, pedir cobertura o retirar el pedido. */
export type NightGuardShiftChange = 'RELEASED' | 'COVER_REQUESTED' | 'SCHEDULED';

/** Los turnos que ocupan un cupo; COVERED y RELEASED ya no están en la guardia. */
export const ACTIVE_SHIFT: ReadonlySet<NightGuardShiftStatus> = new Set(['SCHEDULED', 'COVER_REQUESTED', 'PRESENT', 'ABSENT']);

export const SHIFT_STATUS_LABELS: Record<NightGuardShiftStatus, string> = {
  SCHEDULED: 'Inscrito',
  COVER_REQUESTED: 'Pide cobertura',
  COVERED: 'Cubierto',
  RELEASED: 'Soltó la guardia',
  PRESENT: 'En el cuartel',
  ABSENT: 'No llegó',
};

/** Tono del chip del turno; siempre va con su texto. */
export const SHIFT_STATUS_TONE: Record<NightGuardShiftStatus, ChipVariant> = {
  SCHEDULED: 'info',
  COVER_REQUESTED: 'warning',
  COVERED: 'neutral',
  RELEASED: 'neutral',
  PRESENT: 'success',
  ABSENT: 'critical',
};

export const QUALIFICATION_LABELS: Record<NightGuardQualificationKind, string> = {
  DRIVER: 'Maquinista',
  OFFICER: 'Oficial',
  SPECIALTY: 'Especialidad',
};

export const WEEKDAY_LABELS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'] as const;
export const WEEKDAY_SHORT = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'] as const;

export function guardClock(iso: string | null | undefined): string {
  return iso ? new Date(iso).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', hour12: false }) : '';
}

/** «22:00 a 08:00». */
export function guardHours(guard: Readonly<{ startsAt: string; endsAt: string }>): string {
  return `${guardClock(guard.startsAt)} a ${guardClock(guard.endsAt)}`;
}

/** La fecha local de hoy («2026-12-02»), para los rangos. */
export function localDate(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** «Esta noche», «Mañana» o «Noche del miércoles 2 de diciembre» (el label del backend). */
export function nightName(guard: Readonly<{ date: string; label: string }>): string {
  const today = localDate();
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  if (guard.date === today) return 'Esta noche';
  if (guard.date === localDate(tomorrow)) return 'Mañana en la noche';
  return guard.label;
}

/** «3 de 5 · Faltan 2 · 1 maquinista». */
export function guardCount(guard: NightGuard): string {
  if (guard.status === 'NOT_REQUIRED') return 'Sin guardia esa noche';
  return `${guard.filled} de ${guard.total}${guard.status === 'SHORT' && guard.missing.length ? ' · ' + guard.missing.join(' · ') : ''}`;
}

/** Los turnos vigentes, en orden de compañía y nombre. */
export function activeShifts(guard: NightGuard): NightGuardShift[] {
  return guard.shifts.filter((s) => ACTIVE_SHIFT.has(s.status)).sort((a, b) => a.companyNumber - b.companyNumber || a.name.localeCompare(b.name));
}

export function nightGuardErrorText(code: string | null | undefined, status: number, details?: Readonly<Record<string, unknown>> | null): string {
  switch (code) {
    case 'GUARD_FULL':
      return 'La guardia ya está completa. Si alguien pide cobertura, te llegará el aviso.';
    case 'COVER_TAKEN':
      return 'Otra persona ya tomó esta guardia.';
    case 'ALREADY_ON_GUARD':
      return 'Ya tienes guardia esa noche.';
    case 'RELEASE_TOO_LATE':
      return `Falta menos de ${details?.['cutoffHours'] ?? 24} h: ya no puedes soltarla. Pide cobertura.`;
    case 'GUARD_STARTED':
      return 'La guardia ya empezó. Habla con tu oficial.';
    case 'GUARD_NOT_REQUIRED':
      return 'Ese cuartel no tiene guardia esa noche.';
    case 'INVALID_SHIFT_TRANSITION':
      return 'La guardia cambió mientras tanto. Revisa cómo quedó.';
    case 'NOT_ELIGIBLE':
      return 'No puedes tomar esta guardia: falta una habilitación o no eres de una compañía del cuartel.';
    case 'STALE_UPDATE':
      return 'Alguien más cambió la guardia. Se cargó lo último; revisa y vuelve a guardar.';
    case 'PERMISSION_DENIED':
    case 'FORBIDDEN':
      return 'No tienes permiso para hacer esto.';
    case 'VALIDATION_ERROR':
      return 'Revisa los datos: la hora de inicio debe ir después del cambio de guardia.';
  }
  if (status === 0) return 'No hay conexión. Vuelve a intentarlo al recuperarla.';
  if (status === 404) return 'No encontramos esa guardia.';
  return 'No se pudo guardar. Vuelve a intentarlo.';
}
