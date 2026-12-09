import {
  FirstResponderAedResponseDto,
  FirstResponderAnswerResponseDto,
  FirstResponderCallOrigin,
  FirstResponderCallStatus,
  FirstResponderCloseReason,
  FirstResponderEventType,
  FirstResponderIneligibility,
  FirstResponderPersonResponseDto,
  FirstResponderResponse,
  FirstResponderSettingsResponseDto,
  IncidentFirstRespondersResponseDto,
  MyFirstResponderCallResponseDto,
  MyFirstResponderResponseDto,
} from 'src/app/core/api/operations/models';
import { readApiError } from 'src/app/core/utils';

/** Primer respondedor cercano con DEA (contrato 60, T-069): nombres del front sobre los tipos generados. */
export type MyFirstResponder = Readonly<MyFirstResponderResponseDto>;
export type FirstResponderCall = Readonly<MyFirstResponderCallResponseDto>;
export type FirstResponderAed = Readonly<FirstResponderAedResponseDto>;
export type FirstResponderAnswer = Readonly<FirstResponderAnswerResponseDto>;
export type IncidentFirstResponders = Readonly<IncidentFirstRespondersResponseDto>;
export type FirstResponderPerson = Readonly<FirstResponderPersonResponseDto>;
export type FirstResponderSettings = Readonly<FirstResponderSettingsResponseDto>;
export type { FirstResponderCallOrigin, FirstResponderCallStatus, FirstResponderCloseReason, FirstResponderEventType, FirstResponderIneligibility, FirstResponderResponse };

export type LatLng = Readonly<{ lat: number; lng: number }>;

// ---------- La regla compartida (libs/operations/database/src/rules/first-responder.ts del backend, tal cual) ----------

/** Una ubicación propia más vieja que esto no cuenta: decide el cuartel. */
export const FIRST_RESPONDER_LOCATION_MAX_AGE_MS = 15 * 60_000;
/** El DEA que alarga el camino más que esto no está «en el camino». */
export const FIRST_RESPONDER_AED_MAX_DETOUR_METERS = 400;
/** Dos desvíos con menos diferencia que esto empatan: gana el público y después el disponible. */
export const FIRST_RESPONDER_AED_TIE_METERS = 50;
/** A pie, rápido. */
export const FIRST_RESPONDER_WALK_MPS = 1.3;
export const FIRST_RESPONDER_RANGES = { radiusMeters: [300, 3000], enough: [1, 5] } as const;

