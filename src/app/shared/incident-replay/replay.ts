import type {
  IncidentReplayExportResponseDto,
  IncidentReplayResponseDto,
  IncidentReplayTracksResponseDto,
  ReplayCommentResponseDto,
  ReplayExportNames,
  ReplayFreeTextMode,
  ReplayLogLineResponseDto,
  ReplayMilestoneResponseDto,
  ReplayMilestoneType,
  ReplayPersonRole,
  ReplaySettingsChangeResponseDto,
  ReplaySettingsResponseDto,
  ReplayVehicleResponseDto,
} from 'src/app/core/api/operations/models';
import type { TacticalMap, TacticalMark, TacticalWind } from 'src/app/shared/tactical-map';
import type { MapMarker, MapMarkerTone, MapPoint, MapShape } from 'src/ui';

export type { ReplayExportNames, ReplayFreeTextMode, ReplayMilestoneType, ReplayPersonRole };
export type IncidentReplay = Readonly<IncidentReplayResponseDto>;
export type IncidentReplayTracks = Readonly<IncidentReplayTracksResponseDto>;
export type ReplayLogLine = Readonly<ReplayLogLineResponseDto>;
export type ReplayMilestone = Readonly<ReplayMilestoneResponseDto>;
export type ReplayComment = Readonly<ReplayCommentResponseDto>;
export type ReplayVehicle = Readonly<ReplayVehicleResponseDto>;
export type ReplayExport = Readonly<IncidentReplayExportResponseDto>;
export type ReplaySettings = Readonly<ReplaySettingsResponseDto>;
export type ReplaySettingsChange = Readonly<ReplaySettingsChangeResponseDto>;

/** Un punto de un recorrido, con la hora ya en milisegundos para interpolar sin volver a leer la fecha. */
export type TrackPoint = Readonly<{ t: number; lat: number; lng: number }>;

/** Los saltos de la lámina: los hitos que se muestran como botones y como marcas de la barra. */
export const MILESTONE_SHORT: Readonly<Record<ReplayMilestoneType, string>> = {
  DISPATCH: 'Despacho',
  ARRIVAL: 'Llegada',
  COMMAND: 'Mando',
  MAYDAY: 'MAYDAY',
  MAYDAY_RESOLVED: 'MAYDAY resuelto',
  ACCOUNTABILITY: 'Control de personal',
  ZONE_CHANGE: 'Cambio de zona',
  CONTROLLED: 'Controlado',
  RETREAT: 'Retirada',
  CLOSED: 'Cierre',
  LAST_IN_STATION: 'Último en el cuartel',
};

/** Los hitos de riesgo van en color de alarma y con su ícono: nunca solo por el color. */
export function milestoneAlarm(type: ReplayMilestoneType): boolean {
  return type === 'MAYDAY' || type === 'RETREAT';
}

export const SPEEDS: readonly Readonly<{ value: number; label: string }>[] = [
  { value: 1, label: '×1' },
  { value: 4, label: '×4' },
  { value: 10, label: '×10' },
];
/** A ×1 avanza un minuto de la emergencia por cada segundo (como la lámina). */
export const MS_PER_SECOND_AT_X1 = 60_000;

export const FREE_TEXT_MODE_LABELS: Readonly<Record<ReplayFreeTextMode, string>> = { SHOW: 'Mostrarlas, con aviso', HIDE: 'Ocultarlas' };
export const EXPORT_NAMES_LABELS: Readonly<Record<ReplayExportNames, string>> = { ALLOWED: 'Con nombres, si tiene el permiso', WITHOUT_NAMES: 'Siempre sin nombres' };
export const RETENTION_RANGE = { min: 30, max: 1825, default: 730 } as const;

export const REPLAY_ERROR_TEXT: Readonly<Record<string, string>> = {
  INCIDENT_NOT_CLOSED: 'La repetición se abre con el cierre operativo. Mientras tanto, usa el tablero y el mapa en vivo.',
  NAMES_NOT_ALLOWED: 'No tienes permiso para ver los nombres.',
  EXPORT_NAMES_DISABLED: 'El cuerpo exporta el registro siempre sin nombres.',
  INVALID_REPLAY_AT: 'Ese momento queda fuera de la emergencia.',
  REVIEW_COMPLETED: 'La revisión está cerrada. Reábrela para comentar.',
  REVIEW_NOT_FOUND: 'Esta emergencia todavía no tiene revisión.',
  STALE_REPLAY_SETTINGS: 'Alguien cambió estos ajustes recién. Cargamos lo vigente: revisa y vuelve a guardar.',
  ID_CONFLICT: 'Se repitió un identificador. Vuelve a intentarlo.',
};

