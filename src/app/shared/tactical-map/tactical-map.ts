import { TacticalConnectionResponseDto, TacticalMapResponseDto, TacticalMarkKind, TacticalMarkResponseDto, TacticalWindResponseDto, VictimStatus } from 'src/app/core/api/operations/models';
import type { MapAreaTone, MapPoint, MapShape, TacticalSymbol } from 'src/ui';

export type { TacticalMarkKind, VictimStatus };
export type TacticalMark = Readonly<TacticalMarkResponseDto>;
export type TacticalWind = Readonly<TacticalWindResponseDto>;
export type TacticalConnection = Readonly<TacticalConnectionResponseDto>;
export type TacticalMap = Readonly<TacticalMapResponseDto>;

/** La geometría de una marca, en puntos del mapa (GeoJSON va `[lng, lat]`). */
export type TacticalGeometry =
  | Readonly<{ type: 'Point'; point: MapPoint }>
  | Readonly<{ type: 'LineString'; points: readonly MapPoint[] }>
  | Readonly<{ type: 'Polygon'; ring: readonly MapPoint[] }>;
export type TacticalGeometryType = TacticalGeometry['type'];

/** Lo que se guarda de una marca: nueva (sin `version`) o editada (con la `version` que se tenía). */
export type TacticalMarkDraft = Readonly<{
  id: string;
  kind: TacticalMarkKind;
  geometry: TacticalGeometry;
  label: string | null;
  detail: string | null;
  floor: number | null;
  victimStatus: VictimStatus | null;
  bearingDegrees: number | null;
  /** La que se tenía al editar; sin ella, es nueva. */
  version?: number;
}>;
export type TacticalWindInput = Readonly<{ fromDegrees: number; speedKmh: number }>;

/** Las capas que se encienden y apagan (decisión del front, sección «Lo que hará el front»). */
export type TacticalLayer = 'UNITS' | 'HYDRANTS' | 'AEDS' | 'SIDES' | 'ACCESS' | 'PEOPLE' | 'WATER' | 'FIRE' | 'NOTES' | 'WIND';

export const TACTICAL_LAYERS: readonly Readonly<{ key: TacticalLayer; label: string }>[] = [
  { key: 'UNITS', label: 'Unidades' },
  { key: 'HYDRANTS', label: 'Grifos' },
  { key: 'AEDS', label: 'DEA' },
  { key: 'SIDES', label: 'Sectores A-D' },
  { key: 'ACCESS', label: 'Accesos' },
  { key: 'PEOPLE', label: 'Personas' },
  { key: 'WATER', label: 'Agua' },
  { key: 'FIRE', label: 'Foco y riesgos' },
  { key: 'NOTES', label: 'Notas' },
  { key: 'WIND', label: 'Viento' },
];

type KindInfo = Readonly<{
  label: string;
  /** Para elegir el tipo: qué es, en pocas palabras. */
  hint: string;
  layer: TacticalLayer;
  geometries: readonly TacticalGeometryType[];
  tone: MapAreaTone;
  dashed?: boolean;
  hatch?: boolean;
}>;

/** Contrato 32: los tipos, con la geometría que admite cada uno (la primera es la de siempre). */
export const TACTICAL_KINDS: Record<TacticalMarkKind, KindInfo> = {
  FIRE: { label: 'Foco', hint: 'Dónde está el fuego', layer: 'FIRE', geometries: ['Point', 'Polygon'], tone: 'accent', hatch: true },
  HAZARD: { label: 'Riesgo', hint: 'Gas, eléctrico, derrumbe, materiales peligrosos', layer: 'FIRE', geometries: ['Point', 'Polygon'], tone: 'warning', hatch: true },
  VICTIM: { label: 'Persona', hint: 'Atrapada o por rescatar', layer: 'PEOPLE', geometries: ['Point'], tone: 'accent' },
  ACCESS: { label: 'Acceso', hint: 'Entrada o camino («entra por aquí»)', layer: 'ACCESS', geometries: ['Point', 'LineString'], tone: 'info', dashed: true },
  BLOCKED: { label: 'Corte', hint: 'Calle cortada o acceso cerrado', layer: 'ACCESS', geometries: ['Point', 'LineString'], tone: 'accent' },
  WATER_SOURCE: { label: 'Fuente de agua', hint: 'Piscina, estanque, río, tranque', layer: 'WATER', geometries: ['Point'], tone: 'info' },
  COMMAND_POST: { label: 'Puesto de comando', hint: 'Dónde está el mando', layer: 'UNITS', geometries: ['Point'], tone: 'inactive' },
  STAGING: { label: 'Zona de espera', hint: 'Dónde esperan los carros', layer: 'UNITS', geometries: ['Point', 'Polygon'], tone: 'inactive', hatch: true },
  SIDES: { label: 'Lados A-D', hint: 'A es el frente; B, C y D siguen como el reloj', layer: 'SIDES', geometries: ['Point'], tone: 'warning' },
  AREA: { label: 'Zona', hint: 'Perímetro, exclusión, sector de trabajo', layer: 'SIDES', geometries: ['Polygon'], tone: 'warning', dashed: true },
  NOTE: { label: 'Nota', hint: 'Un texto en el mapa', layer: 'NOTES', geometries: ['Point'], tone: 'info' },
};

