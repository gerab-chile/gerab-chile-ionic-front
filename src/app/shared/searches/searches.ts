import {
  SearchClueStatus,
  SearchClueType,
  SearchReportKind,
  SearchSectorStatus,
  MySearchResponseDto,
  SearchBoardResponseDto,
  SearchCheckInWarning,
  SearchPersonResponseDto,
  SearchSectorResponseDto,
  SearchBoardTeamResponseDto,
  SearchTeamStatus,
  SearchTeamType,
} from 'src/app/core/api/operations/models';
import { MapArea, MapAreaTone, MapPoint } from 'src/ui';

/** Tablero de la búsqueda (contrato 24) y la versión del voluntario. */
export type SearchBoard = Readonly<SearchBoardResponseDto>;
export type MySearch = Readonly<MySearchResponseDto>;
export type SearchSector = Readonly<SearchSectorResponseDto>;
export type { SearchSectorStatus };
/** Un equipo del tablero, con su último reporte y su atraso (contrato 25). */
export type SearchTeam = Readonly<SearchBoardTeamResponseDto>;
export type SearchPerson = Readonly<SearchPersonResponseDto>;
export type { SearchTeamStatus, SearchTeamType };

export const SECTOR_STATUSES: readonly SearchSectorStatus[] = ['UNASSIGNED', 'SEARCHING', 'COVERED', 'COVERED_LOW_CONFIDENCE', 'SECOND_PASS'];

export const SECTOR_STATUS_LABELS: Record<SearchSectorStatus, string> = {
  UNASSIGNED: 'Sin asignar',
  SEARCHING: 'En búsqueda',
  COVERED: 'Cubierto',
  COVERED_LOW_CONFIDENCE: 'Cubierto con poca confianza',
  SECOND_PASS: 'Segunda pasada',
};

/** El color y la trama de cada estado en el mapa: el texto («A1 · Cubierto») va siempre en la etiqueta. */
const SECTOR_LOOK: Record<SearchSectorStatus, { tone: MapAreaTone; hatch: boolean }> = {
  UNASSIGNED: { tone: 'inactive', hatch: false },
  SEARCHING: { tone: 'info', hatch: true },
  COVERED: { tone: 'success', hatch: false },
  COVERED_LOW_CONFIDENCE: { tone: 'warning', hatch: true },
  SECOND_PASS: { tone: 'alarm', hatch: true },
};

export const TEAM_TYPES: readonly SearchTeamType[] = ['FOOT', 'K9', 'DRONE', 'VEHICLE', 'WATER', 'HORSE', 'TECHNICAL_RESCUE', 'OTHER'];

export const TEAM_TYPE_LABELS: Record<SearchTeamType, string> = {
  FOOT: 'A pie',
  K9: 'Perros',
  DRONE: 'Dron',
  VEHICLE: 'Vehículo',
  WATER: 'Acuático',
  HORSE: 'A caballo',
  TECHNICAL_RESCUE: 'Rescate técnico',
  OTHER: 'Otro',
};

export const TEAM_STATUSES: readonly SearchTeamStatus[] = ['ACTIVE', 'RESTING', 'DISMISSED'];

export const TEAM_STATUS_LABELS: Record<SearchTeamStatus, string> = {
  ACTIVE: 'Buscando',
  RESTING: 'Descansando',
  DISMISSED: 'Retirado',
};

export const CHECK_IN_WARNING_LABELS: Record<SearchCheckInWarning, string> = {
  ALREADY_IN_FIELD: 'Ya estaba en terreno.',
  NOT_IN_FIELD: 'No estaba registrado en terreno.',
  OUT_OF_ORDER: 'La hora es anterior a su entrada: la entrada sigue abierta.',
  FAR_FROM_COMMAND_POST: 'Está a más de 3 km del puesto de mando.',
  SEARCH_DEMOBILIZED: 'La búsqueda está desmovilizada: vuelve al puesto de mando.',
};

// ---------- Reportes e indicios (contrato 25) ----------
export type { SearchClueStatus, SearchClueType, SearchReportKind };

export const REPORT_KIND_LABELS: Record<SearchReportKind, string> = {
  NO_NEWS: 'Sin novedad',
  NEED_SUPPORT: 'Necesita apoyo',
  CLUE_FOUND: 'Encontró un indicio',
  SECTOR_FINISHED: 'Sector terminado',
};

