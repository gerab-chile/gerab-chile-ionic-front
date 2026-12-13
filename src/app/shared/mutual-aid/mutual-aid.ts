import {
  CodeMatch,
  CommonCodeResponseDto,
  IncidentMutualAidResponseDto,
  MutualAidAgreementResponseDto,
  MutualAidAgreementStatus,
  MutualAidNeedResponseDto,
  MutualAidRequestResponseDto,
  MutualAidSettingsResponseDto,
  MutualAidSideResponseDto,
  MutualAidStatus,
  MutualAidUnitResponseDto,
  MutualAidUnitStatus,
  MutualAidKind,
  MutualAidSearchSummaryResponseDto,
  MutualAidViewResponseDto,
  SearchCapability,
  VehicleType,
} from 'src/app/core/api/operations/models';
import { readApiError } from 'src/app/core/utils';
import { ChipVariant } from 'src/ui';

/** Apoyo entre cuerpos (contrato 61, T-066): nombres del front sobre los tipos generados. */
export type MutualAidAgreement = Readonly<MutualAidAgreementResponseDto>;
export type MutualAidSide = Readonly<MutualAidSideResponseDto>;
export type MutualAidRequest = Readonly<MutualAidRequestResponseDto>;
export type MutualAidUnit = Readonly<MutualAidUnitResponseDto>;
export type MutualAidNeed = Readonly<MutualAidNeedResponseDto>;
export type MutualAidView = Readonly<MutualAidViewResponseDto>;
export type MutualAidSettings = Readonly<MutualAidSettingsResponseDto>;
export type IncidentMutualAid = Readonly<IncidentMutualAidResponseDto>;
export type CommonCode = Readonly<CommonCodeResponseDto>;
export type MutualAidSearchSummary = Readonly<MutualAidSearchSummaryResponseDto>;
export type { CodeMatch, MutualAidAgreementStatus, MutualAidKind, MutualAidStatus, MutualAidUnitStatus, SearchCapability };

/** Lo que se puede pedir: un tipo de carro o la brigada forestal (especialidad `WILDLAND`). */
export type NeedKey = VehicleType | 'WILDLAND';
export const NEED_OPTIONS: readonly Readonly<{ key: NeedKey; label: string }>[] = [
  { key: 'PUMP', label: 'Bomba' },
  { key: 'TANKER', label: 'Aljibe' },
  { key: 'LADDER', label: 'Escala' },
  { key: 'RESCUE', label: 'Rescate' },
  { key: 'WILDLAND', label: 'Brigada forestal' },
  { key: 'COMMAND', label: 'Mando' },
  { key: 'SPECIALTY', label: 'Especialidad' },
];
export const MAX_NEED_COUNT = 10;

// ---------- Búsqueda conjunta (contrato 62) ----------
/** En una búsqueda se piden personas por capacidad, cada una una vez. */
export const CAPABILITY_OPTIONS: readonly Readonly<{ key: SearchCapability; label: string }>[] = [
  { key: 'FOOT', label: 'A pie' },
  { key: 'K9', label: 'K9 (perros)' },
  { key: 'DRONE', label: 'Dron' },
  { key: 'WATER', label: 'Acuático' },
  { key: 'HORSE', label: 'A caballo' },
  { key: 'TECHNICAL_RESCUE', label: 'Rescate técnico' },
];
export const CAPABILITY_LABELS = Object.fromEntries(CAPABILITY_OPTIONS.map((option) => [option.key, option.label])) as Record<SearchCapability, string>;
/** Por capacidad, en el pedido (backend: 1 a 50). */
export const MAX_SEARCH_PEOPLE = 50;
/** En la respuesta de B (backend: 1 a 200). */
export const MAX_ANSWER_PEOPLE = 200;

export function isSearchRequest(request: Pick<MutualAidRequest, 'kind'>): boolean {
  return request.kind === 'SEARCH';
}

/** Las capacidades en el formato del backend (`kind: SEARCH`). */
export function searchNeedsBody(needs: ReadonlyMap<SearchCapability, number>): { capability: SearchCapability; people: number }[] {
  return [...needs.entries()].filter(([, people]) => people > 0).map(([capability, people]) => ({ capability, people }));
}

/** Las capacidades que pidió A, para marcarlas de entrada en la respuesta de B. */
export function requestedCapabilities(request: Pick<MutualAidRequest, 'needs'>): SearchCapability[] {
  return request.needs.map((need) => need.capability).filter((capability): capability is SearchCapability => !!capability);
}

/** «8 en terreno · 2 descansando · 3 equipos · 22 horas-hombre» o «Terminó 18:05». */
export function searchSummaryText(search: MutualAidSearchSummary | null): string | null {
  if (!search) return null;
  if (search.endedAt) return `Terminó ${clock(search.endedAt)} · ${search.peopleTotal} ${search.peopleTotal === 1 ? 'persona' : 'personas'} · ${hoursText(search.personHours)} horas-hombre`;
  if (!search.firstCheckInAt) return 'Todavía no entra nadie a terreno.';
  return [
    `${search.inField} en terreno`,
    search.resting ? `${search.resting} descansando` : null,
    `${search.teams} ${search.teams === 1 ? 'equipo' : 'equipos'}`,
    `${hoursText(search.personHours)} horas-hombre`,
    `primera entrada ${clock(search.firstCheckInAt)}`,
  ]
    .filter(Boolean)
    .join(' · ');
}

