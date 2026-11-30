import { ChipVariant } from 'src/ui';
import {
  AudiencePreviewResponseDto,
  InviteeResponseDto,
  MeetingAudienceRequestDto,
  MeetingChannel as MeetingChannelEnum,
  MeetingDress as MeetingDressEnum,
  MeetingKind as MeetingKindEnum,
  MeetingPosition as MeetingPositionEnum,
  MeetingResponse as MeetingResponseEnum,
  MeetingResponseDto,
  MeetingRollResponseDto,
  MeetingScope as MeetingScopeEnum,
  MeetingSettingsResponseDto,
  MeetingStatus as MeetingStatusEnum,
  MessageTemplateResponseDto,
  NoticeReaderResponseDto,
  NoticeResponseDto,
  TemplatePurpose as TemplatePurposeEnum,
  TemplateVariableResponseDto,
} from 'src/app/core/api/operations/models';

/** Citaciones y comunicados (contrato 45). Nombres del front sobre los tipos generados. */
export type Meeting = Readonly<MeetingResponseDto>;
export type MeetingRoll = Readonly<MeetingRollResponseDto>;
export type Invitee = Readonly<InviteeResponseDto>;
export type AudiencePreview = Readonly<AudiencePreviewResponseDto>;
export type Audience = MeetingAudienceRequestDto;
export type Notice = Readonly<NoticeResponseDto>;
export type NoticeReader = Readonly<NoticeReaderResponseDto>;
export type MessageTemplate = Readonly<MessageTemplateResponseDto>;
export type TemplateVariable = Readonly<TemplateVariableResponseDto>;
export type MeetingSettings = Readonly<MeetingSettingsResponseDto>;
export type MyMeetings = Readonly<{ items: readonly Meeting[]; pendingResponses: number; unreadNotices: number }>;

export type MeetingKind = `${MeetingKindEnum}`;
export type MeetingDress = `${MeetingDressEnum}`;
export type MeetingStatus = `${MeetingStatusEnum}`;
export type MeetingScope = `${MeetingScopeEnum}`;
export type MeetingPosition = `${MeetingPositionEnum}`;
export type MeetingChannel = `${MeetingChannelEnum}`;
export type MeetingAnswer = `${MeetingResponseEnum}`;
export type TemplatePurpose = `${TemplatePurposeEnum}`;

type Tag = Readonly<{ label: string; icon: string; tone: ChipVariant }>;

export const MEETING_KINDS: readonly { value: MeetingKind; label: string }[] = [
  { value: 'DIRECTORY_SESSION', label: 'Sesión de directorio' },
  { value: 'COMPANY_SESSION', label: 'Sesión de compañía' },
  { value: 'ACADEMY', label: 'Academia' },
  { value: 'CEREMONY', label: 'Ceremonia' },
  { value: 'FUNERAL', label: 'Funeral o romería' },
  { value: 'OTHER', label: 'Otro' },
];
export const KIND_LABEL = Object.fromEntries(MEETING_KINDS.map((k) => [k.value, k.label])) as Record<MeetingKind, string>;
/** Las sesiones llevan quórum. */
export const SESSION_KINDS: ReadonlySet<MeetingKind> = new Set(['DIRECTORY_SESSION', 'COMPANY_SESSION']);
/** Obligatoria por defecto (decisión 3). */
export const MANDATORY_BY_DEFAULT: ReadonlySet<MeetingKind> = new Set(['DIRECTORY_SESSION', 'COMPANY_SESSION', 'ACADEMY']);

export const MEETING_DRESSES: readonly { value: MeetingDress; label: string }[] = [
  { value: 'FULL_DRESS', label: 'Parada' },
  { value: 'HALF_DRESS', label: 'Media parada' },
  { value: 'WORK', label: 'Trabajo' },
  { value: 'CIVIL', label: 'Civil' },
];
export const DRESS_LABEL = Object.fromEntries(MEETING_DRESSES.map((d) => [d.value, d.label])) as Record<MeetingDress, string>;

