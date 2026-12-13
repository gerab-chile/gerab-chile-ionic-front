import {
  MySearchCoverageResponseDto,
  SearchCoverageGridResponseDto,
  SearchCoverageResponseDto,
  SearchCoverageSettingsResponseDto,
  SearchCoverageWindow,
  SearchSectorCoverageResponseDto,
  SearchTeamType,
} from 'src/app/core/api/operations/models';
import type { MapAreaTone, MapPoint, MapShape } from 'src/ui';

/** Cobertura de una búsqueda (contrato 59): nombres del front sobre los tipos generados. */
export type SearchCoverage = Readonly<SearchCoverageResponseDto>;
export type SectorCoverage = Readonly<SearchSectorCoverageResponseDto>;
export type SearchCoverageGrid = Readonly<SearchCoverageGridResponseDto>;
export type MySearchCoverage = Readonly<MySearchCoverageResponseDto>;
export type SearchCoverageSettings = Readonly<SearchCoverageSettingsResponseDto>;
export type { SearchCoverageWindow };

export const COVERAGE_WINDOW_LABELS: Record<SearchCoverageWindow, string> = { ALL: 'Todo', LAST_6H: 'Últimas 6 horas' };

/** El orden y el nombre de los tipos de equipo en los ajustes del ancho de barrido. */
export const SWEEP_TYPES: readonly Readonly<{ type: SearchTeamType; label: string }>[] = [
  { type: 'FOOT', label: 'A pie' },
  { type: 'K9', label: 'Con perro' },
  { type: 'VEHICLE', label: 'En vehículo' },
  { type: 'WATER', label: 'Por agua' },
  { type: 'DRONE', label: 'Dron' },
  { type: 'OTHER', label: 'Otro' },
];

/**
 * Las pasadas en el mapa: sin recorrer con trama (se lee sin color), una pasada y dos o más. El backend distingue 3 y
 * más; aquí se junta con 2 para que la escala tenga solo tres tonos.
 */
export const COVERAGE_LEGEND: readonly Readonly<{ key: 'none' | 'one' | 'more'; label: string; tone: MapAreaTone; hatch: boolean }>[] = [
  { key: 'none', label: 'Sin recorrer', tone: 'warning', hatch: true },
  { key: 'one', label: '1 pasada', tone: 'info', hatch: false },
  { key: 'more', label: '2 o más pasadas', tone: 'success', hatch: false },
];
const LOOK: Record<number, (typeof COVERAGE_LEGEND)[number]> = { 0: COVERAGE_LEGEND[0]!, 1: COVERAGE_LEGEND[1]!, 2: COVERAGE_LEGEND[2]!, 3: COVERAGE_LEGEND[2]! };

const OUTSIDE = 255;
/** Más rectángulos que esto pesan en el mapa del celular: se juntan las celdas de a 2, 4… */
const MAX_RECTS = 4000;
const M_PER_DEG = 111_320;

/** «A1 · 62 % recorrido». */
export function sectorCoverageText(sector: SectorCoverage): string {
  return `${sector.code} · ${sector.pct} % recorrido`;
}

/** «1,4 pasadas · 35 min · E-1, K9-1 · última 14:32». */
export function sectorCoverageDetail(sector: SectorCoverage): string {
  const parts: string[] = [];
  if (sector.pct > 0) parts.push(`${sector.passes.toLocaleString('es-CL', { maximumFractionDigits: 1 })} ${sector.passes === 1 ? 'pasada' : 'pasadas'}`);
  if (sector.minutes > 0) parts.push(minutesText(sector.minutes));
  if (sector.teams.length) parts.push(sector.teams.map((team) => team.name).join(', '));
  if (sector.lastPassAt) parts.push(`última ${new Date(sector.lastPassAt).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', hour12: false })}`);
  // Contrato 65: los minutos de dron y lo que informó el piloto sin registro (no pinta el mapa ni suma al %).
  if (sector.droneMinutes > 0) parts.push(`${minutesText(sector.droneMinutes)} de dron`);
  if (sector.aerialReportedPct !== null && sector.aerialReportedPct !== undefined) parts.push(`sin registro de vuelo: el piloto informó ${sector.aerialReportedPct} %`);
  return parts.join(' · ') || 'Nadie ha pasado todavía';
}

/** «A1 · marcado cubierto con 35 % recorrido». */
export function mismatchText(sector: SectorCoverage): string {
  return `${sector.code} · marcado cubierto con ${sector.pct} % recorrido`;
}

function minutesText(minutes: number): string {
  const m = Math.round(minutes);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
}

