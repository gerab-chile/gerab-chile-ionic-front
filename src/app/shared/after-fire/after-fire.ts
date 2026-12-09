import {
  DamageKind,
  DamageResponseDto,
  DamagesResponseDto,
  DamageStatus,
  ExposureResponseDto,
  HealthCheckResponseDto,
  HealthCheckStatus,
  HealthRecordResponseDto,
  HealthSummaryResponseDto,
  InjuryKind,
  ManualCostKind,
  Symptom,
  VehicleType,
  WildfireCostKind,
  WildfireCostSettingsResponseDto,
  WildfireQuestionAnswer,
  WildfireQuestionCode,
  WildfireQuestionResponseDto,
  WildfireReportResponseDto,
  WildfireReportRowResponseDto,
  WildfireReportStatus,
} from 'src/app/core/api/operations/models';
import type { ChipVariant, MapShape } from 'src/ui';

/** Después del incendio (contrato 56): nombres del front sobre los tipos generados. */
export type Damages = Readonly<DamagesResponseDto>;
export type Damage = Readonly<DamageResponseDto>;
export type WildfireReport = Readonly<WildfireReportResponseDto>;
export type WildfireReportRow = Readonly<WildfireReportRowResponseDto>;
export type WildfireCostSettings = Readonly<WildfireCostSettingsResponseDto>;
export type HealthCheck = Readonly<HealthCheckResponseDto>;
export type HealthSummary = Readonly<HealthSummaryResponseDto>;
export type HealthRecord = Readonly<HealthRecordResponseDto>;
export type Exposure = Readonly<ExposureResponseDto>;
export type WildfireQuestion = Readonly<WildfireQuestionResponseDto>;
export type {
  DamageKind,
  DamageStatus,
  HealthCheckStatus,
  InjuryKind,
  ManualCostKind,
  Symptom,
  VehicleType,
  WildfireCostKind,
  WildfireQuestionAnswer,
  WildfireQuestionCode,
  WildfireReportStatus,
};

export const DAMAGE_KINDS: readonly Readonly<{ value: DamageKind; label: string; icon: string }>[] = [
  { value: 'HOME', label: 'Vivienda', icon: 'house' },
  { value: 'OUTBUILDING', label: 'Bodega o galpón', icon: 'warehouse' },
  { value: 'BUSINESS', label: 'Comercio o industria', icon: 'building-2' },
  { value: 'CRITICAL_SITE', label: 'Escuela, posta u hogar', icon: 'school' },
  { value: 'OTHER', label: 'Otra', icon: 'square-dashed' },
];
export const DAMAGE_KIND_LABELS = Object.fromEntries(DAMAGE_KINDS.map((k) => [k.value, k.label])) as Record<DamageKind, string>;

/** El estado se lee por el ícono y el texto, nunca solo por el color. */
export const DAMAGE_STATUSES: readonly Readonly<{ value: DamageStatus; label: string; hint: string; icon: string; chip: ChipVariant }>[] = [
  { value: 'PROTECTED', label: 'Protegida', hint: 'El fuego llegó y se salvó.', icon: 'shield-check', chip: 'success' },
  { value: 'AFFECTED', label: 'Con daño', hint: 'Daño parcial, habitable o no.', icon: 'triangle-alert', chip: 'warning' },
  { value: 'DESTROYED', label: 'Destruida', hint: 'Se perdió.', icon: 'flame', chip: 'critical' },
];
export const DAMAGE_STATUS_LABELS = Object.fromEntries(DAMAGE_STATUSES.map((s) => [s.value, s.label])) as Record<DamageStatus, string>;

export const SYMPTOMS: readonly Readonly<{ value: Symptom; label: string }>[] = [
  { value: 'COUGH', label: 'Tos' },
  { value: 'EYES', label: 'Ojos irritados' },
  { value: 'HEADACHE', label: 'Dolor de cabeza' },
  { value: 'BREATHING', label: 'Me cuesta respirar' },
  { value: 'NAUSEA', label: 'Náuseas' },
  { value: 'OTHER', label: 'Otro' },
];
export const INJURY_KINDS: readonly Readonly<{ value: InjuryKind; label: string }>[] = [
  { value: 'BURN', label: 'Quemadura' },
  { value: 'CUT', label: 'Corte' },
  { value: 'SPRAIN', label: 'Torcedura' },
  { value: 'HEAT', label: 'Golpe de calor' },
  { value: 'SMOKE', label: 'Inhalación de humo' },
  { value: 'OTHER', label: 'Otra' },
];
export const INJURY_KIND_LABELS = Object.fromEntries(INJURY_KINDS.map((k) => [k.value, k.label])) as Record<InjuryKind, string>;
export const SYMPTOM_LABELS = Object.fromEntries(SYMPTOMS.map((s) => [s.value, s.label])) as Record<Symptom, string>;