export function replayErrorText(code: string | null | undefined, status?: number): string {
  if (code && REPLAY_ERROR_TEXT[code]) return REPLAY_ERROR_TEXT[code]!;
  if (status === 404) return 'No encontramos esta emergencia o no tienes acceso a su repetición.';
  if (status === 403) return 'No tienes permiso para ver la repetición.';
  return 'No pudimos cargar. Revisa la conexión e inténtalo de nuevo.';
}

export function toMs(iso: string): number {
  return new Date(iso).getTime();
}

export function clock(ms: number): string {
  return new Date(ms).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', hour12: false });
}

export function clockSeconds(ms: number): string {
  return new Date(ms).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
}

export function longDate(ms: number): string {
  return new Date(ms).toLocaleDateString('es-CL', { day: 'numeric', month: 'long', year: 'numeric' });
}

/** «10-0 · Incendio estructural · Los Aromos 1420 · 12 de diciembre de 2026». */
export function replayTitle(replay: IncidentReplay): string {
  const type = replay.incidentType ? `${replay.incidentType.code} · ${replay.incidentType.name}` : `Emergencia N° ${replay.number}`;
  return [type, replay.addressLabel, longDate(toMs(replay.range.from))].filter(Boolean).join(' · ');
}

/** Pasa los puntos a milisegundos y los ordena una sola vez. */
export function trackOf(points: readonly Readonly<{ at: string; lat: number; lng: number }>[]): TrackPoint[] {
  return points.map((p) => ({ t: toMs(p.at), lat: p.lat, lng: p.lng })).sort((a, b) => a.t - b.t);
}

/** El último índice con `t <= at` (búsqueda binaria), o -1 si todavía no empieza. */
function lastIndexAt(track: readonly TrackPoint[], at: number): number {
  let low = 0;
  let high = track.length - 1;
  let found = -1;
  while (low <= high) {
    const mid = (low + high) >> 1;
    if (track[mid]!.t <= at) {
      found = mid;
      low = mid + 1;
    } else high = mid - 1;
  }
  return found;
}

/** Dónde estaba en `at`, interpolando entre los dos puntos vecinos. Antes del primer punto, nada. */
export function positionAt(track: readonly TrackPoint[], at: number): MapPoint | null {
  const index = lastIndexAt(track, at);
  if (index < 0) return null;
  const a = track[index]!;
  const b = track[index + 1];
  if (!b || b.t === a.t) return { lat: a.lat, lng: a.lng };
  const f = (at - a.t) / (b.t - a.t);
  return { lat: a.lat + (b.lat - a.lat) * f, lng: a.lng + (b.lng - a.lng) * f };
}

/** El rastro de los últimos `windowMs` hasta `at`, para dibujarlo punteado detrás del punto. */
export function trailAt(track: readonly TrackPoint[], at: number, windowMs: number): MapPoint[] {
  const end = lastIndexAt(track, at);
  if (end < 0) return [];
  const points: MapPoint[] = [];
  for (let i = end; i >= 0 && track[i]!.t >= at - windowMs; i--) points.unshift({ lat: track[i]!.lat, lng: track[i]!.lng });
  const now = positionAt(track, at);
  if (now) points.push(now);
  return points;
}

/** El estado del carro en `at`: el último de `statuses` hasta ese momento. */
export function vehicleStatusAt(vehicle: ReplayVehicle, at: number): Readonly<{ status: string; radioCode: string | null }> | null {
  let current: Readonly<{ status: string; radioCode: string | null }> | null = null;
  for (const status of vehicle.statuses) {
    if (toMs(status.at) > at) break;
    current = status;
  }
  return current;
}

const VEHICLE_TONES: Readonly<Record<string, MapMarkerTone>> = {
  ALERTED: 'warning',
  EN_ROUTE: 'warning',
  ON_SCENE: 'alarm',
  LEAVING_SCENE: 'info',
  IN_STATION: 'inactive',
  OUT_OF_SERVICE: 'inactive',
};

/** Los carros en `at`: con recorrido, donde estaban; sin GPS, no aparecen en el mapa (siguen en la bitácora). */
export function vehicleMarkersAt(vehicles: readonly ReplayVehicle[], tracks: ReadonlyMap<string, readonly TrackPoint[]>, at: number): MapMarker[] {
  const markers: MapMarker[] = [];
  for (const vehicle of vehicles) {
    if (toMs(vehicle.dispatchedAt) > at) continue;
    const point = positionAt(tracks.get(vehicle.dispatchId) ?? [], at);
    if (!point) continue;
    const status = vehicleStatusAt(vehicle, at);
    markers.push({
      id: `replay-vehicle:${vehicle.dispatchId}`,
      kind: 'vehicle',
      point,
      label: vehicle.code,
      title: `${vehicle.code}${status?.radioCode ? ' · ' + status.radioCode : ''}`,
      tone: VEHICLE_TONES[status?.status ?? ''] ?? 'neutral',
    });
  }
  return markers;
}

