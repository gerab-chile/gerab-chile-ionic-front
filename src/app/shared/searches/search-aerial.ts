import {
  AerialMediaKind,
  AerialMediaPageResponseDto,
  AerialMediaResponseDto,
  AerialMediaStatus,
  AerialReviewResponseDto,
  AerialReviewStatus,
  AerialTimeSource,
  AerialTotalsResponseDto,
  DroneCamera,
  DroneCredentialResponseDto,
  FlightLogFormat,
  MySearchAerialResponseDto,
  PendingUploadResponseDto,
  SearchAerialResponseDto,
  SearchAirspaceResponseDto,
  SearchDroneResponseDto,
  SearchFlightResponseDto,
  SearchFlightStatus,
} from 'src/app/core/api/operations/models';
import { MapMarker, MapShape } from 'src/ui';
import { clock } from './searches';

/** Material aéreo de la búsqueda (contrato 65): el dron de cada equipo, sus vuelos, las fotos y videos y su revisión. */
export type SearchAerial = Readonly<SearchAerialResponseDto>;
export type MySearchAerial = Readonly<MySearchAerialResponseDto>;
export type SearchFlight = Readonly<SearchFlightResponseDto>;
export type SearchDrone = Readonly<SearchDroneResponseDto>;
export type AerialMedia = Readonly<AerialMediaResponseDto>;
export type AerialMediaPage = Readonly<AerialMediaPageResponseDto>;
export type AerialReview = Readonly<AerialReviewResponseDto>;
export type AerialTotals = Readonly<AerialTotalsResponseDto>;
export type SearchAirspace = Readonly<SearchAirspaceResponseDto>;
export type PendingUpload = Readonly<PendingUploadResponseDto>;
export type { AerialMediaKind, AerialMediaStatus, AerialReviewStatus, DroneCamera, FlightLogFormat, SearchFlightStatus };

export const DRONE_CAMERAS: readonly DroneCamera[] = ['RGB', 'THERMAL', 'DUAL'];
export const DRONE_CAMERA_LABELS: Record<DroneCamera, string> = { RGB: 'Normal (RGB)', THERMAL: 'Térmica', DUAL: 'Dual' };
export const FLIGHT_STATUS_LABELS: Record<SearchFlightStatus, string> = { IN_FLIGHT: 'En vuelo', LANDED: 'Aterrizó', ABORTED: 'Abortado' };
export const REVIEW_STATUS_LABELS: Record<AerialReviewStatus, string> = { PENDING: 'Sin revisar', REVIEWED_NOTHING: 'Sin nada', POSSIBLE_CLUE: 'Posible indicio' };
export const MEDIA_STATUS_LABELS: Record<AerialMediaStatus, string> = {
  UPLOADING: 'Subiendo',
  PROCESSING: 'Procesando el video',
  READY: 'Lista',
  FAILED: 'No se pudo leer',
  ABANDONED: 'Subida abandonada',
  PURGED: 'Borrada por plazo',
};
/** De dónde sale la hora de la pieza: la del GPS es la más confiable; la de la subida, la menos. */
export const TIME_SOURCE_LABELS: Record<AerialTimeSource, string> = {
  GPS: 'hora del GPS',
  EXIF_OFFSET: 'hora de la cámara',
  EXIF_LOCAL: 'hora de la cámara (sin zona)',
  CLIENT: 'hora informada',
  SRT: 'hora del .SRT',
  CONTAINER: 'hora del video',
  UPLOAD: 'hora de la subida',
};

/** Los límites del contrato: el backend los vuelve a revisar. */
export const AERIAL_LIMITS = {
  photoBytes: 30 * 1024 * 1024,
  videoBytes: 4 * 1024 * 1024 * 1024,
  logBytes: 20 * 1024 * 1024,
  minAltitude: 5,
  maxAltitude: 120,
} as const;

const PHOTO_TYPES: Record<string, string> = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png' };
const VIDEO_TYPES: Record<string, string> = { mp4: 'video/mp4', mov: 'video/quicktime' };
const LOG_FORMATS: Record<string, FlightLogFormat> = { gpx: 'GPX', kml: 'KML', csv: 'CSV', srt: 'SRT' };
/** Lo que acepta el selector de archivos de «Subir material». */
export const AERIAL_ACCEPT = '.jpg,.jpeg,.png,.mp4,.mov,.gpx,.kml,.csv,.srt,image/jpeg,image/png,video/mp4,video/quicktime';