/** Haversine en metros (la misma del backend, `aedDistanceMeters`). */
export function distanceMeters(a: LatLng, b: LatLng): number {
  const rad = (degrees: number) => (degrees * Math.PI) / 180;
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 2 * 6_371_008.8 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * Si el celular suena (opción A con C de respaldo): con una ubicación propia de 15 minutos o menos, si está dentro del
 * radio; sin ella, si el cuartel de su compañía está dentro del radio.
 */
export function firstResponderShouldRing(input: Readonly<{ scene: LatLng; radiusMeters: number; stationWithin: boolean; me: (LatLng & Readonly<{ at: Date }>) | null; now: Date }>): boolean {
  if (input.me && input.now.getTime() - input.me.at.getTime() <= FIRST_RESPONDER_LOCATION_MAX_AGE_MS) return distanceMeters(input.me, input.scene) <= input.radiusMeters;
  return input.stationWithin;
}

export type AedCandidate = Readonly<{ id: string; lat: number; lng: number; openNow: boolean | null; access: FirstResponderAed['access']; status: FirstResponderAed['status'] }>;

/**
 * El DEA en el camino: sin los cerrados (`openNow: false`) ni los fuera de servicio; el que menos alarga el camino
 * (d(yo, DEA) + d(DEA, lugar) − d(yo, lugar)), hasta 400 m; un empate de menos de 50 m va al público y después al
 * disponible. Sin mi ubicación: el más cercano al lugar. `null`: ninguno.
 */
export function firstResponderAed<T extends AedCandidate>(me: LatLng | null, scene: LatLng, candidates: readonly T[]): (T & Readonly<{ detourM: number; fromMeM: number | null }>) | null {
  const usable = candidates.filter((aed) => aed.openNow !== false && aed.status !== 'OUT_OF_SERVICE');
  if (!usable.length) return null;
  const direct = me ? distanceMeters(me, scene) : 0;
  const scored = usable.map((aed) => {
    const toScene = distanceMeters(aed, scene);
    const fromMe = me ? distanceMeters(me, aed) : null;
    return { aed, fromMe, detour: fromMe === null ? toScene : fromMe + toScene - direct };
  });
  const near = me ? scored.filter((item) => item.detour <= FIRST_RESPONDER_AED_MAX_DETOUR_METERS) : scored;
  if (!near.length) return null;
  const rank = (item: (typeof scored)[number]) => (item.aed.access === 'PUBLIC' ? 0 : 2) + (item.aed.status === 'AVAILABLE' ? 0 : 1);
  const best = near.reduce((winner, item) => {
    if (Math.abs(item.detour - winner.detour) < FIRST_RESPONDER_AED_TIE_METERS) return rank(item) < rank(winner) ? item : winner;
    return item.detour < winner.detour ? item : winner;
  });
  return { ...best.aed, detourM: Math.round(best.detour), fromMeM: best.fromMe === null ? null : Math.round(best.fromMe) };
}

/** Minutos a pie hasta el lugar (pasando por el DEA si lo lleva). */
export function firstResponderEtaMinutes(distanceM: number, detourM = 0): number {
  return Math.max(1, Math.ceil((distanceM + detourM) / FIRST_RESPONDER_WALK_MPS / 60));
}

/** Los candidatos del aviso con su punto aplanado, para la regla. */
export function aedCandidates(call: FirstResponderCall): (FirstResponderAed & AedCandidate)[] {
  return call.aeds.map((aed) => ({ ...aed, lat: aed.point.lat, lng: aed.point.lng }));
}

// ---------- Textos ----------

/** «450 m» o «1,2 km». */
export function metersText(value: number): string {
  return value >= 1000 ? `${(value / 1000).toFixed(1).replace('.', ',')} km` : `${Math.round(value)} m`;
}

export const RESPONSE_LABELS: Record<FirstResponderResponse, string> = { GOING: 'Va', GOING_WITH_AED: 'Va con el DEA', NOT_AVAILABLE: 'No puede' };
export const CALL_STATUS_LABELS: Record<FirstResponderCallStatus, string> = { OPEN: 'Avisando', ENOUGH: 'Ya van suficientes', CLOSED: 'Cerrado' };
export const ORIGIN_LABELS: Record<FirstResponderCallOrigin, string> = { AUTO: 'Automático por la clave', MANUAL: 'Avisado por la central' };
export const CLOSE_REASON_LABELS: Record<FirstResponderCloseReason, string> = {
  VEHICLE_ON_SCENE: 'Llegó el primer carro (6-3)',
  INCIDENT_CLOSED: 'Se cerró la emergencia',
  TIMEOUT: 'Pasó una hora',
  CANCELLED: 'Cancelado por la central',
};
export const INELIGIBILITY_LABELS: Record<FirstResponderIneligibility, string> = {
  NOT_OPTED_IN: 'No lo has aceptado.',
  NO_COURSE: 'No tienes un curso o una especialidad vigente de los que habilita el cuerpo.',
  NO_PUSH_DEVICE: 'No tienes un celular con notificaciones registrado. Abre GERAB en tu celular.',
  NOT_CONFIGURED: 'El cuerpo no usa los primeros respondedores.',
};

/** «Paro a 450 m» o, sin mi ubicación, «Paro cerca de tu cuartel». */
export function callTitle(call: FirstResponderCall, distanceM: number | null): string {
  const what = call.typeName ?? 'Emergencia';
  return distanceM === null ? `${what} cerca de tu cuartel` : `${what} a ${metersText(distanceM)}`;
}

/** «Abierto · L-V 9:00 a 21:00 · acceso público», con el horario y el acceso siempre dichos. */
export function aedAccessText(aed: Pick<FirstResponderAed, 'openNow' | 'hoursText' | 'access' | 'status'>): string {
  const parts: string[] = [];
  if (aed.openNow === null) parts.push('Horario no informado');
  else parts.push(aed.hoursText ? `Abierto · ${aed.hoursText}` : 'Abierto');
  parts.push(aed.access === 'RESTRICTED' ? 'acceso restringido: pedirlo en recepción' : 'acceso público');
  if (aed.status === 'UNKNOWN') parts.push('sin revisar');
  return parts.join(' · ');
}

/** «DEA a 120 m · Farmacia Cruz Verde» o, sin mi ubicación, «DEA a 80 m del lugar». */
export function aedTitle(aed: Pick<FirstResponderAed, 'name' | 'place'> & { fromMeM: number | null; toSceneM?: number }): string {
  const where = aed.fromMeM !== null ? `DEA a ${metersText(aed.fromMeM)}` : aed.toSceneM !== undefined ? `DEA a ${metersText(aed.toSceneM)} del lugar` : 'DEA';
  return `${where} · ${aed.name}${aed.place ? ', ' + aed.place : ''}`;
}

/** «Ya van 2 voluntarios. Gracias.» */
export function enoughText(count: number): string {
  return `Ya van ${count} voluntario${count === 1 ? '' : 's'}. Gracias.`;
}

/** «a 450 m · 6 min a pie», «en el lugar 14:32», «se retiró 14:40». */
export function personDetail(person: FirstResponderPerson): string {
  const clock = (iso: string) => new Date(iso).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', hour12: false });
  if (person.response === 'NOT_AVAILABLE') return `No puede · ${clock(person.respondedAt)}`;
  if (person.leftAt) return `Se retiró ${clock(person.leftAt)}`;
  const parts: string[] = [];
  if (person.arrivedAt) parts.push(`En el lugar ${clock(person.arrivedAt)}`);
  else {
    if (person.distanceM !== null) parts.push(`a ${metersText(person.distanceM)}`);
    if (person.etaMinutes !== null) parts.push(`${person.etaMinutes} min a pie`);
    if (!parts.length) parts.push(`Va desde ${clock(person.respondedAt)}`);
  }
  if (person.hasAedAt) parts.push(`tiene el DEA${person.aed ? ' de ' + person.aed.name : ''}`);
  else if (person.withAed) parts.push(`pasa por el DEA${person.aed ? ' de ' + person.aed.name : ''}`);
  return parts.join(' · ');
}

/** El error de una acción en lenguaje humano. */
export function firstResponderErrorText(error: unknown, fallback: string): string {
  const { status, code } = readApiError(error);
  if (status === 0 || status === -1) return 'No hay conexión. Inténtalo de nuevo.';
  switch (code) {
    case 'FIRST_RESPONDER_CLOSED':
      return 'El aviso ya se cerró: no hace falta.';
    case 'NOT_NOTIFIED':
      return 'Ese aviso no era para ti.';
    case 'NOT_ELIGIBLE':
      return 'Necesitas un curso o una especialidad vigente de los que habilita el cuerpo.';
    case 'FIRST_RESPONDER_DISABLED':
      return 'El cuerpo no tiene encendidos los primeros respondedores (Administración › Primeros respondedores).';
    case 'INCIDENT_WITHOUT_LOCATION':
      return 'La emergencia no tiene un punto en el mapa. Márcalo primero.';
    case 'INCIDENT_CLOSED':
      return 'La emergencia ya está cerrada.';
    case 'FIRST_RESPONDER_NOT_PAUSABLE':
      return 'Como primer respondedor tu ubicación no se pausa. Usa «Me retiro» si ya no vas.';
    case 'STALE_FIRST_RESPONDER_SETTINGS':
      return 'Otra persona cambió los ajustes. Se cargaron los últimos.';
    default:
      return fallback;
  }
}
