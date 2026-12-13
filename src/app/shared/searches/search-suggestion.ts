import {
  NextSuggestionNone,
  SearchStartKind,
  SearchSuggestionResponseDto,
  SearchSuggestionsResponseDto,
  SearchTerrainType,
  SuggestionDismissReason,
  SuggestionReasonResponseDto,
  SuggestionSectorResponseDto,
} from 'src/app/core/api/operations/models';
import { DIRECTION_LABELS } from 'src/app/shared/responder-positions/responder-positions';
import type { MapPoint, MapShape } from 'src/ui';

/** «Dónde buscar» (contrato 64): nombres del front sobre los tipos generados. */
export type SearchSuggestions = Readonly<SearchSuggestionsResponseDto>;
export type SearchSuggestion = Readonly<SearchSuggestionResponseDto>;
export type SuggestionSector = Readonly<SuggestionSectorResponseDto>;
export type SuggestionReason = Readonly<SuggestionReasonResponseDto>;
export type { NextSuggestionNone, SearchStartKind, SearchTerrainType, SuggestionDismissReason };

export const TERRAIN_TYPES: readonly SearchTerrainType[] = ['MOUNTAIN', 'FLAT', 'URBAN', 'COAST'];
export const TERRAIN_LABELS: Record<SearchTerrainType, string> = { MOUNTAIN: 'Montaña', FLAT: 'Llano', URBAN: 'Urbano', COAST: 'Costa' };

export const START_KIND_LABELS: Record<SearchStartKind, string> = {
  LAST_SEEN: 'Último punto visto',
  LAST_KNOWN: 'Último punto conocido',
  CLUE: 'Indicio verificado',
};

export const DISMISS_REASONS: readonly SuggestionDismissReason[] = ['ALREADY_SEARCHED_BY_OTHERS', 'NO_ACCESS', 'UNSAFE', 'OTHER'];
export const DISMISS_REASON_LABELS: Record<SuggestionDismissReason, string> = {
  ALREADY_SEARCHED_BY_OTHERS: 'Ya lo buscaron otros',
  NO_ACCESS: 'Sin acceso',
  UNSAFE: 'No es seguro',
  OTHER: 'Otro motivo',
};

/** El ícono de cada motivo (Lucide): el motivo se lee por el texto, el ícono solo ayuda a recorrer la lista. */
export const REASON_ICONS: Record<string, string> = {
  START_INSIDE: 'map-pin',
  CLUE_NEAR: 'search',
  RING: 'circle-dot',
  FEATURE: 'waves',
  LOW_COVERAGE: 'footprints',
  HIGH_REMAINING: 'target',
  NO_TERRAIN: 'map',
};

/** «34,1 %». */
export function pct(value: number): string {
  return `${value.toLocaleString('es-CL', { maximumFractionDigits: 1 })} %`;
}

/** Sin siguiente sector, por qué. */
export function nextNoneText(reason: NextSuggestionNone | null): string {
  switch (reason) {
    case 'ALL_WORKING':
      return 'Todos los sectores pendientes tienen un equipo trabajando o ya están cubiertos.';
    case 'ALL_DISMISSED':
      return 'Descartaste los sectores pendientes. Vuelven a entrar en 60 min, con un indicio verificado o si cambias el punto de partida.';
    case 'NO_SECTORS':
      return 'Dibuja sectores para recibir una sugerencia. Mientras, guíate por los círculos del mapa.';
    default:
      return 'Sin sugerencia por ahora.';
  }
}

/** «El 32,5 % de lo que queda cae fuera de tus sectores: dibuja uno al norte.» */
export function outsideText(suggestion: SearchSuggestion): string {
  const outside = suggestion.outside;
  if (!outside) return '';
  const toward = outside.direction ? ` ${DIRECTION_LABELS[outside.direction]}` : '';
  return `El ${pct(outside.remaining)} de lo que queda cae fuera de tus sectores: dibuja uno${toward}.`;
}

/** «Último punto visto · hace 5,5 h» o «Indicio verificado · 14:32». */
export function startText(suggestion: SearchSuggestion): string {
  const start = suggestion.start;
  if (!start?.point) return 'Sin punto de partida';
  const hours = suggestion.hoursSinceStart;
  const since = hours === null ? 'hora desconocida' : hours < 1 ? `hace ${Math.max(1, Math.round(hours * 60))} min` : `hace ${hours.toLocaleString('es-CL', { maximumFractionDigits: 1 })} h`;
  return `${START_KIND_LABELS[start.kind]} · ${since}`;
}

