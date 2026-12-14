import {
  CompassDirection,
  LocationPermission,
  MySafetyResponseDto,
  MyTrackingResponseDto,
  ResponderAlertCloseReason,
  ResponderAlertKind,
  ResponderAlertResponseDto,
  ResponderAlertStatus,
  ResponderCoverageResponseDto,
  ResponderPositionResponseDto,
  ResponderPositionsResponseDto,
  ResponderPositionStatus,
  ResponderSafetyResponseDto,
  SafetySettingsResponseDto,
  TrackingReason,
  TrackingSessionResponseDto,
  TrackingSettingsResponseDto,
  TrackingTestResponseDto,
} from 'src/app/core/api/operations/models';
import type { MapAreaTone, MapShape } from 'src/ui';

/** Posiciones de los voluntarios (contrato 57): nombres del front sobre los tipos generados. */
export type MyTracking = Readonly<MyTrackingResponseDto>;
export type TrackingSession = Readonly<TrackingSessionResponseDto>;
export type ResponderPositions = Readonly<ResponderPositionsResponseDto>;
export type ResponderPosition = Readonly<ResponderPositionResponseDto>;
export type ResponderCoverage = Readonly<ResponderCoverageResponseDto>;
export type TrackingTest = Readonly<TrackingTestResponseDto>;
export type TrackingSettings = Readonly<TrackingSettingsResponseDto>;
export type { LocationPermission, ResponderPositionStatus, TrackingReason };
/** Contrato 58: alertas de seguridad del personal. */
export type MySafety = Readonly<MySafetyResponseDto>;
export type ResponderSafety = Readonly<ResponderSafetyResponseDto>;
export type ResponderAlert = Readonly<ResponderAlertResponseDto>;
export type SafetySettings = Readonly<SafetySettingsResponseDto>;
export type { CompassDirection, ResponderAlertCloseReason, ResponderAlertKind, ResponderAlertStatus };

/** Lo que llega en `responder-positions.updated`: la última posición de cada uno. */
export type LivePosition = Readonly<{ firefighterId: string; lat: number; lng: number; at: string; accuracyM: number | null; batteryPct: number | null }>;

const STALE_MS = 2 * 60_000;
const LOST_MS = 10 * 60_000;

/**
 * El estado con la hora del front: el backend manda LIVE, pero sin un evento por el paso del tiempo, a los 2 minutos sin
 * posición pasa a STALE y a los 10 a LOST.
 */
export function statusAt(person: ResponderPosition, now = Date.now()): ResponderPositionStatus {
  if (person.status === 'ENDED' || person.status === 'PAUSED' || person.status === 'NO_PERMISSION') return person.status;
  if (!person.last) return person.status === 'WAITING' ? 'WAITING' : person.status;
  const age = now - new Date(person.last.at).getTime();
  if (age >= LOST_MS) return 'LOST';
  if (age >= STALE_MS) return 'STALE';
  return 'LIVE';
}

/** Ícono y texto de cada estado: nunca solo el color. */
export const STATUS_LABELS: Record<ResponderPositionStatus, string> = {
  LIVE: 'En vivo',
  STALE: 'Sin señal',
  LOST: 'Sin señal',
  PAUSED: 'En pausa',
  NO_PERMISSION: 'Sin permiso',
  WAITING: 'Esperando la primera posición',
  ENDED: 'Terminó',
};
export const STATUS_ICONS: Record<ResponderPositionStatus, string> = {
  LIVE: 'map-pin',
  STALE: 'clock',
  LOST: 'wifi-off',
  PAUSED: 'pause',
  NO_PERMISSION: 'triangle-alert',
  WAITING: 'loader',
  ENDED: 'circle-check',
};
const STATUS_TONES: Record<ResponderPositionStatus, MapAreaTone> = {
  LIVE: 'info',
  STALE: 'warning',
  LOST: 'alarm',
  PAUSED: 'inactive',
  NO_PERMISSION: 'inactive',
  WAITING: 'inactive',
  ENDED: 'inactive',
};
export const REASON_LABELS: Record<TrackingReason, string> = { GOING_TO_SCENE: 'Va al lugar', ON_SCENE: 'En el lugar', CHECK_IN: 'Marcó entrada', TEST: 'Prueba', FIRST_RESPONDER: 'Primer respondedor', GOING_TO_STATION: 'Va al cuartel' };
export const PERMISSION_LABELS: Record<LocationPermission, string> = { ALWAYS: 'Siempre', WHEN_IN_USE: 'Solo con la app abierta', DENIED: 'Sin permiso' };

const LOCALE = 'es-CL';

export function clockText(iso: string | null | undefined): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit', hour12: false });
}