export const SCOPES: readonly { value: MeetingScope; label: string }[] = [
  { value: 'ALL', label: 'Todo el cuerpo' },
  { value: 'DIRECTORY', label: 'Directorio' },
  { value: 'COMPANIES', label: 'Por compañía' },
];
export const POSITIONS: readonly { value: MeetingPosition; label: string }[] = [
  { value: 'DIRECTOR', label: 'Directores' },
  { value: 'CAPTAIN', label: 'Capitanes' },
  { value: 'SECRETARY', label: 'Secretarios' },
  { value: 'TREASURER', label: 'Tesoreros' },
  { value: 'LIEUTENANT', label: 'Tenientes' },
];
/** Recordatorios a quienes no han confirmado, en minutos antes del inicio. */
export const REMINDER_OPTIONS: readonly { value: number; label: string }[] = [
  { value: 2880, label: '48 h antes' },
  { value: 1440, label: '24 h antes' },
  { value: 120, label: '2 h antes' },
];

export const MEETING_STATUS: Record<MeetingStatus, Tag> = {
  DRAFT: { label: 'Borrador', icon: 'pencil', tone: 'neutral' },
  SENT: { label: 'Enviada', icon: 'send', tone: 'warning' },
  HELD: { label: 'Realizada', icon: 'circle-check', tone: 'success' },
  CANCELLED: { label: 'Anulada', icon: 'ban', tone: 'neutral' },
};

/** Mi respuesta, con texto e ícono. */
export function answerTag(answer: MeetingAnswer | null | undefined): Tag {
  if (answer === 'GOING') return { label: 'Voy', icon: 'circle-check', tone: 'success' };
  if (answer === 'NOT_GOING') return { label: 'No puedo', icon: 'x', tone: 'critical' };
  return { label: 'Sin responder', icon: 'hourglass', tone: 'warning' };
}

const WEEKDAYS = ['DOM', 'LUN', 'MAR', 'MIÉ', 'JUE', 'VIE', 'SÁB'];
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const LONG_WEEKDAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

export function clockOf(iso: string | null | undefined): string {
  return iso ? new Date(iso).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', hour12: false }) : '';
}

/** El bloque de fecha del mockup: «JUE» y «23». */
export function dateBlock(iso: string): { weekday: string; day: number } {
  const date = new Date(iso);
  return { weekday: WEEKDAYS[date.getDay()], day: date.getDate() };
}

/** «jueves 3 de diciembre». */
export function longDay(iso: string): string {
  const date = new Date(iso);
  return `${LONG_WEEKDAYS[date.getDay()]} ${date.getDate()} de ${MONTHS[date.getMonth()]}`;
}

/** «jue 03/12 · 20:00». */
export function meetingWhen(meeting: Pick<Meeting, 'startsAt' | 'endsAt'>): string {
  const date = new Date(meeting.startsAt);
  const day = `${WEEKDAYS[date.getDay()].toLowerCase()} ${String(date.getDate()).padStart(2, '0')}/${String(date.getMonth() + 1).padStart(2, '0')}`;
  return `${day} · ${clockOf(meeting.startsAt)}${meeting.endsAt ? ' a ' + clockOf(meeting.endsAt) : ''}`;
}

/** «6 de 10 confirmaron» (enviada) o «52 destinatarios» (borrador). */
export function followUpText(meeting: Meeting): string {
  if (meeting.status === 'DRAFT') return `${meeting.counts.invited} ${meeting.counts.invited === 1 ? 'destinatario' : 'destinatarios'}`;
  if (meeting.status === 'HELD') return `${meeting.counts.present} de ${meeting.counts.invited} presentes`;
  if (!meeting.asksConfirmation) return `${meeting.counts.invited} citados`;
  return `${meeting.counts.going} de ${meeting.counts.invited} confirmaron`;
}

/** «Quórum 12 · 14 confirmaron» con su estado (siempre con texto). */
export function quorumText(meeting: Meeting): string | null {
  const quorum = meeting.quorum;
  if (!quorum) return null;
  const count = quorum.basis === 'PRESENT' ? `${meeting.counts.present} presentes` : `${meeting.counts.going} confirmaron`;
  return `Quórum ${quorum.required} · ${count} · ${quorum.reached ? 'se alcanza' : 'no se alcanza todavía'}`;
}