export type ReplayPersonTrack = Readonly<{ key: string; label: string; track: readonly TrackPoint[] }>;

/** Los voluntarios en `at`: el punto con su rótulo (o su nombre) y los últimos 10 minutos de rastro. */
export function responderShapesAt(people: readonly ReplayPersonTrack[], at: number): MapShape[] {
  const shapes: MapShape[] = [];
  for (const person of people) {
    const point = positionAt(person.track, at);
    if (!point) continue;
    // Pasado el último punto por más de 10 minutos, ya no está en el lugar.
    const last = person.track[person.track.length - 1]!;
    if (at - last.t > 10 * 60_000) continue;
    const trail = trailAt(person.track, at, 10 * 60_000);
    if (trail.length > 1) shapes.push({ id: `replay-trail:${person.key}`, geometry: { type: 'LineString', points: trail }, tone: 'info', dashed: true });
    shapes.push({ id: `replay-person:${person.key}`, geometry: { type: 'Point', point }, letter: initialsOf(person.label), label: person.label, tone: 'info' });
  }
  return shapes;
}

/** «Of. 1» → «O1»; «Juan Pérez» → «JP». */
function initialsOf(label: string): string {
  const parts = label.replace(/\./g, '').split(/\s+/).filter(Boolean);
  if (parts.length > 1 && /^\d+$/.test(parts[parts.length - 1]!)) return (parts[0]!.charAt(0) + parts[parts.length - 1]).toUpperCase();
  return parts
    .slice(0, 2)
    .map((p) => p.charAt(0))
    .join('')
    .toUpperCase();
}

/** El mapa táctico en `at`, reconstruido con el historial: cada cambio aplicado deja la foto de la marca en ese momento. */
export function tacticalMapAt(replay: IncidentReplay, at: number): TacticalMap {
  const marks = new Map<string, TacticalMark>();
  let wind: TacticalWind | null = null;
  for (const change of replay.mapChanges) {
    if (toMs(change.at) > at) break;
    switch (change.action) {
      case 'MARK_CREATED':
      case 'MARK_UPDATED':
        if (change.markId && change.mark) marks.set(change.markId, change.mark as unknown as TacticalMark);
        break;
      case 'MARK_REMOVED':
        if (change.markId) marks.delete(change.markId);
        break;
      case 'WIND_SET':
        if (change.mark) {
          const snapshot = change.mark as unknown as TacticalWind;
          wind = { ...snapshot, observedAt: snapshot.observedAt ?? change.at, reportedBy: snapshot.reportedBy ?? null };
        }
        break;
      case 'WIND_CLEARED':
        wind = null;
        break;
    }
  }
  return { incidentId: replay.incidentId, marks: [...marks.values()], wind, connections: [], interfaceZones: [], frozen: false, updatedAt: null };
}

/** Una línea de la bitácora de la repetición: las del backend y los comentarios de la revisión, en su momento. */
export type ReplayEntry = Readonly<{
  id: string;
  t: number;
  text: string;
  kind: 'log' | 'comment';
  alarm: boolean;
  important: boolean;
  freeText: boolean;
  hidden: boolean;
  milestone: ReplayMilestoneType | null;
  author?: string | null;
}>;

export function replayEntries(replay: IncidentReplay): ReplayEntry[] {
  const entries: ReplayEntry[] = replay.log.map((line) => ({
    id: line.id,
    t: toMs(line.at),
    text: line.text,
    kind: 'log',
    alarm: !!line.milestone && milestoneAlarm(line.milestone),
    important: line.important,
    freeText: line.freeText,
    hidden: line.hidden,
    milestone: line.milestone,
  }));
  for (const comment of replay.comments)
    entries.push({ id: `comment:${comment.itemId}`, t: toMs(comment.at), text: comment.text, kind: 'comment', alarm: false, important: false, freeText: false, hidden: false, milestone: null, author: comment.author });
  return entries.sort((a, b) => a.t - b.t);
}

/** Para el centro del mapa sin pedir la emergencia: la primera marca, o el último punto del primer carro que llegó. */
export function replayCenter(replay: IncidentReplay, tracks: ReadonlyMap<string, readonly TrackPoint[]>): MapPoint | null {
  for (const change of replay.mapChanges) {
    const geometry = (change.mark as unknown as TacticalMark | null)?.geometry as Readonly<{ type: string; coordinates: unknown }> | undefined;
    if (geometry?.type === 'Point') {
      const [lng, lat] = geometry.coordinates as [number, number];
      return { lat, lng };
    }
  }
  for (const track of tracks.values()) {
    const last = track[track.length - 1];
    if (last) return { lat: last.lat, lng: last.lng };
  }
  return null;
}