/** «hace 40 s», «hace 6 min» o «hace 2 h». */
export function ageText(iso: string, now = Date.now()): string {
  const seconds = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (seconds < 60) return `hace ${seconds} s`;
  const minutes = Math.round(seconds / 60);
  return minutes < 60 ? `hace ${minutes} min` : `hace ${Math.floor(minutes / 60)} h`;
}

/** «Sin señal desde 14:32», «En pausa hasta 15:10», «En vivo · hace 20 s». */
export function statusText(person: ResponderPosition, now = Date.now()): string {
  const status = statusAt(person, now);
  switch (status) {
    case 'LIVE':
      return `En vivo · ${ageText(person.last!.at, now)}`;
    case 'STALE':
      return `Sin señal · ${ageText(person.last!.at, now)}`;
    case 'LOST':
      return `Sin señal desde ${clockText(person.last!.at)}`;
    case 'PAUSED':
      return `En pausa hasta ${clockText(person.pausedUntil)}`;
    case 'NO_PERMISSION':
      return 'Sin permiso de ubicación «Siempre»';
    case 'ENDED':
      return `Terminó ${clockText(person.endedAt)}`;
    default:
      return STATUS_LABELS[status];
  }
}

/** «JP» de «Juan Pérez». */
export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]!.toUpperCase())
    .join('');
}

/** Distancia aproximada en metros entre dos puntos. */
export function metersBetween(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLng = (b.lng - a.lng) * rad * Math.cos(((a.lat + b.lat) / 2) * rad);
  return Math.sqrt(dLat * dLat + dLng * dLng) * 6_371_000;
}

/**
 * La capa «Voluntarios» del mapa táctico: cada uno con sus iniciales en un círculo, y su rastro punteado. El estado va en
 * el texto («Sin señal desde 14:32»); quien terminó o no tiene posición no se dibuja.
 */
export function responderShapes(people: readonly ResponderPosition[], now = Date.now(), selectedId: string | null = null): MapShape[] {
  const shapes: MapShape[] = [];
  for (const person of people) {
    const status = statusAt(person, now);
    if (!person.last || status === 'ENDED') continue;
    // Contrato 58: el SOS y la inmovilidad en rojo, fuera del sector en naranjo; siempre con su texto.
    const safety = safetyText(person.safety, now);
    const tone: MapAreaTone = person.safety?.sos || person.safety?.immobileSince ? 'alarm' : person.safety?.outsideSector || person.safety?.asking ? 'warning' : STATUS_TONES[status];
    if (person.trail.length > 1)
      shapes.push({ id: `responder-trail:${person.firefighterId}`, geometry: { type: 'LineString', points: person.trail.map((p) => ({ lat: p.lat, lng: p.lng })) }, tone, dashed: true });
    shapes.push({
      id: `responder:${person.firefighterId}`,
      geometry: { type: 'Point', point: { lat: person.last.lat, lng: person.last.lng } },
      // Contrato 60: el primer respondedor va con «PR» en vez de sus iniciales.
      letter: person.reason === 'FIRST_RESPONDER' ? 'PR' : initials(person.name),
      label: `${person.name} · ${person.reason === 'FIRST_RESPONDER' ? 'Primer respondedor · ' : ''}${safety ? safety + ' · ' : ''}${statusText(person, now)}`,
      tone,
      selected: person.firefighterId === selectedId,
    });
  }
  return shapes;
}

/** Suma las posiciones del evento en vivo: mueve el punto y alarga el rastro (sin volver a pedir la lista). */
export function applyLive(data: ResponderPositions, live: readonly LivePosition[], trailMinutes: number): ResponderPositions {
  const byId = new Map(live.map((p) => [p.firefighterId, p]));
  const cutoff = Date.now() - trailMinutes * 60_000;
  return {
    ...data,
    people: data.people.map((person) => {
      const p = byId.get(person.firefighterId);
      if (!p || (person.last && new Date(p.at) <= new Date(person.last.at))) return person;
      const trail = [...person.trail, { at: p.at, lat: p.lat, lng: p.lng }].filter((t) => new Date(t.at).getTime() >= cutoff);
      return {
        ...person,
        status: person.status === 'WAITING' || person.status === 'STALE' || person.status === 'LOST' ? 'LIVE' : person.status,
        last: { at: p.at, lat: p.lat, lng: p.lng, accuracyM: p.accuracyM, batteryPct: p.batteryPct },
        trail,
      };
    }),
  };
}

/** firefighterId → «Ubicación: en vivo · hace 20 s», para el control de personal y el MAYDAY. */
export function lastSeenTexts(people: readonly ResponderPosition[], now = Date.now()): Readonly<Record<string, string>> {
  return Object.fromEntries(
    people
      .filter((p) => p.last || p.status === 'PAUSED' || p.status === 'NO_PERMISSION')
      .map((p) => {
        // Contrato 58: la marca de seguridad va delante («SOS desde su celular · …», «Inmóvil · …»).
        const safety = safetyText(p.safety, now);
        return [p.firefighterId, `${safety ? safety[0]!.toUpperCase() + safety.slice(1) + ' · ' : ''}Ubicación: ${statusText(p, now).toLowerCase()}`];
      }),
  );
}