function hoursText(hours: number): string {
  return hours.toLocaleString('es-CL', { maximumFractionDigits: 1 });
}

export const VEHICLE_TYPE_LABELS: Record<VehicleType, string> = {
  PUMP: 'Bomba',
  LADDER: 'Escala',
  RESCUE: 'Rescate',
  TANKER: 'Aljibe',
  COMMAND: 'Mando',
  SPECIALTY: 'Especialidad',
};

export const AGREEMENT_STATUS: Record<
  MutualAidAgreementStatus,
  Readonly<{ label: string; variant: ChipVariant; icon: string }>
> = {
  PENDING: { label: 'Invitación pendiente', variant: 'warning', icon: 'hourglass' },
  ACTIVE: { label: 'Activo', variant: 'success', icon: 'handshake' },
  SUSPENDED: { label: 'Suspendido', variant: 'neutral', icon: 'pause' },
  ENDED: { label: 'Terminado', variant: 'neutral', icon: 'x' },
};

export const REQUEST_STATUS: Record<
  MutualAidStatus,
  Readonly<{ label: string; variant: ChipVariant; icon: string }>
> = {
  REQUESTED: { label: 'Esperando respuesta', variant: 'warning', icon: 'hourglass' },
  ACCEPTED: { label: 'Aceptado', variant: 'success', icon: 'check' },
  PARTIAL: { label: 'Aceptado en parte', variant: 'info', icon: 'check' },
  REJECTED: { label: 'Rechazado', variant: 'critical', icon: 'ban' },
  CANCELLED: { label: 'Cancelado', variant: 'neutral', icon: 'x' },
  ENDED: { label: 'Terminado', variant: 'neutral', icon: 'flag' },
};

export const UNIT_STATUS: Record<
  MutualAidUnitStatus,
  Readonly<{ label: string; variant: ChipVariant; icon: string }>
> = {
  DISPATCHED: { label: 'Despachado', variant: 'neutral', icon: 'bell' },
  EN_ROUTE: { label: 'En camino (6-0)', variant: 'info', icon: 'truck' },
  ON_SCENE: { label: 'En el lugar (6-3)', variant: 'success', icon: 'map-pin-check' },
  LEFT: { label: 'Se retiró (6-9)', variant: 'neutral', icon: 'log-out' },
};

export const MATCH_LABELS: Record<CodeMatch, string> = {
  STANDARD: 'Misma clave común',
  PARENT: 'Por la clave madre',
  ACTION: 'Por lo que hace',
  NAME: 'Sin equivalencia: se muestra el nombre',
};

/** Abiertos: los que todavía piden atención o tienen carros en camino o en el lugar. */
export function requestIsOpen(request: Pick<MutualAidRequest, 'status'>): boolean {
  return request.status === 'REQUESTED' || request.status === 'ACCEPTED' || request.status === 'PARTIAL';
}

/** «Sin respuesta · llamar a la central de Cuerpo B»: desde `callSuggestedAt` (3 min), mientras siga sin respuesta. */
export function shouldCall(request: Pick<MutualAidRequest, 'status' | 'callSuggestedAt'>, now: number): boolean {
  return request.status === 'REQUESTED' && new Date(request.callSuggestedAt).getTime() <= now;
}

/** Un carro sigue en el apoyo mientras no se retira ni lo liberan. */
export function unitIsActive(unit: Pick<MutualAidUnit, 'status' | 'releasedAt'>): boolean {
  return unit.status !== 'LEFT' && !unit.releasedAt;
}

/** «N° 211» o «S-12». */
export function incidentNumberText(incident: Readonly<{ number: number; drill: boolean }>): string {
  return incident.drill ? `S-${incident.number}` : `N° ${incident.number}`;
}

export function clock(iso: string | null | undefined): string {
  return iso ? new Date(iso).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', hour12: false }) : '';
}