/** Qué es cada archivo elegido, por su extensión: la tarjeta del dron trae todo junto. */
export type AerialFileKind = Readonly<{ kind: 'PHOTO' | 'VIDEO'; contentType: string }> | Readonly<{ kind: 'LOG'; format: FlightLogFormat; contentType: string }> | Readonly<{ kind: 'UNKNOWN' }>;

export function aerialFileKind(file: Pick<File, 'name' | 'type'>): AerialFileKind {
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  if (PHOTO_TYPES[ext]) return { kind: 'PHOTO', contentType: PHOTO_TYPES[ext] };
  if (VIDEO_TYPES[ext]) return { kind: 'VIDEO', contentType: VIDEO_TYPES[ext] };
  if (LOG_FORMATS[ext]) return { kind: 'LOG', format: LOG_FORMATS[ext], contentType: file.type || 'application/octet-stream' };
  return { kind: 'UNKNOWN' };
}

/** El tamaño de un archivo en palabras: «2,4 MB», «1,2 GB». */
export function sizeText(bytes: number): string {
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toLocaleString('es-CL', { maximumFractionDigits: 1 })} GB`;
  if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toLocaleString('es-CL', { maximumFractionDigits: 1 })} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/** «12 min», «1 h 05 min». */
export function minutesText(minutes: number): string {
  const total = Math.max(0, Math.round(minutes));
  if (total < 60) return `${total} min`;
  return `${Math.floor(total / 60)} h ${String(total % 60).padStart(2, '0')} min`;
}

/** Los minutos de un vuelo: en el aire corren con el reloj del equipo. */
export function flightMinutes(flight: Pick<SearchFlight, 'status' | 'takeoffAt' | 'minutes'>, now: Date): number {
  if (flight.status !== 'IN_FLIGHT') return flight.minutes;
  return Math.max(flight.minutes, Math.round((now.getTime() - new Date(flight.takeoffAt).getTime()) / 60_000));
}

/** «Dron en vuelo: E-3 en A2 · 12 min» (o «reconocimiento general» sin sector). */
export function inFlightText(flight: SearchFlight, now: Date): string {
  return `Dron en vuelo: ${flight.teamName} ${flight.sectorCode ? 'en ' + flight.sectorCode : 'en reconocimiento general'} · ${minutesText(flightMinutes(flight, now))}`;
}

/** «14:02–14:31 · A2 · 80 m · Térmica». */
export function flightLine(flight: SearchFlight, now: Date): string {
  const end = flight.landedAt ? clock(flight.landedAt) : flight.status === 'IN_FLIGHT' ? 'ahora' : '';
  return [
    `${clock(flight.takeoffAt)}–${end}`,
    flight.sectorCode ?? 'Reconocimiento general',
    `${flight.altitudeMeters} m`,
    DRONE_CAMERA_LABELS[flight.camera],
    minutesText(flightMinutes(flight, now)),
  ].join(' · ');
}

/** Lo del recorrido del vuelo: el registro, el .SRT o lo que informó el piloto (que no pinta la cobertura). */
export function flightTrackText(flight: SearchFlight): string {
  if (flight.track.source === 'LOG') return `Registro de vuelo · barrido de ${flight.sweepMeters} m`;
  if (flight.track.source === 'SRT') return `Recorrido del .SRT del video · barrido de ${flight.sweepMeters} m`;
  if (flight.reportedPct !== null) return `Sin registro de vuelo: lo informó el piloto (${flight.reportedPct} % del sector)`;
  return 'Sin registro de vuelo todavía';
}

/** «34 fotos, 2 videos · 12 sin revisar». */
export function aerialTotalsText(totals: AerialTotals): string {
  const parts = [`${totals.photos} ${totals.photos === 1 ? 'foto' : 'fotos'}, ${totals.videos} ${totals.videos === 1 ? 'video' : 'videos'}`];
  if (totals.pending) parts.push(`${totals.pending} sin revisar`);
  if (totals.processing) parts.push(`${totals.processing} ${totals.processing === 1 ? 'video procesándose' : 'videos procesándose'}`);
  if (totals.possibleClues) parts.push(`${totals.possibleClues} ${totals.possibleClues === 1 ? 'posible indicio' : 'posibles indicios'}`);
  return parts.join(' · ');
}

/** «Detenidos desde las 14:32 · Helicóptero SAMU · por Juan Pérez». */
export function airspaceText(airspace: SearchAirspace): string {
  return [`Vuelos detenidos${airspace.since ? ' desde las ' + clock(airspace.since) : ''}`, airspace.reason, airspace.by ? `por ${airspace.by}` : null].filter(Boolean).join(' · ');
}

/** La credencial de la DGAC del piloto: avisa, nunca bloquea. `null`: vigente o desconocida (no se dice nada). */
export function credentialWarning(credential: DroneCredentialResponseDto): string | null {
  switch (credential.status) {
    case 'MISSING':
      return 'El piloto no tiene la credencial de la DGAC registrada en sus cursos.';
    case 'EXPIRED':
      return `La credencial de la DGAC del piloto venció${credential.expiresOn ? ' el ' + dateText(credential.expiresOn) : ''}.`;
    case 'EXPIRING':
      return `La credencial de la DGAC del piloto vence${credential.expiresOn ? ' el ' + dateText(credential.expiresOn) : ' pronto'}.`;
    default:
      return null;
  }
}

/** «Credencial DGAC vigente hasta el 12-03-2027». */
export function credentialText(credential: DroneCredentialResponseDto): string {
  if (credential.status === 'VALID') return `Credencial DGAC vigente${credential.expiresOn ? ' hasta el ' + dateText(credential.expiresOn) : ''}${credential.courseName ? ' (' + credential.courseName + ')' : ''}`;
  if (credential.status === 'UNKNOWN') return 'Credencial DGAC sin revisar (invitado o sin curso elegido en los ajustes)';
  return credentialWarning(credential) ?? '';
}

function dateText(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split('-');
  return `${d}-${m}-${y}`;
}

/** «Foto · 14:05 · A2 · E-3» (para la lista y el título de la hoja). */
export function mediaTitle(media: AerialMedia): string {
  return [media.kind === 'PHOTO' ? 'Foto' : 'Video', media.takenAt ? clock(media.takenAt) : null, media.sectorCode ?? 'sin sector', media.teamName].filter(Boolean).join(' · ');
}

/** «1:05» desde segundos del video. */
export function videoTime(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

/** El recorrido de cada vuelo, punteado (no se confunde con el de un equipo a pie), con su equipo en la etiqueta. */
export function flightShapes(flights: readonly SearchFlight[]): MapShape[] {
  return flights
    .filter((flight) => flight.track.points.length > 1)
    .map((flight) => ({
      id: `flight-${flight.id}`,
      geometry: { type: 'LineString', points: flight.track.points.map((p) => ({ lat: p.lat, lng: p.lng })) },
      label: `${flight.teamName} · vuelo ${clock(flight.takeoffAt)}`,
      tone: flight.status === 'IN_FLIGHT' ? 'accent' : 'info',
      dashed: true,
    }));
}

/** Las fotos con punto en el mapa: el estado de la revisión va en el texto, no solo en el color. */
export function photoMarkers(points: SearchAerial['photoPoints']): MapMarker[] {
  return points.map((photo) => ({
    id: `aerial-${photo.mediaId}`,
    kind: 'station',
    point: photo.point,
    label: photo.reviewStatus === 'POSSIBLE_CLUE' ? 'Foto: posible indicio' : photo.reviewStatus === 'PENDING' ? 'Foto sin revisar' : 'Foto revisada',
    title: `Foto del dron${photo.takenAt ? ' · ' + clock(photo.takenAt) : ''} · ${REVIEW_STATUS_LABELS[photo.reviewStatus]}`,
    tone: photo.reviewStatus === 'POSSIBLE_CLUE' ? 'alarm' : photo.reviewStatus === 'PENDING' ? 'warning' : 'inactive',
  }));
}

/** Los errores del contrato 65 en palabras. */
export function aerialErrorText(code: string | null, details: Record<string, unknown> = {}): string {
  switch (code) {
    case 'FILE_TOO_LARGE':
      return `El archivo pesa más de lo permitido${typeof details['maxBytes'] === 'number' ? ' (' + sizeText(details['maxBytes']) + ')' : ''}.`;
    case 'FILE_TYPE_NOT_ALLOWED':
      return 'Ese tipo de archivo no se acepta: fotos JPG o PNG, videos MP4 o MOV, y registros GPX, KML, CSV o .SRT.';
    case 'NOT_PILOT':
      return 'Solo el piloto o el observador del dron, o el puesto, pueden hacerlo.';
    case 'NOT_A_REVIEWER':
      return 'No te nombraron para revisar el material aéreo. Pídeselo al puesto.';
    case 'FLIGHT_IN_PROGRESS':
      return 'Ese equipo ya tiene un vuelo en el aire: aterrízalo antes de despegar otro.';
    case 'FLIGHT_NOT_IN_PROGRESS':
      return 'Ese vuelo ya terminó.';
    case 'AIRSPACE_HELD':
      return `Los vuelos están detenidos${details['since'] ? ' desde las ' + clock(String(details['since'])) : ''}${details['reason'] ? ': ' + details['reason'] : ''}.`;
    case 'FILE_NOT_UPLOADED':
      return 'El archivo no alcanzó a subir. Inténtalo de nuevo.';
    case 'MEDIA_PARTS_MISSING':
      return 'Faltan partes del video. Vuelve a intentarlo: se suben solo las que faltan.';
    case 'MEDIA_NOT_READY':
      return 'El video todavía se está procesando. Espera un momento.';
    case 'MEDIA_ALREADY_REVIEWED':
      return 'Otra persona ya revisó esta pieza.';
    case 'REVIEW_LOCKED':
      return `La está revisando ${details['claimedBy'] ?? 'otra persona'}${details['until'] ? ' hasta las ' + clock(String(details['until'])) : ''}.`;
    case 'MANAGED_BY_MUTUAL_AID':
      return 'Es del cuerpo que apoya: se revisa, pero no se aterriza ni se corrige desde aquí.';
    case 'ID_CONFLICT':
      return 'Ese envío ya se usó para otra cosa. Inténtalo de nuevo.';
    case 'INCIDENT_CLOSED':
      return 'La emergencia ya está cerrada.';
    case 'NOT_A_SEARCH':
      return 'Esta emergencia no es una búsqueda de personas.';
    case 'NOT_A_DRONE_TEAM':
      return 'Ese equipo no es de tipo dron. Cámbialo en «Editar» del equipo.';
    case 'NOT_IN_TEAM':
      return 'El piloto y el observador tienen que ser del equipo.';
    case 'ALTITUDE_OUT_OF_RANGE':
      return `La altura va de ${details['min'] ?? AERIAL_LIMITS.minAltitude} a ${details['max'] ?? AERIAL_LIMITS.maxAltitude} m.`;
    case 'INVALID_OCCURRED_AT':
      return 'La hora no calza: no puede ser futura ni anterior al despegue.';
    case 'SECTOR_NOT_FOUND':
      return 'El vuelo no tiene sector: el avance se informa solo para un vuelo con sector.';
    case 'MEDIA_LIMIT':
      return `El vuelo ya tiene ${details['max'] ?? 'el máximo de'} piezas.`;
    case 'FLIGHT_LOG_UNREADABLE':
      return LOG_REASONS[String(details['reason'])] ?? 'No pudimos leer el registro de vuelo.';
    case 'FLIGHT_LOG_OUT_OF_AREA':
      return `El registro de vuelo queda lejos de la búsqueda${typeof details['distanceKm'] === 'number' ? ' (a ' + Math.round(details['distanceKm']) + ' km)' : ''}. ¿Es de otro vuelo?`;
    case 'CLUE_LOCATION_REQUIRED':
      return 'La pieza no tiene ubicación: marca en el mapa dónde está el posible indicio.';
    default:
      return 'No pudimos guardar. Revisa la conexión e inténtalo de nuevo.';
  }
}

const LOG_REASONS: Record<string, string> = {
  FORMAT: 'El registro de vuelo no tiene un formato que conozcamos (GPX, KML, CSV de DJI, Litchi o AirData, o .SRT).',
  NO_POINTS: 'El registro de vuelo no trae puntos con ubicación.',
  TIME_MISMATCH: 'Las horas del registro no calzan con el vuelo. ¿Es de otro vuelo?',
  TOO_LARGE: 'El registro de vuelo es demasiado grande (hasta 20 MB).',
};