export const CLUE_TYPES: readonly SearchClueType[] = ['CLOTHING', 'EQUIPMENT', 'PERSONAL_ITEM', 'FOOTPRINT', 'TESTIMONY', 'K9_ALERT', 'OTHER'];

export const CLUE_TYPE_LABELS: Record<SearchClueType, string> = {
  FOOTPRINT: 'Huella',
  CLOTHING: 'Prenda',
  EQUIPMENT: 'Implemento',
  PERSONAL_ITEM: 'Objeto personal',
  TESTIMONY: 'Testimonio',
  K9_ALERT: 'Marca de perro',
  OTHER: 'Otro',
};

export const CLUE_STATUS_LABELS: Record<SearchClueStatus, string> = {
  REPORTED: 'Por revisar',
  VERIFIED: 'Verificado',
  DISCARDED: 'Descartado',
};

// ---------- Hallazgo (contrato 26) ----------
export const CONDITION_LABELS: Record<'AMBULATORY' | 'INJURED' | 'CRITICAL', string> = {
  AMBULATORY: 'Camina',
  INJURED: 'Lesionada',
  CRITICAL: 'Grave',
};

export const FINDING_STATE_LABELS: Record<'REPORTED' | 'CONFIRMED' | 'VOIDED', string> = {
  REPORTED: 'sin confirmar',
  CONFIRMED: 'confirmado por el puesto',
  VOIDED: 'anulado',
};

export const DEMOBILIZATION_LABELS: Record<'FINDING' | 'SUSPENDED', string> = {
  FINDING: 'por hallazgo',
  SUSPENDED: 'búsqueda suspendida',
};

/** «Hallazgo con vida · lesionada» o «Hallazgo sin vida». */
export function findingOutcomeLabel(outcome: 'FOUND_ALIVE' | 'FOUND_DECEASED' | null, condition: 'AMBULATORY' | 'INJURED' | 'CRITICAL' | null): string {
  if (!outcome) return 'Hallazgo registrado';
  if (outcome === 'FOUND_DECEASED') return 'Hallazgo sin vida';
  return condition ? `Hallazgo con vida · ${CONDITION_LABELS[condition].toLowerCase()}` : 'Hallazgo con vida';
}

// ---------- Reporte de búsqueda (contrato 27) ----------
export const CASE_REPORT_RECIPIENTS = ['POLICE', 'PROSECUTOR', 'SENAPRED', 'OTHER'] as const;

export const CASE_REPORT_RECIPIENT_LABELS: Record<(typeof CASE_REPORT_RECIPIENTS)[number] | 'ARCHIVE', string> = {
  POLICE: 'Carabineros o PDI',
  PROSECUTOR: 'Fiscalía',
  SENAPRED: 'SENAPRED',
  OTHER: 'Otra institución',
  // Contrato 38: el informe final que se genera solo al cerrar (no se elige al generar uno).
  ARCHIVE: 'Archivo del cuerpo',
};

export const CASE_REPORT_STATUS_LABELS: Record<'GENERATING' | 'READY' | 'FAILED' | 'PURGED', string> = {
  GENERATING: 'En preparación',
  READY: 'Listo',
  FAILED: 'No se pudo armar',
  PURGED: 'PDF borrado por el plazo del cuerpo',
};

/** «Sin reporte hace 18 min» o «Reporta en 4 min», con el reloj del celular. */
export function reportDueLabel(dueAt: string | null, now = new Date()): { text: string; overdue: boolean } | null {
  if (!dueAt) return null;
  const minutes = Math.round((now.getTime() - new Date(dueAt).getTime()) / 60_000);
  if (minutes > 0) return { text: `Sin reporte hace ${minutes} min`, overdue: true };
  return { text: `Reporta en ${Math.max(0, -minutes)} min`, overdue: false };
}

/** El anillo exterior del polígono (GeoJSON [lng, lat], cerrado) como puntos, sin repetir el primero. */
export function sectorRing(sector: Pick<SearchSector, 'polygon'>): MapPoint[] {
  const ring = sector.polygon.coordinates[0] ?? [];
  const points = ring.map(([lng, lat]) => ({ lat, lng }));
  const first = points[0];
  const last = points.at(-1);
  if (first && last && points.length > 1 && first.lat === last.lat && first.lng === last.lng) points.pop();
  return points;
}

