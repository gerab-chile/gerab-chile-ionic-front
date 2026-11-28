import {
  ContingencyBannerResponseDto,
  ContingencyLevelResponseDto,
  ContingencyQueueResponseDto,
  ContingencyReason,
  ContingencyResponseDto,
  ContingencySettingsResponseDto,
  ContingencyStateResponseDto,
  GeneralCallReportTo,
  GeneralCallResponse,
  GeneralCallResponseDto,
  MajorEventRefResponseDto,
  MajorEventResponseDto,
  QueueItemResponseDto,
  QueueState,
} from 'src/app/core/api/operations/models';

/** Modo contingencia, llamado general y evento mayor (T-065, contrato 40). */
export type Contingency = Readonly<ContingencyResponseDto>;
export type ContingencyState = Readonly<ContingencyStateResponseDto>;
export type ContingencyBanner = Readonly<ContingencyBannerResponseDto>;
export type ContingencyLevel = Readonly<ContingencyLevelResponseDto>;
export type ContingencySettingsLevels = Readonly<ContingencySettingsResponseDto>;
export type ContingencyQueue = Readonly<ContingencyQueueResponseDto>;
export type QueueItem = Readonly<QueueItemResponseDto>;
export type GeneralCall = Readonly<GeneralCallResponseDto>;
export type MajorEvent = Readonly<MajorEventResponseDto>;
export type MajorEventRef = Readonly<MajorEventRefResponseDto>;
export type { ContingencyReason, GeneralCallReportTo, GeneralCallResponse, QueueState };

export const CONTINGENCY_REASONS: readonly Readonly<{ value: ContingencyReason; label: string }>[] = [
  { value: 'STORM', label: 'Temporal' },
  { value: 'WILDFIRE', label: 'Incendio forestal' },
  { value: 'FLOOD', label: 'Inundación' },
  { value: 'EARTHQUAKE', label: 'Sismo' },
  { value: 'MASS_INCIDENT', label: 'Emergencia mayor' },
  { value: 'OTHER', label: 'Otro motivo' },
];
export const REASON_LABELS = Object.fromEntries(CONTINGENCY_REASONS.map((item) => [item.value, item.label])) as Record<ContingencyReason, string>;

export const QUEUE_STATE_LABELS: Record<QueueState, string> = {
  NO_DISPATCH: 'Sin carros',
  BELOW_MINIMUM: 'Con menos de lo necesario',
  WAITING_RETURN: 'Espera un carro que vuelve',
};

export const PRIORITY_LABELS: Record<string, string> = { LIFE_THREAT: 'Riesgo vital', HIGH: 'Alta', MEDIUM: 'Media', LOW: 'Baja' };

/** «14:10». */
export function clockOf(iso: string): string {
  return new Date(iso).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', hour12: false });
}

/** «Temporal · desde las 14:10». */
export function bannerDetail(banner: Readonly<{ reason: ContingencyReason; startedAt: string }>): string {
  return `${REASON_LABELS[banner.reason] ?? 'Contingencia'} · desde las ${clockOf(banner.startedAt)}`;
}

/** «9 min», «1 h 05». */
export function waitingText(seconds: number): string {
  const minutes = Math.max(0, Math.floor(seconds / 60));
  if (minutes < 60) return `${minutes} min`;
  return `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')}`;
}

/** «N° 214», «S-12». */
export function numberOf(item: Readonly<{ number: number; isDrill: boolean }>): string {
  return item.isDrill ? `S-${item.number}` : `N° ${item.number}`;
}

export const CONTINGENCY_ERROR_TEXT: Record<string, string> = {
  CONTINGENCY_NOT_ACTIVE: 'No hay una contingencia activa.',
  GENERAL_CALL_ACTIVE: 'Ya hay un llamado general activo. Termínalo antes de hacer otro.',
  GENERAL_CALL_ENDED: 'El llamado general ya terminó.',
  DRILL_GENERAL_CALL_SCOPE: 'En simulacro, el llamado general va solo a algunas compañías.',
  INCIDENT_IN_OTHER_EVENT: 'Una de las emergencias ya está en otro evento mayor.',
  DRILL_MISMATCH: 'No se mezclan simulacros con emergencias reales en un evento.',
  STALE_MAJOR_EVENT: 'Alguien cambió el evento recién. Cargamos la versión nueva: revisa y vuelve a guardar.',
  STALE_CONTINGENCY_SETTINGS: 'Alguien cambió la configuración recién. Cargamos la versión nueva.',
  EVENT_HAS_OPEN_INCIDENTS: 'Para cerrar el evento, todas sus emergencias deben tener cierre operativo.',
  ID_CONFLICT: 'Se repitió un identificador. Vuelve a intentarlo.',
};

export function contingencyErrorText(code: string | null | undefined, status?: number): string {
  if (code && CONTINGENCY_ERROR_TEXT[code]) return CONTINGENCY_ERROR_TEXT[code]!;
  if (status === 403) return 'No tienes permiso para hacer eso.';
  return 'No pudimos guardar. Revisa la conexión e inténtalo de nuevo.';
}
