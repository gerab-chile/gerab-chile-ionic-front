import {
  LocationPermission,
  MyTrackingResponseDto,
  ResponderCoverageResponseDto,
  ResponderPositionResponseDto,
  ResponderPositionsResponseDto,
  ResponderPositionStatus,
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
export const REASON_LABELS: Record<TrackingReason, string> = { GOING_TO_SCENE: 'Va al lugar', ON_SCENE: 'En el lugar', CHECK_IN: 'Marcó entrada', TEST: 'Prueba' };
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
    if (person.trail.length > 1)
      shapes.push({ id: `responder-trail:${person.firefighterId}`, geometry: { type: 'LineString', points: person.trail.map((p) => ({ lat: p.lat, lng: p.lng })) }, tone: STATUS_TONES[status], dashed: true });
    shapes.push({
      id: `responder:${person.firefighterId}`,
      geometry: { type: 'Point', point: { lat: person.last.lat, lng: person.last.lng } },
      letter: initials(person.name),
      label: `${person.name} · ${statusText(person, now)}`,
      tone: STATUS_TONES[status],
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
  return Object.fromEntries(people.filter((p) => p.last || p.status === 'PAUSED' || p.status === 'NO_PERMISSION').map((p) => [p.firefighterId, `Ubicación: ${statusText(p, now).toLowerCase()}`]));
}