/** «Calculando…», «Rastros borrados por plazo» o la hora del último cálculo. */
export function coverageStatusText(coverage: Pick<SearchCoverage, 'pending' | 'purged' | 'computedAt'>): string {
  if (coverage.purged) return 'Rastros borrados por plazo: quedan solo los porcentajes.';
  if (!coverage.computedAt) return coverage.pending ? 'Calculando la cobertura…' : 'Todavía no hay rastros para calcular la cobertura.';
  const at = new Date(coverage.computedAt).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', hour12: false });
  return coverage.pending ? `Calculada a las ${at} · actualizando…` : `Calculada a las ${at}`;
}

/**
 * La cuadrícula como rectángulos para el mapa: las celdas iguales y vecinas de una fila se juntan, y las filas iguales
 * seguidas también. Si aun así son demasiados, se juntan bloques de 2×2, 4×4… con la peor pasada del bloque (lo sin
 * recorrer no se esconde).
 */
export function coverageShapes(grid: SearchCoverageGrid | null): MapShape[] {
  if (!grid?.data || !grid.origin || !grid.cellMeters || !grid.cols || !grid.rows) return [];
  const bytes = decode(grid.data);
  for (let block = 1; block <= 64; block *= 2) {
    const rects = mergeRects(bytes, grid.cols, grid.rows, block);
    if (rects.length <= MAX_RECTS || block === 64) return rects.map((rect, index) => toShape(rect, index, grid, block));
  }
  return [];
}

interface Rect {
  c0: number;
  c1: number;
  r0: number;
  r1: number;
  value: number;
}

function decode(data: string): Uint8Array {
  const raw = atob(data);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

/** El valor de un bloque: la peor pasada dentro de algún sector, o fuera si no hay ninguna celda de sector. */
function blockValue(bytes: Uint8Array, cols: number, rows: number, col: number, row: number, block: number): number {
  let worst = OUTSIDE;
  for (let j = row; j < Math.min(row + block, rows); j++)
    for (let i = col; i < Math.min(col + block, cols); i++) {
      const value = bytes[j * cols + i] ?? OUTSIDE;
      if (value !== OUTSIDE && (worst === OUTSIDE || Math.min(value, 3) < worst)) worst = Math.min(value, 3);
    }
  return worst;
}

function mergeRects(bytes: Uint8Array, cols: number, rows: number, block: number): Rect[] {
  const done: Rect[] = [];
  let open = new Map<string, Rect>();
  const bCols = Math.ceil(cols / block);
  const bRows = Math.ceil(rows / block);
  for (let r = 0; r < bRows; r++) {
    const next = new Map<string, Rect>();
    let c = 0;
    while (c < bCols) {
      const value = block === 1 ? Math.min(bytes[r * cols + c] ?? OUTSIDE, OUTSIDE) : blockValue(bytes, cols, rows, c * block, r * block, block);
      let end = c;
      while (end + 1 < bCols && (block === 1 ? bytes[r * cols + end + 1] : blockValue(bytes, cols, rows, (end + 1) * block, r * block, block)) === value) end++;
      if (value !== OUTSIDE) {
        const look = LOOK[Math.min(value, 3)];
        const key = `${c}:${end}:${look?.key}`;
        const previous = open.get(key);
        if (previous && previous.r1 === r - 1) {
          previous.r1 = r;
          next.set(key, previous);
          open.delete(key);
        } else next.set(key, { c0: c, c1: end, r0: r, r1: r, value: Math.min(value, 3) });
      }
      c = end + 1;
    }
    done.push(...open.values());
    open = next;
  }
  done.push(...open.values());
  return done;
}

function toShape(rect: Rect, index: number, grid: SearchCoverageGrid, block: number): MapShape {
  const size = grid.cellMeters! * block;
  const origin = grid.origin!;
  const point = (col: number, row: number): MapPoint => {
    const east = grid.col0 * grid.cellMeters! + col * size;
    const north = grid.row0 * grid.cellMeters! + row * size;
    return { lat: origin.lat + north / M_PER_DEG, lng: origin.lng + east / (M_PER_DEG * Math.cos((origin.lat * Math.PI) / 180)) };
  };
  const look = LOOK[rect.value]!;
  const sw = point(rect.c0, rect.r0);
  const ne = point(rect.c1 + 1, rect.r1 + 1);
  return {
    id: `coverage:${index}`,
    geometry: { type: 'Polygon', ring: [sw, { lat: sw.lat, lng: ne.lng }, ne, { lat: ne.lat, lng: sw.lng }, sw] },
    tone: look.tone,
    hatch: look.hatch,
    noOutline: true,
  };
}
