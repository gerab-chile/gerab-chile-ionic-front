import { ChipVariant } from 'src/ui';
import {
  AgreementResponseDto,
  AgreementStatus as AgreementStatusEnum,
  MinutesBookKind as MinutesBookKindEnum,
  MinutesItemResponseDto,
  MinutesResponseDto,
  MinutesStatus as MinutesStatusEnum,
  MinutesSummaryResponseDto,
} from 'src/app/core/api/operations/models';

/** Actas y acuerdos (contrato 46). Nombres del front sobre los tipos generados. */
export type Minutes = Readonly<MinutesResponseDto>;
export type MinutesSummary = Readonly<MinutesSummaryResponseDto>;
export type MinutesItem = Readonly<MinutesItemResponseDto>;
export type Agreement = Readonly<AgreementResponseDto>;
export type MinutesStatus = `${MinutesStatusEnum}`;
export type MinutesBookKind = `${MinutesBookKindEnum}`;
export type AgreementStatus = `${AgreementStatusEnum}`;
/** El libro elegido: el directorio o una compañía. */
export type BookRef = Readonly<{ kind: MinutesBookKind; companyId: string | null }>;

type Tag = Readonly<{ label: string; icon: string; tone: ChipVariant }>;

export const MINUTES_STATUS: Record<MinutesStatus, Tag> = {
  DRAFT: { label: 'Borrador', icon: 'pencil', tone: 'neutral' },
  PENDING_APPROVAL: { label: 'Por aprobar', icon: 'hourglass', tone: 'warning' },
  APPROVED: { label: 'Aprobada', icon: 'circle-check', tone: 'success' },
  VOIDED: { label: 'Anulada', icon: 'ban', tone: 'neutral' },
};

/** El estado de un acuerdo, con «Vencido» aparte: siempre con texto e ícono. */
export function agreementTag(agreement: Pick<Agreement, 'status' | 'overdue'>): Tag {
  if (agreement.status === 'DONE') return { label: 'Cumplido', icon: 'circle-check', tone: 'success' };
  if (agreement.status === 'DISCARDED') return { label: 'Descartado', icon: 'x', tone: 'neutral' };
  if (agreement.overdue) return { label: 'Vencido', icon: 'triangle-alert', tone: 'critical' };
  return { label: 'Pendiente', icon: 'hourglass', tone: 'warning' };
}

/** Los cargos que pueden ser responsables de un acuerdo (códigos de auth, contrato 02 y T-019). */
export const COMPANY_ROLES: readonly { code: string; label: string }[] = [
  { code: 'COMPANY_DIRECTOR', label: 'Director' },
  { code: 'CAPTAIN', label: 'Capitán' },
  { code: 'COMPANY_SECRETARY', label: 'Secretario' },
  { code: 'COMPANY_TREASURER', label: 'Tesorero' },
  { code: 'FIRST_LIEUTENANT', label: 'Teniente primero' },
  { code: 'SECOND_LIEUTENANT', label: 'Teniente segundo' },
  { code: 'THIRD_LIEUTENANT', label: 'Teniente tercero' },
  { code: 'COMPANY_ADJUTANT', label: 'Ayudante' },
  { code: 'MACHINES_LIEUTENANT', label: 'Teniente de máquinas' },
];
export const DIRECTORY_ROLES: readonly { code: string; label: string }[] = [
  { code: 'SUPERINTENDENT', label: 'Superintendente' },
  { code: 'VICE_SUPERINTENDENT', label: 'Vicesuperintendente' },
  { code: 'GENERAL_SECRETARY', label: 'Secretario general' },
  { code: 'GENERAL_TREASURER', label: 'Tesorero general' },
  { code: 'GENERAL_QUARTERMASTER', label: 'Intendente general' },
  { code: 'COMMANDER', label: 'Comandante' },
  { code: 'SECOND_COMMANDER', label: 'Segundo comandante' },
  { code: 'THIRD_COMMANDER', label: 'Tercer comandante' },
];

/** «Tesorero · Juan Pérez», «Tesorero · sin ocupante» o el nombre. */
export function ownerText(owner: Agreement['owner']): string {
  if (owner.kind === 'ROLE') return `${owner.position ?? 'Cargo'} · ${owner.vacant ? 'sin ocupante' : (owner.name ?? '')}`;
  return owner.name ?? '';
}

/** «Acta N° 12 · 2026». */
export function minutesTitle(minutes: Pick<Minutes, 'number' | 'year'>): string {
  return `Acta N° ${minutes.number} · ${minutes.year}`;
}

/** «3 dic 2026». */
export function dayText(iso: string | null | undefined): string {
  return iso ? new Date(iso.length === 10 ? `${iso}T12:00:00` : iso).toLocaleDateString('es-CL', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
}

export function clock(iso: string | null | undefined): string {
  return iso ? new Date(iso).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', hour12: false }) : '';
}

/** Errores del contrato 46 en lenguaje humano. */
export function minutesErrorText(code: string | null | undefined, status: number, details?: Readonly<Record<string, unknown>> | null): string {
  switch (code) {
    case 'MINUTES_EXISTS':
      return 'Esa sesión ya tiene acta.';
    case 'MINUTES_LOCKED':
      return 'El acta ya se aprobó o se anuló. Agrega una fe de erratas.';
    case 'MINUTES_NOT_APPROVED':
      return 'Primero hay que aprobar el acta.';
    case 'NUMBER_TAKEN':
      return `Ya existe el acta N° ${details?.['number'] ?? ''} de ${details?.['year'] ?? ''} en ese libro.`;
    case 'NOT_A_SESSION':
      return details?.['reason'] === 'MULTIPLE_COMPANIES' ? 'Esa sesión es de varias compañías: no tiene un libro de actas.' : 'Solo las sesiones llevan acta.';
    case 'ROLL_NOT_CLOSED':
      return 'Primero cierra la lista de la sesión.';
    case 'APPROVAL_SESSION_INVALID': {
      const reason = details?.['reason'];
      if (reason === 'OTHER_BOOK') return 'Se aprueba en una sesión del mismo libro.';
      if (reason === 'NOT_LATER') return 'Se aprueba en una sesión posterior.';
      if (reason === 'NOT_STARTED') return 'La sesión todavía no empieza.';
      if (reason === 'CANCELLED') return 'Esa sesión se anuló.';
      return 'Se aprueba en una sesión posterior del mismo libro.';
    }
    case 'STALE_UPDATE':
      return 'Otra persona hizo cambios. Se cargó lo último.';
    case 'PERMISSION_DENIED':
    case 'FORBIDDEN':
      return 'No tienes permiso para las actas de ese libro.';
    case 'VALIDATION_ERROR':
      return 'Revisa los datos: falta un campo o las fechas están al revés.';
  }
  if (status === 0) return 'No hay conexión. Lo escrito se guarda al volver.';
  if (status === 403) return 'No tienes permiso para hacer esto.';
  if (status === 404) return 'No encontramos esa acta.';
  return 'No se pudo guardar. Vuelve a intentarlo.';
}
