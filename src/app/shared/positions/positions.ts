import {
  OccupantResponseDto,
  PermissionGroup as PermissionGroupEnum,
  PermissionScope as PermissionScopeEnum,
  PersonPositionResponseDto,
  PersonPositionsResponseDto,
  PositionDetailResponseDto,
  PositionGroup as PositionGroupEnum,
  PositionHistoryLineResponseDto,
  PositionPermissionResponseDto,
  PositionPermissionsResponseDto,
  PositionSummaryResponseDto,
  SeatResponseDto,
} from 'src/app/core/api/operations/models';

/** Cargos y subrogancias (contrato 47). Nombres del front sobre los tipos generados. */
export type PositionSummary = Readonly<PositionSummaryResponseDto>;
export type PositionDetail = Readonly<PositionDetailResponseDto>;
export type Seat = Readonly<SeatResponseDto>;
export type Occupant = Readonly<OccupantResponseDto>;
export type PositionHistoryLine = Readonly<PositionHistoryLineResponseDto>;
export type PositionPermissions = Readonly<PositionPermissionsResponseDto>;
export type PositionPermission = Readonly<PositionPermissionResponseDto>;
export type PersonPositions = Readonly<PersonPositionsResponseDto>;
export type PersonPosition = Readonly<PersonPositionResponseDto>;
export type PositionGroup = `${PositionGroupEnum}`;
export type PermissionGroup = `${PermissionGroupEnum}`;
export type PermissionScope = `${PermissionScopeEnum}`;

export const POSITION_GROUPS: readonly { value: PositionGroup; label: string }[] = [
  { value: 'GENERAL_OFFICERS', label: 'Oficiales generales' },
  { value: 'COMPANY_OFFICERS', label: 'Oficiales de compañía' },
  { value: 'OPERATIONAL_FUNCTIONS', label: 'Funciones operativas' },
];

export const PERMISSION_GROUPS: Record<PermissionGroup, string> = {
  EMERGENCIES: 'Emergencias y central',
  FLEET: 'Material mayor',
  PERSONNEL: 'Personal',
  MEETINGS_ATTENDANCE: 'Citaciones y asistencia',
  DIRECTORY: 'Directorio',
  TREASURY: 'Tesorería',
  SETTINGS: 'Configuración',
};

/** «Cuerpo» o «Compañía», con texto. */
export function levelLabel(level: PositionSummary['level']): string {
  return level === 'TENANT' ? 'Cuerpo' : 'Compañía';
}

/** El resumen de la columna izquierda: el ocupante, «4 de 5 compañías · 1 vacante» o «6 asignados». */
export function summaryText(position: PositionSummary): string {
  const s = position.summary;
  if (!position.unique) return `${s.holders} ${s.holders === 1 ? 'asignado' : 'asignados'}`;
  if (position.level === 'TENANT') return s.holderName ? s.holderName + (s.acting ? ' · con subrogante' : '') : 'Vacante';
  const parts = [s.vacant ? `${s.filled} de ${s.companies} compañías` : `${s.companies} compañías`];
  if (s.vacant) parts.push(`${s.vacant} ${s.vacant === 1 ? 'vacante' : 'vacantes'}`);
  if (s.acting) parts.push(`${s.acting} con subrogante`);
  return parts.join(' · ');
}

/** «01/01/2026». */
export function shortDay(date: string | null | undefined): string {
  if (!date) return '';
  const [y, m, d] = date.slice(0, 10).split('-');
  return `${d}/${m}/${y}`;
}

/** «Desde el 01/01/2026 hasta el 31/12/2026» o «Desde el 01/01/2026». */
export function periodText(occupant: Pick<Occupant, 'from' | 'to'>): string {
  return `Desde el ${shortDay(occupant.from)}${occupant.to ? ' hasta el ' + shortDay(occupant.to) : ''}`;
}

/** Errores del contrato 47 en lenguaje humano. */
export function positionErrorText(code: string | null | undefined, status: number, details?: Readonly<Record<string, unknown>> | null): string {
  switch (code) {
    case 'SEAT_TAKEN':
      return 'Ese cargo ya tiene titular. Usa «Cambiar».';
    case 'ACTING_REQUIRES_END':
      return 'La subrogancia necesita fecha de término.';
    case 'ACTING_OVERLAPS':
      return 'Ya hay un subrogante en esas fechas.';
    case 'NOT_IN_COMPANY':
      return 'Esa persona no es de la compañía.';
    case 'NO_ACCOUNT':
      return 'Ese voluntario no tiene cuenta en GERAB. Invítalo primero desde «Voluntarios».';
    case 'SELF_LOCKOUT':
      return 'No puedes quitarte el permiso para administrar cargos.';
    case 'PERMISSION_NOT_ASSIGNABLE':
      return 'Ese permiso no se puede asignar a este cargo.';
    case 'STALE_UPDATE':
      return 'Otra persona hizo cambios. Se cargó lo último.';
    case 'PERMISSION_DENIED':
    case 'FORBIDDEN':
      return 'No tienes permiso para nombrar en ese cargo.';
    case 'VALIDATION_ERROR':
      return details?.['field'] === 'minutesId' ? 'El acta tiene que estar aprobada.' : 'Revisa las fechas: el término va después del inicio.';
  }
  if (status === 0) return 'No hay conexión. Vuelve a intentarlo al recuperarla.';
  if (status === 403) return 'No tienes permiso para hacer esto.';
  if (status === 404) return 'No encontramos ese cargo.';
  return 'No se pudo guardar. Vuelve a intentarlo.';
}