/** Puntos dibujados → polígono GeoJSON (el backend lo cierra si hace falta). */
export function toPolygon(points: readonly MapPoint[]) {
  return { type: 'Polygon' as const, coordinates: [points.map((p) => [Number(p.lng.toFixed(7)), Number(p.lat.toFixed(7))])] };
}

/** Los sectores en el mapa, con su estado en la etiqueta: «A1 · Cubierto». */
export function toMapAreas(sectors: readonly SearchSector[], selectedId: string | null = null, highlightId: string | null = null): MapArea[] {
  return sectors.map((sector) => ({
    id: sector.id,
    ring: sectorRing(sector),
    label: `${sector.code} · ${SECTOR_STATUS_LABELS[sector.status]}`,
    ...SECTOR_LOOK[sector.status],
    selected: sector.id === selectedId || sector.id === highlightId,
  }));
}

/** «4,2 ha» o «850 m²». */
export function areaLabel(squareMeters: number): string {
  if (squareMeters >= 10_000) return `${(squareMeters / 10_000).toLocaleString('es-CL', { maximumFractionDigits: 1 })} ha`;
  return `${Math.round(squareMeters).toLocaleString('es-CL')} m²`;
}

/** «hace 2 h 10 min» desde la entrada. */
export function sinceLabel(iso: string, now = new Date()): string {
  const minutes = Math.max(0, Math.floor((now.getTime() - new Date(iso).getTime()) / 60_000));
  if (minutes < 60) return `${minutes} min`;
  return `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}

/** «35 min», «2 h 40», «4 h». */
export function fieldTime(minutes: number): string {
  const value = Math.max(0, Math.floor(minutes));
  if (value < 60) return `${value} min`;
  return value % 60 ? `${Math.floor(value / 60)} h ${String(value % 60).padStart(2, '0')}` : `${value / 60} h`;
}

/** «Relevo pronto» desde 30 minutos antes (contrato 38, decisión 2). */
const RELIEF_SOON_MS = 30 * 60_000;

/**
 * El relevo de una persona o un equipo, con el reloj del tablero (contrato 38): «Relevo pronto» no tiene aviso en vivo,
 * se calcula con `reliefDueAt`. `shiftMinutes` es lo que lleva desde que entró o volvió de descansar.
 */
export function reliefState(item: Readonly<{ reliefDue: boolean; reliefSoon: boolean; reliefDueAt: string | null; restingSince: string | null }>, now: Date): 'due' | 'soon' | 'resting' | null {
  if (item.restingSince) return 'resting';
  const dueAt = item.reliefDueAt ? Date.parse(item.reliefDueAt) : null;
  if (item.reliefDue || (dueAt !== null && now.getTime() >= dueAt)) return 'due';
  if (item.reliefSoon || (dueAt !== null && dueAt - now.getTime() <= RELIEF_SOON_MS)) return 'soon';
  return null;
}

export const RELIEF_LABELS: Record<'due' | 'soon' | 'resting', string> = { due: 'Le toca relevo', soon: 'Relevo pronto', resting: 'En descanso' };

export function clock(iso: string | null): string {
  return iso ? new Date(iso).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', hour12: false }) : '';
}

/**
 * Contrato 62: la gente de los cuerpos que apoyan, dentro del total en terreno: «12 de Cuerpo B» (vacío si no hay).
 * `byTenant` trae primero a este cuerpo y después a los que apoyan.
 */
export function supportPeopleText(personnel: Pick<SearchBoard['personnel'], 'byTenant'>): string {
  return personnel.byTenant
    .slice(1)
    .filter((item) => item.inField > 0)
    .map((item) => `${item.inField} de ${item.tenantName}`)
    .join(', ');
}

/** Los errores del contrato 24 en palabras. */
export function searchErrorText(code: string | null, details: Record<string, unknown> = {}): string {
  switch (code) {
    case 'INCIDENT_CLOSED':
      return 'La emergencia ya está cerrada.';
    case 'STALE_SEARCH_SECTOR':
    case 'STALE_SEARCH_TEAM':
      return 'Alguien lo cambió recién. Cargamos la versión nueva: revisa y vuelve a guardar.';
    case 'DUPLICATE_SECTOR_CODE':
      return 'Ya hay un sector con ese código.';
    case 'DUPLICATE_TEAM_NAME':
      return 'Ya hay un equipo con ese nombre.';
    case 'SEARCH_QR_INVALID':
      return 'Ese QR ya no sirve: puede ser de otra búsqueda, de una cerrada o uno anterior. Pide al puesto el QR vigente.';
    case 'INVALID_POLYGON':
      return POLYGON_REASONS[String(details['reason'])] ?? 'El sector no es válido. Dibújalo de nuevo.';
    case 'GRID_TOO_LARGE':
      return `La grilla tendría ${details['cells'] ?? 'más de 100'} celdas. Usa celdas más grandes o un área más chica (máximo ${details['max'] ?? 100}).`;
    case 'PERSON_NOT_IN_FIELD':
      return 'Una de las personas ya no está en terreno. Revisa el equipo.';
    case 'FIREFIGHTER_NOT_FOUND':
      return 'Ese voluntario no existe o no está activo.';
    case 'PERMISSION_DENIED':
      return 'No puedes hacer eso: solo el sector de tu equipo y tus propios indicios.';
    case 'NOT_TEAM_LEADER':
      return 'Ya no eres el jefe del equipo: el reporte no se guardó.';
    case 'TEAM_WITHOUT_LEADER':
      return 'El equipo no tiene jefe: asígnale uno para pedirle reporte.';
    case 'STALE_SEARCH_CLUE':
      return 'Alguien corrigió el indicio recién. Cargamos la versión nueva: revisa y vuelve a guardar.';
    case 'CLUE_LOCATION_LOCKED':
      return 'El lugar y la hora del indicio no se cambian: son la prueba de dónde y cuándo se encontró.';
    case 'CLUE_FILES_LIMIT':
      return `El indicio ya tiene ${details['max'] ?? 10} fotos, el máximo.`;
    case 'FILE_TOO_LARGE':
      return 'La foto pesa más de 10 MB.';
    case 'FILE_TYPE_NOT_ALLOWED':
      return 'Solo fotos JPEG, PNG, WebP o HEIC.';
    case 'FINDING_ALREADY_CONFIRMED':
      return 'El hallazgo ya está confirmado: corrígelo con «Corregir».';
    case 'FINDING_NOT_FOUND':
      return 'Esa persona ya no tiene un hallazgo vigente.';
    case 'PEOPLE_IN_FIELD':
      return 'Quedan personas en terreno: márcales la salida antes de cerrar.';
    case 'FILE_NOT_UPLOADED':
      return 'La foto no alcanzó a subir. Inténtalo de nuevo.';
    case 'TRACKS_PURGED':
      return 'Los recorridos ya se borraron por el plazo del cuerpo.';
    case 'MANAGED_BY_MUTUAL_AID':
      return 'Lo administra el otro cuerpo: aquí solo se cambia el sector de sus equipos.';
    case 'NOT_A_SEARCH':
      return 'Esta emergencia no es una búsqueda de personas.';
    case 'NOT_COMMANDER':
      return 'Solo la central o quien tiene el mando puede hacerlo.';
    case 'TOO_MANY_FAMILY_LINKS':
      return 'Ya hay 5 enlaces activos para la familia. Revoca uno para crear otro.';
    case 'MUTUAL_AID_CLOSED':
      return 'Ese apoyo ya terminó.';
    case 'TRACKS_TOO_LARGE':
      return `Son demasiados puntos (${details['points'] ?? 'más de 50.000'}). Baja el recorrido de un equipo a la vez.`;
    default:
      return 'No pudimos guardar. Revisa la conexión e inténtalo de nuevo.';
  }
}

const POLYGON_REASONS: Record<string, string> = {
  TOO_FEW_POINTS: 'Marca al menos 3 puntos.',
  TOO_MANY_POINTS: 'El sector tiene demasiados puntos (hasta 200).',
  SELF_INTERSECTING: 'Los bordes del sector se cruzan. Dibújalo de nuevo, siguiendo el contorno.',
  OUT_OF_RANGE: 'El sector queda fuera de Chile.',
  TOO_SMALL: 'El sector es muy chico (mínimo 100 m²).',
  TOO_LARGE: 'El sector es muy grande (máximo 50 km²). Divídelo en varios.',
};