/** «hace 4 min», «hace 1 h 10 min». */
export function agoText(iso: string, now: number): string {
  const minutes = Math.max(0, Math.round((now - new Date(iso).getTime()) / 60_000));
  if (minutes < 1) return 'recién';
  if (minutes < 60) return `hace ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  return `hace ${hours} h${minutes % 60 ? ' ' + (minutes % 60) + ' min' : ''}`;
}

/** «Pedido 14:05 · urgente · a 12 km». */
export function requestMeta(request: MutualAidRequest): string {
  return [
    `Pedido ${clock(request.requestedAt)}`,
    request.urgent ? 'urgente' : null,
    request.distanceKm !== null
      ? `a ${request.distanceKm.toLocaleString('es-CL', { maximumFractionDigits: 1 })} km`
      : null,
    request.requestedBy ? `por ${request.requestedBy}` : null,
  ]
    .filter(Boolean)
    .join(' · ');
}

/** «Aceptado 14:07 · emergencia N° 88 de Cuerpo B» o «Rechazado 14:09 · sin carros». */
export function answerText(request: MutualAidRequest): string | null {
  const answer = request.answer;
  if (!answer) return null;
  const head = `${answer.decision === 'ACCEPT' ? 'Aceptado' : 'Rechazado'} ${clock(answer.answeredAt)}`;
  if (request.kind === 'SEARCH' && answer.decision === 'ACCEPT') {
    return [
      head,
      answer.people ? `${answer.people} ${answer.people === 1 ? 'persona' : 'personas'}` : null,
      answer.capabilities.length ? answer.capabilities.map((capability) => CAPABILITY_LABELS[capability]).join(', ') : null,
      answer.etaMinutes !== null ? `llegan en ${answer.etaMinutes} min` : null,
      answer.supportIncidentNumber ? `su búsqueda N° ${answer.supportIncidentNumber}` : null,
    ]
      .filter(Boolean)
      .join(' · ');
  }
  return [head, answer.supportIncidentNumber ? `su emergencia N° ${answer.supportIncidentNumber}` : null, answer.reason]
    .filter(Boolean)
    .join(' · ');
}

/** «5 personas · a cargo Tte. Muñoz · 6-3 14:32 · retiro 18:05». */
export function unitDetail(unit: MutualAidUnit): string {
  return [
    `${unit.peopleCount} ${unit.peopleCount === 1 ? 'persona' : 'personas'}`,
    unit.leaderName ? `a cargo ${unit.leaderName}` : null,
    unit.enRouteAt ? `6-0 ${clock(unit.enRouteAt)}` : null,
    unit.arrivedAt ? `6-3 ${clock(unit.arrivedAt)}` : null,
    unit.leftAt ? `retiro ${clock(unit.leftAt)}` : null,
    unit.releasedAt ? `liberado ${clock(unit.releasedAt)}` : null,
  ]
    .filter(Boolean)
    .join(' · ');
}

/** Las necesidades en el formato del backend. */
export function needsBody(
  needs: ReadonlyMap<NeedKey, number>,
): { vehicleType?: VehicleType; specialtyKey?: string; count: number }[] {
  return [...needs.entries()]
    .filter(([, count]) => count > 0)
    .map(([key, count]) => (key === 'WILDLAND' ? { specialtyKey: 'WILDLAND', count } : { vehicleType: key, count }));
}

/** Cuántos carros (o, en una búsqueda, cuántas personas) se pidieron en total, para saber si B acepta en parte. */
export function neededCount(request: Pick<MutualAidRequest, 'needs' | 'kind'>): number {
  return request.needs.reduce((sum, need) => sum + (request.kind === 'SEARCH' ? need.people ?? 0 : need.count), 0);
}

/** «Apoyo a Cuerpo A · Emergencia N° 211 · 10-2-1 Incendio de pastizales». */
export function supportTitle(support: IncidentMutualAid): string {
  return `Apoyo a ${support.fromTenantName} · Emergencia ${incidentNumberText({
    number: support.incidentNumber,
    drill: support.drill,
  })}`;
}

/** El error de una acción en lenguaje humano. */
export function mutualAidErrorText(error: unknown, fallback: string): string {
  const { status, code } = readApiError(error);
  if (status === 0 || status === -1) return 'No hay conexión. Inténtalo de nuevo.';
  switch (code) {
    case 'NO_AGREEMENT':
      return 'No hay un convenio activo con ese cuerpo (Administración › Apoyo entre cuerpos).';
    case 'NOT_COMMANDER':
      return 'Solo la central o quien tiene el mando puede pedir, cancelar o liberar.';
    case 'INCIDENT_CLOSED':
      return 'La emergencia ya está cerrada.';
    case 'INCIDENT_WITHOUT_LOCATION':
      return 'La emergencia no tiene un punto en el mapa. Márcalo primero.';
    case 'MUTUAL_AID_CLOSED':
      return 'Ese pedido ya terminó o ya se respondió.';
    case 'VEHICLE_NOT_AVAILABLE':
      return 'Un carro elegido está fuera de servicio o en otra emergencia. Elige otro.';
    case 'AGREEMENT_EXISTS':
      return 'Ya hay un convenio con ese cuerpo.';
    case 'AGREEMENT_NOT_PENDING':
      return 'Esa invitación ya no está pendiente (o la enviaste tú).';
    case 'STALE_UPDATE':
    case 'STALE_MUTUAL_AID_SETTINGS':
      return 'Otra persona lo cambió. Se cargaron los últimos datos.';
    case 'HAS_STANDARD_CODE':
      return 'Esa clave viene de la plantilla: ya tiene su código común.';
    case 'UNKNOWN_COMMON_CODE':
      return 'Ese código no está en la plantilla.';
    case 'NOT_A_SEARCH':
      return 'Esta emergencia no es una búsqueda de personas.';
    case 'NOT_A_SEARCH_TYPE':
      return 'Esa clave no es de búsqueda de personas. Elige una de búsqueda.';
    case 'MANAGED_BY_MUTUAL_AID':
      return 'Lo administra el otro cuerpo.';
    default:
      return fallback;
  }
}