/** «Montaña (automático)» o «Urbano (lo eligió el mando)», y si el terreno viene en camino o no hay. */
export function terrainText(suggestion: SearchSuggestion): string {
  const head = `Terreno: ${TERRAIN_LABELS[suggestion.terrain.type].toLowerCase()} (${suggestion.terrain.source === 'COMMAND' ? 'lo eligió el mando' : 'automático'})`;
  if (suggestion.terrainStatus === 'PENDING') return `${head} · cargando ríos, caminos y pendientes…`;
  if (suggestion.terrainStatus === 'UNAVAILABLE') return `${head} · sin datos del terreno: solo distancia`;
  return head;
}

/** «Descartado hasta las 15:30». */
export function dismissedText(sector: SuggestionSector): string {
  if (!sector.dismissedUntil) return 'Descartado';
  const at = new Date(sector.dismissedUntil).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', hour12: false });
  return `Descartado hasta las ${at}`;
}

const EARTH_M = 6_371_000;

/** Un círculo de `radius` metros alrededor de `center`, con 72 puntos (cerrado). */
export function circlePoints(center: MapPoint, radius: number, steps = 72): MapPoint[] {
  const lat = (center.lat * Math.PI) / 180;
  const lng = (center.lng * Math.PI) / 180;
  const d = radius / EARTH_M;
  const points: MapPoint[] = [];
  for (let i = 0; i <= steps; i++) {
    const bearing = (2 * Math.PI * i) / steps;
    const lat2 = Math.asin(Math.sin(lat) * Math.cos(d) + Math.cos(lat) * Math.sin(d) * Math.cos(bearing));
    const lng2 = lng + Math.atan2(Math.sin(bearing) * Math.sin(d) * Math.cos(lat), Math.cos(d) - Math.sin(lat) * Math.sin(lat2));
    points.push({ lat: (lat2 * 180) / Math.PI, lng: (lng2 * 180) / Math.PI });
  }
  return points;
}

/** Los círculos de probabilidad como líneas punteadas con su porcentaje («50 %»): se leen sin depender del color. */
export function ringShapes(suggestions: readonly SearchSuggestion[]): MapShape[] {
  return suggestions.flatMap((suggestion) => {
    const center = suggestion.start?.point;
    if (!center) return [];
    return suggestion.rings.map((ring) => ({
      id: `ring-${suggestion.id}-${ring.pct}`,
      geometry: { type: 'LineString' as const, points: circlePoints(center, ring.radiusMeters) },
      label: `${ring.pct} %`,
      tone: 'accent' as const,
      dashed: true,
    }));
  });
}

export function suggestionErrorText(code: string | null, details: Record<string, unknown> = {}): string {
  switch (code) {
    case 'SUGGESTION_STALE':
      return 'La sugerencia cambió recién. Revisa la nueva antes de decidir.';
    case 'NO_STARTING_POINT':
      return 'La persona no tiene último punto visto. Márcalo en su ficha o elige un último punto conocido.';
    case 'CLUE_NOT_VERIFIED':
      return 'Ese indicio no está verificado. Verifícalo antes de partir desde él.';
    case 'CLUE_NOT_FOUND':
      return 'Ese indicio ya no está en esta búsqueda.';
    case 'MISSING_PERSON_NOT_FOUND':
      return 'Esa persona ya no está en esta búsqueda.';
    case 'START_OUT_OF_RANGE':
      return `El punto está a más de ${details['maxKm'] ?? 50} km de la emergencia. Revisa dónde tocaste.`;
    case 'SECTOR_NOT_IN_SUGGESTION':
      return 'Ese sector ya no está en la sugerencia. Cargamos la nueva.';
    case 'DISMISS_REASON_REQUIRED':
      return 'Elige por qué lo descartas (con «Otro motivo», escríbelo).';
    case 'INVALID_OCCURRED_AT':
      return 'Revisa la hora: no puede ser futura.';
    case 'MANAGED_BY_MUTUAL_AID':
      return 'Esta búsqueda la dirige el otro cuerpo.';
    case 'NOT_A_SEARCH':
      return 'Esta emergencia no es una búsqueda.';
    default:
      return 'No se pudo guardar. Inténtalo de nuevo.';
  }
}

/** «14:32» → la última vez que fue esa hora (hoy, o ayer si todavía no llega): la hora en que estuvo en ese punto. */
export function pastFromClock(value: string, now: Date = new Date()): string | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const [hours, minutes] = [Number(match[1]), Number(match[2])];
  if (hours > 23 || minutes > 59) return null;
  const at = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hours, minutes);
  if (at.getTime() > now.getTime()) at.setDate(at.getDate() - 1);
  return at.toISOString();
}