/** «1ª Compañía» o «1ª y 2ª Compañía». */
export function companiesText(numbers: readonly number[]): string {
  if (!numbers.length) return '';
  const sorted = [...numbers].sort((a, b) => a - b).map((n) => `${n}ª`);
  return `${sorted.length > 1 ? sorted.slice(0, -1).join(', ') + ' y ' + sorted.at(-1) : sorted[0]} Compañía`;
}

/** Reemplaza `{{variable}}` con su valor. Una variable sin valor queda tal cual, para que se note. */
export function fillTemplate(text: string, values: Readonly<Record<string, string>>): string {
  return text.replace(/\{\{(\w+)\}\}/g, (match, key: string) => values[key] || match);
}

/** Los valores de las variables (contrato 45) a partir de lo que tiene la citación o el comunicado. */
export function templateValues(input: {
  startsAt?: string | null;
  endsAt?: string | null;
  place?: string | null;
  dress?: MeetingDress | null;
  kind?: MeetingKind | null;
  companies?: string;
  tenantName?: string;
  convoker?: string;
}): Record<string, string> {
  const at = input.startsAt ? new Date(input.startsAt) : new Date();
  return {
    fecha: input.startsAt ? longDay(input.startsAt) : '',
    hora: input.startsAt ? clockOf(input.startsAt) : '',
    hora_termino: input.endsAt ? clockOf(input.endsAt) : '',
    lugar: input.place ?? '',
    tenida: input.dress ? DRESS_LABEL[input.dress] : '',
    tipo: input.kind ? KIND_LABEL[input.kind] : '',
    compania: input.companies ?? '',
    cuerpo: input.tenantName ?? '',
    quien_cita: input.convoker ?? '',
    mes: MONTHS[at.getMonth()],
    anio: String(at.getFullYear()),
  };
}

/** Errores del contrato 45 en lenguaje humano. */
export function meetingErrorText(code: string | null | undefined, status: number, details?: Readonly<Record<string, unknown>> | null): string {
  switch (code) {
    case 'MEETING_NOT_SENT':
      return 'Esa citación todavía no se envía.';
    case 'MEETING_CANCELLED':
      return 'Esa citación se anuló.';
    case 'RESPONSE_CLOSED':
      return 'Ya empezó: avisa a quien cita.';
    case 'NOT_INVITED':
      return 'No estás citado a esta citación.';
    case 'EMPTY_AUDIENCE':
      return 'No hay destinatarios con esos filtros.';
    case 'REMINDER_TOO_SOON': {
      const minutes = Math.ceil(Number(details?.['retryAfterSeconds'] ?? 1800) / 60);
      return `Ya se recordó hace poco. Prueba en ${minutes} ${minutes === 1 ? 'minuto' : 'minutos'}.`;
    }
    case 'ROLL_CLOSED':
      return 'La lista ya está cerrada.';
    case 'PERIOD_CLOSED':
      return 'Ese año ya se cerró. Pide que lo reabran.';
    case 'STALE_UPDATE':
      return 'Otra persona hizo cambios. Se cargó lo último; revisa y vuelve a intentar.';
    case 'UNKNOWN_TEMPLATE_VARIABLE': {
      const variables = (details?.['variables'] as string[] | undefined) ?? [];
      return `Variable desconocida: ${variables.join(', ') || 'revisa las llaves {{ }}'}. Usa solo las de la lista.`;
    }
    case 'ID_CONFLICT':
      return 'Ese registro ya existe con otros datos. Recarga y vuelve a intentar.';
    case 'PERMISSION_DENIED':
    case 'FORBIDDEN':
      return 'No tienes permiso para citar a ese grupo.';
    case 'VALIDATION_ERROR':
      return 'Revisa los datos: falta el título o la fecha ya pasó.';
  }
  if (status === 0) return 'No hay conexión. Vuelve a intentarlo al recuperarla.';
  if (status === 403) return 'No tienes permiso para hacer esto.';
  if (status === 404) return 'No encontramos esa citación.';
  if (status === 413) return 'El archivo pesa más de 10 MB.';
  return 'No se pudo completar. Vuelve a intentarlo.';
}