/** El orden en que se ofrecen al marcar: lo más urgente primero. */
export const TACTICAL_KIND_ORDER: readonly TacticalMarkKind[] = ['FIRE', 'VICTIM', 'HAZARD', 'ACCESS', 'BLOCKED', 'SIDES', 'WATER_SOURCE', 'COMMAND_POST', 'STAGING', 'AREA', 'NOTE'];

export const VICTIM_STATUS_LABELS: Record<VictimStatus, string> = { POSSIBLE: 'Posible', CONFIRMED: 'Confirmada', RESCUED: 'Rescatada' };
export const VICTIM_STATUSES: readonly VictimStatus[] = ['POSSIBLE', 'CONFIRMED', 'RESCUED'];

export const GEOMETRY_LABELS: Record<TacticalGeometryType, string> = { Point: 'Un punto', LineString: 'Una línea', Polygon: 'Un área' };

/** La placa de una marca: la persona cambia según su estado. */
export function tacticalSymbol(kind: TacticalMarkKind, victimStatus: VictimStatus | null = null): TacticalSymbol | null {
  if (kind === 'SIDES') return null;
  if (kind === 'VICTIM') return `VICTIM_${victimStatus ?? 'POSSIBLE'}`;
  return kind;
}

/** «2º piso» para `floor: 1`, «1er piso» para 0, «subterráneo» para -1 (como lo escribe la bitácora). */
export function floorText(floor: number | null | undefined): string | null {
  if (floor === null || floor === undefined) return null;
  if (floor === 0) return '1er piso';
  if (floor < 0) return floor === -1 ? 'subterráneo' : `subterráneo ${-floor}`;
  return `${floor + 1}º piso`;
}

/** El nombre de la marca: «Persona (posible)», «Foco». */
export function markTitle(mark: Pick<TacticalMark, 'kind' | 'victimStatus'>): string {
  const kind = TACTICAL_KINDS[mark.kind].label;
  return mark.kind === 'VICTIM' && mark.victimStatus ? `${kind} (${VICTIM_STATUS_LABELS[mark.victimStatus].toLowerCase()})` : kind;
}

/** El texto en el mapa: «Persona postrada (posible) · 2º piso». */
export function markLabel(mark: Pick<TacticalMark, 'kind' | 'victimStatus' | 'label' | 'floor'>): string {
  const status = mark.kind === 'VICTIM' && mark.victimStatus ? ` (${VICTIM_STATUS_LABELS[mark.victimStatus].toLowerCase()})` : '';
  const name = mark.label ? `${mark.label}${status}` : markTitle(mark);
  return [name, floorText(mark.floor)].filter(Boolean).join(' · ');
}

const COMPASS = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'];

/** 8 rumbos, como la bitácora: 225 → «SO». */
export function compassText(degrees: number): string {
  return COMPASS[Math.round((((degrees % 360) + 360) % 360) / 45) % 8];
}

/** «Viento SO 15 km/h» (de dónde viene). */
export function windText(wind: Pick<TacticalWind, 'fromDegrees' | 'speedKmh'>): string {
  return `Viento ${compassText(wind.fromDegrees)} ${wind.speedKmh} km/h`;
}