// ---------- Contrato 58: inmovilidad, salida del sector y SOS ----------

export const DIRECTION_LABELS: Record<CompassDirection, string> = { N: 'al norte', NE: 'al noreste', E: 'al este', SE: 'al sureste', S: 'al sur', SW: 'al suroeste', W: 'al oeste', NW: 'al noroeste' };

/** «120 m al norte». */
export function outsideText(outside: Readonly<{ distanceM: number | null; direction: CompassDirection | null }>): string {
  return [outside.distanceM !== null ? `${Math.round(outside.distanceM)} m` : null, outside.direction ? DIRECTION_LABELS[outside.direction] : null].filter(Boolean).join(' ');
}

/** «hace 4 min» como «4 min», para «sin moverse hace 4 min». */
function minutesSince(iso: string, now: number): number {
  return Math.max(0, Math.round((now - new Date(iso).getTime()) / 60_000));
}

/** Lo que el mando ve de la seguridad de una persona en el mapa y el control de personal; nulo si no hay nada. */
export function safetyText(safety: ResponderSafety | null | undefined, now = Date.now()): string | null {
  if (!safety) return null;
  const parts: string[] = [];
  if (safety.sos) parts.push('SOS desde su celular');
  if (safety.immobileSince) parts.push(`inmóvil · sin moverse hace ${minutesSince(safety.immobileSince, now)} min`);
  else if (safety.asking) parts.push('se le pregunta «¿Estás bien?»');
  if (safety.outsideSector) parts.push(`fuera del ${safety.outsideSector.sectorName} · ${outsideText(safety.outsideSector)}`);
  return parts.length ? parts.join(' · ') : null;
}

export const ALERT_KIND_LABELS: Record<ResponderAlertKind, string> = { IMMOBILE: 'Inmóvil', LEFT_SECTOR: 'Fuera del sector', SOS: 'SOS' };
export const ALERT_KIND_ICONS: Record<ResponderAlertKind, string> = { IMMOBILE: 'hourglass', LEFT_SECTOR: 'log-out', SOS: 'siren' };
export const ALERT_STATUS_LABELS: Record<ResponderAlertStatus, string> = { ASKING: 'Preguntando «¿Estás bien?»', OPEN: 'Abierta', ANSWERED: 'Respondió «Estoy bien»', CLOSED: 'Cerrada', MAYDAY: 'MAYDAY declarado' };
export const CLOSE_REASON_LABELS: Record<ResponderAlertCloseReason, string> = {
  COMMAND: '«Está bien» del mando',
  MOVED: 'Se movió',
  RETURNED: 'Volvió al sector',
  SECTOR_CHANGED: 'Cambió de sector',
  SESSION_ENDED: 'Terminó su ubicación',
  MAYDAY_RESOLVED: 'Terminó el MAYDAY',
};

export function alertIsOpen(alert: ResponderAlert): boolean {
  return alert.status === 'ASKING' || alert.status === 'OPEN';
}

/** «J. Pérez sin moverse hace 4 min · sin respuesta», «J. Pérez salió del Sector A · 120 m al norte», «SOS de J. Pérez». */
export function alertTitle(alert: ResponderAlert, now = Date.now()): string {
  const drill = alert.isDrill ? 'SIMULACRO · ' : '';
  switch (alert.kind) {
    case 'IMMOBILE':
      return `${drill}${alert.name} sin moverse hace ${minutesSince(alert.since, now)} min${alert.status === 'ASKING' ? ' · se le pregunta' : alert.status === 'OPEN' ? ' · sin respuesta' : ''}`;
    case 'LEFT_SECTOR':
      return `${drill}${alert.name} salió del ${alert.sectorName ?? 'sector'}${alert.distanceM !== null ? ' · ' + outsideText(alert) : ''}`;
    case 'SOS':
      return `${drill}SOS de ${alert.name} desde su celular`;
  }
}

/** «B-1 · Sector A · desde 14:32» y, si está cerrada, por qué. */
export function alertDetail(alert: ResponderAlert): string {
  const closed = alert.status === 'CLOSED' && alert.closeReason ? CLOSE_REASON_LABELS[alert.closeReason] : !alertIsOpen(alert) ? ALERT_STATUS_LABELS[alert.status] : null;
  return [alert.vehicleCode, alert.kind !== 'LEFT_SECTOR' ? alert.sectorName : null, `desde ${clockText(alert.since)}`, closed ? `${closed}${alert.closedAt ? ' ' + clockText(alert.closedAt) : ''}` : null, alert.note ? `«${alert.note}»` : null]
    .filter(Boolean)
    .join(' · ');
}