export const VEHICLE_TYPE_LABELS: Record<VehicleType, string> = {
  PUMP: 'Bomba',
  LADDER: 'Escala',
  RESCUE: 'Rescate',
  TANKER: 'Aljibe',
  COMMAND: 'Mando',
  SPECIALTY: 'Especialidad',
};
export const COST_KIND_LABELS: Record<WildfireCostKind, string> = { VEHICLE_HOURS: 'Horas de carro', PERSON_HOURS: 'Horas-persona', WATER: 'Agua', KM: 'Kilómetros' };
export const MANUAL_COST_LABELS: Record<ManualCostKind, string> = { EXPENSE: 'Gasto real', VALUATION: 'Valorización' };
export const REPORT_STATUS_LABELS: Record<WildfireReportStatus, string> = { DRAFT: 'Borrador', CLOSED: 'Cerrado' };
export const QUESTION_ANSWERS: readonly Readonly<{ value: WildfireQuestionAnswer; label: string }>[] = [
  { value: 'YES', label: 'Sí' },
  { value: 'PARTIAL', label: 'En parte' },
  { value: 'NO', label: 'No' },
  { value: 'NA', label: 'No aplica' },
];
export const MATERIAL_REASON_LABELS: Record<string, string> = { LOST: 'Perdido', DAMAGED: 'Dañado', CONTAMINATED: 'Contaminado' };

/** Textos de los errores del contrato 56 (`code` de la respuesta). */
export const AFTER_FIRE_ERRORS: Record<string, string> = {
  REPORT_CLOSED: 'El informe ya se cerró. Reábrelo para cambiarlo.',
  STALE_UPDATE: 'Otra persona cambió esto. Se cargó lo último.',
  WILDFIRE_NOT_ACTIVE: 'Esta emergencia no tiene modo forestal.',
  INCIDENT_NOT_CLOSED: 'El informe se cierra después del cierre operativo.',
  HEALTH_CHECK_CLOSED: 'Ya pasó el plazo para responder. Habla con tu capitán.',
  DAMAGE_OUT_OF_RANGE: 'Ese punto está muy lejos del incendio.',
  DAMAGE_VOIDED: 'Ese registro está anulado.',
  DAMAGE_TOO_MANY_PHOTOS: 'Ya tiene 5 fotos.',
  ID_CONFLICT: 'Hubo un conflicto. Inténtalo de nuevo.',
  NOT_COMMANDER: 'Solo quien tomó el mando o cierra emergencias puede cambiar el informe.',
  MOVEMENT_ALREADY_VOIDED: 'Ese gasto está anulado.',
  REVIEW_COMPLETED: 'La revisión ya está terminada.',
};

export function afterFireErrorText(error: unknown, fallback = 'No se pudo guardar. Intenta de nuevo.'): string {
  const code = (error as { error?: { code?: string } })?.error?.code;
  if (code && AFTER_FIRE_ERRORS[code]) return AFTER_FIRE_ERRORS[code];
  if ((error as { status?: number })?.status === 0) return 'No hay conexión. Intenta de nuevo al recuperarla.';
  return fallback;
}

export function errorCode(error: unknown): string | null {
  return (error as { error?: { code?: string } })?.error?.code ?? null;
}

const LOCALE = 'es-CL';

/** «$1.250.000» (pesos enteros); null es «sin dato», nunca $0. */
export function money(amount: number | null | undefined): string {
  if (amount === null || amount === undefined) return 'sin dato';
  return `$${Math.round(amount).toLocaleString(LOCALE)}`;
}

/** «3 h 20 min» o «sin dato». */
export function minutesText(minutes: number | null | undefined): string {
  if (minutes === null || minutes === undefined) return 'sin dato';
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  if (!h) return `${m} min`;
  return m ? `${h} h ${m} min` : `${h} h`;
}

/** «12,5» con hasta un decimal, o «sin dato». */
export function numberText(value: number | null | undefined, unit = ''): string {
  if (value === null || value === undefined) return 'sin dato';
  return `${value.toLocaleString(LOCALE, { maximumFractionDigits: 1 })}${unit ? ' ' + unit : ''}`;
}

/** «14:32» (o «3 dic 14:32» si no es de hoy). */
export function clock(iso: string | null | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  const time = date.toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit', hour12: false });
  return date.toDateString() === new Date().toDateString() ? time : `${date.toLocaleDateString(LOCALE, { day: 'numeric', month: 'short' })} ${time}`;
}

/** «N° 245» o «S-12». */
export function incidentLabel(number: number, isDrill: boolean): string {
  return isDrill ? `S-${number}` : `N° ${number}`;
}

const DAMAGE_TONES = { PROTECTED: 'success', AFFECTED: 'warning', DESTROYED: 'alarm' } as const;
const DAMAGE_SYMBOLS = { PROTECTED: 'SAFETY_ZONE', AFFECTED: 'HAZARD', DESTROYED: 'FIRE' } as const;

/** La capa «Daños» del mapa táctico: la placa del estado y su texto. Los anulados no se dibujan. */
export function damageShapes(damages: readonly Damage[], selectedId: string | null = null): MapShape[] {
  return damages
    .filter((damage) => !damage.voided)
    .map((damage) => ({
      id: `damage:${damage.id}`,
      geometry: { type: 'Point' as const, point: damage.point },
      symbol: DAMAGE_SYMBOLS[damage.status],
      label: `${DAMAGE_KIND_LABELS[damage.kind]} · ${DAMAGE_STATUS_LABELS[damage.status]}`,
      tone: DAMAGE_TONES[damage.status],
      selected: damage.id === selectedId,
    }));
}