/** Los rumbos para elegir el viento: de dónde viene. */
export const WIND_DIRECTIONS: readonly Readonly<{ degrees: number; label: string }>[] = COMPASS.map((label, index) => ({ degrees: index * 45, label }));

// --- Geometría -----------------------------------------------------------------------------------------------------

export function fromGeoJson(geometry: TacticalMark['geometry']): TacticalGeometry {
  const point = (c: readonly number[]): MapPoint => ({ lng: c[0], lat: c[1] });
  switch (geometry.type) {
    case 'Point':
      return { type: 'Point', point: point(geometry.coordinates as number[]) };
    case 'LineString':
      return { type: 'LineString', points: (geometry.coordinates as number[][]).map(point) };
    default: {
      const ring = ((geometry.coordinates as number[][][])[0] ?? []).map(point);
      // El anillo de GeoJSON repite el primer punto al final; en el mapa va abierto.
      const last = ring.at(-1);
      if (ring.length > 1 && last && last.lat === ring[0].lat && last.lng === ring[0].lng) ring.pop();
      return { type: 'Polygon', ring };
    }
  }
}

export function toGeoJson(geometry: TacticalGeometry): { type: TacticalGeometryType; coordinates: number[] | number[][] | number[][][] } {
  const pair = (p: MapPoint) => [round(p.lng), round(p.lat)];
  switch (geometry.type) {
    case 'Point':
      return { type: 'Point', coordinates: pair(geometry.point) };
    case 'LineString':
      return { type: 'LineString', coordinates: geometry.points.map(pair) };
    case 'Polygon': {
      const ring = geometry.ring.map(pair);
      return { type: 'Polygon', coordinates: [[...ring, ring[0]]] };
    }
  }
}

function round(value: number): number {
  return Number(value.toFixed(6));
}

/** Un punto a `meters` de `from`, hacia `bearing` (grados desde el norte). Para distancias cortas basta un plano. */
export function offset(from: MapPoint, bearing: number, meters: number): MapPoint {
  const radians = (bearing * Math.PI) / 180;
  const lat = from.lat + (meters * Math.cos(radians)) / 111_320;
  const lng = from.lng + (meters * Math.sin(radians)) / (111_320 * Math.cos((from.lat * Math.PI) / 180));
  return { lat, lng };
}

/** Dónde va cada letra de los lados: A hacia `bearing` y las otras en sentido horario, a 22 m del centro. */
export function sidesPoints(center: MapPoint, bearing: number, meters = 22): readonly Readonly<{ letter: string; point: MapPoint }>[] {
  return ['A', 'B', 'C', 'D'].map((letter, index) => ({ letter, point: offset(center, bearing + index * 90, meters) }));
}

/** El punto de una geometría para centrar o para el ancla de la placa. */
export function geometryAnchor(geometry: TacticalGeometry): MapPoint {
  if (geometry.type === 'Point') return geometry.point;
  const points = geometry.type === 'LineString' ? geometry.points : geometry.ring;
  const sum = points.reduce((acc, p) => ({ lat: acc.lat + p.lat, lng: acc.lng + p.lng }), { lat: 0, lng: 0 });
  return { lat: sum.lat / points.length, lng: sum.lng / points.length };
}

/** Mínimo de puntos de cada geometría para poder guardarla. */
export function geometryReady(type: TacticalGeometryType, points: readonly MapPoint[]): boolean {
  return points.length >= (type === 'Point' ? 1 : type === 'LineString' ? 2 : 3);
}

export function geometryFromPoints(type: TacticalGeometryType, points: readonly MapPoint[]): TacticalGeometry {
  if (type === 'Point') return { type, point: points[0] };
  if (type === 'LineString') return { type, points };
  return { type, ring: points };
}

// --- Al mapa ---------------------------------------------------------------------------------------------------------

/** Las marcas visibles según las capas encendidas, como formas del mapa. Los lados A-D van como cuatro letras. */
export function toMapShapes(marks: readonly TacticalMark[], layers: ReadonlySet<TacticalLayer>, selectedId: string | null = null): MapShape[] {
  const shapes: MapShape[] = [];
  for (const mark of marks) {
    const info = TACTICAL_KINDS[mark.kind];
    if (!layers.has(info.layer)) continue;
    const geometry = fromGeoJson(mark.geometry);
    const selected = mark.id === selectedId;
    if (mark.kind === 'SIDES' && geometry.type === 'Point') {
      for (const side of sidesPoints(geometry.point, mark.bearingDegrees ?? 0)) {
        shapes.push({ id: mark.id, geometry: { type: 'Point', point: side.point }, letter: side.letter, tone: info.tone, selected });
      }
      continue;
    }
    shapes.push({
      id: mark.id,
      geometry,
      symbol: tacticalSymbol(mark.kind, mark.victimStatus) ?? undefined,
      label: markLabel(mark),
      tone: mark.kind === 'VICTIM' && mark.victimStatus === 'RESCUED' ? 'success' : info.tone,
      dashed: info.dashed || (mark.kind === 'VICTIM' && mark.victimStatus === 'POSSIBLE'),
      hatch: info.hatch,
      selected,
    });
  }
  return shapes;
}

/** La línea del carro al grifo («G-114 · conectado B-2»), si se conocen los dos puntos. */
export function connectionShapes(
  connections: readonly TacticalConnection[],
  vehiclePoint: (connection: TacticalConnection) => MapPoint | null,
  hydrantPoint: (connection: TacticalConnection) => MapPoint | null,
): MapShape[] {
  const shapes: MapShape[] = [];
  for (const connection of connections) {
    const from = vehiclePoint(connection);
    const to = hydrantPoint(connection);
    if (!from || !to) continue;
    shapes.push({
      id: `connection-${connection.dispatchId}`,
      geometry: { type: 'LineString', points: [from, to] },
      label: `${connection.hydrant ?? 'Grifo'} · conectado ${connection.vehicleCode}`,
      tone: 'info',
    });
  }
  return shapes;
}

/** Los errores del contrato 32 en palabras. */
export function tacticalErrorText(code: string | null, details: Record<string, unknown> = {}): string {
  switch (code) {
    case 'STALE_TACTICAL_MARK':
      return 'Otra persona cambió esta marca. Cargamos la versión nueva: revisa y vuelve a guardar.';
    case 'TACTICAL_MARK_NOT_FOUND':
      return 'Esa marca ya no está: alguien la quitó.';
    case 'INCIDENT_CLOSED':
      return 'La emergencia ya está cerrada: el mapa no cambia.';
    case 'TOO_MANY_MARKS':
      return `El mapa ya tiene ${details['max'] ?? 200} marcas, el máximo. Quita las que ya no sirven.`;
    case 'INVALID_GEOMETRY':
      return GEOMETRY_REASONS[String(details['reason'])] ?? 'La marca no es válida. Dibújala de nuevo.';
    case 'ID_CONFLICT':
      return 'La marca chocó con otra. Vuelve a intentarlo.';
    case 'VALIDATION_ERROR':
      return 'Revisa los datos de la marca.';
    default:
      return 'No se pudo guardar. Revisa la conexión y vuelve a intentarlo.';
  }
}

const GEOMETRY_REASONS: Record<string, string> = {
  WRONG_TYPE: 'Ese tipo de marca no se dibuja así.',
  TOO_FAR: 'La marca queda a más de 10 km de la emergencia.',
  TOO_FEW_POINTS: 'Faltan puntos: una línea necesita 2 y un área, 3.',
  TOO_MANY_POINTS: 'Tiene demasiados puntos (hasta 100).',
  SELF_INTERSECTING: 'Los bordes del área se cruzan. Dibújala de nuevo, siguiendo el contorno.',
  OUT_OF_RANGE: 'La marca queda fuera de Chile.',
  TOO_SMALL: 'El área es muy chica (mínimo 1 m²).',
  TOO_LARGE: 'El área es muy grande (máximo 50 km²).',
};

/** Rechazos del lote de la tablet (contrato 32), para la lista de eventos rechazados. */
export const TACTICAL_REJECTION_LABELS: Record<string, string> = {
  TACTICAL_MARK_NOT_FOUND: 'la marca es de otra emergencia',
  TOO_MANY_MARKS: 'el mapa ya tiene el máximo de marcas',
  INVALID_GEOMETRY: 'la marca no tiene una forma válida',
  INVALID_MARK_FIELDS: 'la marca venía con datos de otro tipo',
};
