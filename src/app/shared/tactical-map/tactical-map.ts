import {
  EvacuationInCharge,
  EvacuationStatus,
  FireFrontIntensity,
  TacticalConnectionResponseDto,
  TacticalMapResponseDto,
  TacticalMarkKind,
  TacticalMarkResponseDto,
  TacticalWindResponseDto,
  TriageColor,
  VictimStatus,
  WaterSourceKind,
} from 'src/app/core/api/operations/models';
import type { MapAreaTone, MapPoint, MapShape, MapTriageTone, TacticalSymbol } from 'src/ui';

export type { EvacuationInCharge, EvacuationStatus, FireFrontIntensity, TacticalMarkKind, VictimStatus, WaterSourceKind };
export type TacticalMark = Readonly<TacticalMarkResponseDto>;
export type TacticalWind = Readonly<TacticalWindResponseDto>;
export type TacticalConnection = Readonly<TacticalConnectionResponseDto>;
export type TacticalMap = Readonly<TacticalMapResponseDto>;

/** La geometría de una marca, en puntos del mapa (GeoJSON va `[lng, lat]`). */
export type TacticalGeometry =
  | Readonly<{ type: 'Point'; point: MapPoint }>
  | Readonly<{ type: 'LineString'; points: readonly MapPoint[] }>
  | Readonly<{ type: 'Polygon'; ring: readonly MapPoint[] }>
  /** El perímetro de un incendio con focos separados (contrato 52). */
  | Readonly<{ type: 'MultiPolygon'; rings: readonly (readonly MapPoint[])[] }>;
export type TacticalGeometryType = TacticalGeometry['type'];
/** Lo que se dibuja a mano: el perímetro de varios focos se arma con varias áreas. */
export type DrawableGeometryType = Exclude<TacticalGeometryType, 'MultiPolygon'>;

/** Los datos propios de las marcas forestales (contrato 52); cada marca lleva solo el de su tipo. */
export type TacticalMarkExtras = Readonly<{
  lookout?: Readonly<{ firefighterId?: string | null; vehicleId?: string | null; radioChannel?: string | null }> | null;
  escapeRoute?: Readonly<{ safetyZoneMarkId?: string | null }> | null;
  safetyZone?: Readonly<{ capacity?: number | null }> | null;
  fireFront?: Readonly<{ intensity: FireFrontIntensity }> | null;
  evacuation?: Readonly<{ placeName: string; status: EvacuationStatus; homes?: number | null; inCharge?: EvacuationInCharge | null; refusing?: number | null; needsHelp?: number | null }> | null;
  meetingPoint?: Readonly<{ placeName: string; capacity?: number | null; shelter?: boolean }> | null;
  waterSource?: Readonly<{ kind?: WaterSourceKind | null; inUse?: boolean | null; waterSourceId?: string | null }> | null;
  /** Contrato 68: el color de triage de una «Zona» (solo `AREA`): el área roja, amarilla, verde o negra. */
  triageColor?: TriageColor | null;
}>;

/** Contrato 68: las áreas por color se nombran siempre («Área roja»), no solo con el color. */
export const TRIAGE_AREA_LABELS: Readonly<Record<TriageColor, string>> = { RED: 'Área roja', YELLOW: 'Área amarilla', GREEN: 'Área verde', BLACK: 'Área negra' };
/** El tono del mapa de cada color (tokens `triage-*`). */
export const TRIAGE_AREA_TONES: Readonly<Record<TriageColor, MapTriageTone>> = { RED: 'triage-red', YELLOW: 'triage-yellow', GREEN: 'triage-green', BLACK: 'triage-black' };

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
}> &
  TacticalMarkExtras;
export type TacticalWindInput = Readonly<{ fromDegrees: number; speedKmh: number; gustKmh?: number | null; temperatureC?: number | null; humidityPct?: number | null }>;

/**
 * Los campos de una marca para la API y la cola de la tablet (sin `id`, `kind`, `geometry` ni `version`): cada tipo lleva
 * solo lo suyo, porque el backend rechaza datos de otro tipo (`INVALID_MARK_FIELDS`).
 */
export function markFields(draft: TacticalMarkDraft) {
  return {
    label: draft.label,
    detail: draft.detail,
    floor: draft.floor,
    ...(draft.kind === 'VICTIM' ? { victimStatus: draft.victimStatus } : {}),
    ...(draft.kind === 'SIDES' ? { bearingDegrees: draft.bearingDegrees } : {}),
    ...(draft.kind === 'LOOKOUT' ? { lookout: draft.lookout ?? {} } : {}),
    ...(draft.kind === 'ESCAPE_ROUTE' ? { escapeRoute: draft.escapeRoute ?? {} } : {}),
    ...(draft.kind === 'SAFETY_ZONE' ? { safetyZone: draft.safetyZone ?? {} } : {}),
    ...(draft.kind === 'FIRE_FRONT' && draft.fireFront ? { fireFront: draft.fireFront } : {}),
    ...(draft.kind === 'EVACUATION_ZONE' && draft.evacuation ? { evacuation: draft.evacuation } : {}),
    ...(draft.kind === 'MEETING_POINT' && draft.meetingPoint ? { meetingPoint: draft.meetingPoint } : {}),
    ...(draft.kind === 'WATER_SOURCE' && draft.waterSource ? { waterSource: draft.waterSource } : {}),
    ...(draft.kind === 'AREA' ? { triageColor: draft.triageColor ?? null } : {}),
  };
}

/** Las capas que se encienden y apagan (decisión del front, sección «Lo que hará el front»). */
export type TacticalLayer = 'UNITS' | 'HYDRANTS' | 'AEDS' | 'SIDES' | 'ACCESS' | 'PEOPLE' | 'WATER' | 'FIRE' | 'NOTES' | 'WIND' | 'SAFETY' | 'EVACUATION' | 'AIR' | 'INTERFACE' | 'DAMAGES' | 'RESPONDERS';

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
  // Contrato 55: la zona de interfaz y su pre-plan, de solo lectura (solo se ofrece si la emergencia tiene una cerca).
  { key: 'INTERFACE', label: 'Interfaz' },
  // Contrato 56: el catastro de daños (solo se ofrece si la emergencia tiene alguno).
  { key: 'DAMAGES', label: 'Daños' },
  // Contrato 57: los voluntarios que comparten su ubicación, con su rastro (solo si hay alguno).
  { key: 'RESPONDERS', label: 'Voluntarios' },
];

/** Las capas del modo forestal (contrato 52): solo se ofrecen con el modo activo. */
export const WILDFIRE_LAYERS: readonly Readonly<{ key: TacticalLayer; label: string }>[] = [
  { key: 'SAFETY', label: 'Seguridad' },
  { key: 'EVACUATION', label: 'Evacuación' },
  { key: 'AIR', label: 'Medios aéreos' },
];

type KindInfo = Readonly<{
  label: string;
  /** Para elegir el tipo: qué es, en pocas palabras. */
  hint: string;
  layer: TacticalLayer;
  geometries: readonly DrawableGeometryType[];
  /** Solo con el modo forestal (contrato 52). */
  wildfire?: boolean;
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
  // Contrato 70: dónde descansa el personal y se le toman los signos.
  REHAB: { label: 'Rehabilitación', hint: 'Dónde descansa el personal y se toman sus signos', layer: 'UNITS', geometries: ['Point', 'Polygon'], tone: 'info' },
  SIDES: { label: 'Lados A-D', hint: 'A es el frente; B, C y D siguen como el reloj', layer: 'SIDES', geometries: ['Point'], tone: 'warning' },
  AREA: { label: 'Zona', hint: 'Perímetro, exclusión, sector de trabajo', layer: 'SIDES', geometries: ['Polygon'], tone: 'warning', dashed: true },
  NOTE: { label: 'Nota', hint: 'Un texto en el mapa', layer: 'NOTES', geometries: ['Point'], tone: 'info' },
  // Contrato 52: el modo forestal.
  PERIMETER: { label: 'Perímetro', hint: 'El borde del incendio. Uno solo, se actualiza', layer: 'FIRE', geometries: ['Polygon'], tone: 'accent', hatch: true, wildfire: true },
  FIRE_FRONT: { label: 'Frente activo', hint: 'Por dónde avanza el fuego', layer: 'FIRE', geometries: ['LineString'], tone: 'accent', wildfire: true },
  LOOKOUT: { label: 'Vigía', hint: 'Quién observa el fuego y su canal', layer: 'SAFETY', geometries: ['Point'], tone: 'inactive', wildfire: true },
  ESCAPE_ROUTE: { label: 'Ruta de escape', hint: 'Por dónde sale el personal', layer: 'SAFETY', geometries: ['LineString'], tone: 'success', dashed: true, wildfire: true },
  SAFETY_ZONE: { label: 'Zona segura', hint: 'Dónde se refugia el personal', layer: 'SAFETY', geometries: ['Point', 'Polygon'], tone: 'success', wildfire: true },
  EVACUATION_ZONE: { label: 'Zona de evacuación', hint: 'Población por evacuar, con su estado', layer: 'EVACUATION', geometries: ['Polygon'], tone: 'warning', hatch: true, wildfire: true },
  MEETING_POINT: { label: 'Punto de encuentro', hint: 'Adónde va la gente evacuada', layer: 'EVACUATION', geometries: ['Point'], tone: 'success', wildfire: true },
};

/** El orden en que se ofrecen al marcar: lo más urgente primero. */
export const TACTICAL_KIND_ORDER: readonly TacticalMarkKind[] = ['FIRE', 'VICTIM', 'HAZARD', 'ACCESS', 'BLOCKED', 'SIDES', 'WATER_SOURCE', 'COMMAND_POST', 'STAGING', 'REHAB', 'AREA', 'NOTE'];
/** En modo forestal, lo de la seguridad del personal y el fuego primero. */
export const WILDFIRE_KIND_ORDER: readonly TacticalMarkKind[] = ['PERIMETER', 'FIRE_FRONT', 'ESCAPE_ROUTE', 'SAFETY_ZONE', 'LOOKOUT', 'EVACUATION_ZONE', 'MEETING_POINT', 'VICTIM', 'BLOCKED', 'WATER_SOURCE', 'ACCESS', 'COMMAND_POST', 'STAGING', 'REHAB', 'HAZARD', 'FIRE', 'AREA', 'NOTE'];

export const FIRE_FRONT_INTENSITY_LABELS: Record<FireFrontIntensity, string> = { LOW: 'Baja', MEDIUM: 'Media', HIGH: 'Alta' };
export const EVACUATION_STATUS_LABELS: Record<EvacuationStatus, string> = { PENDING: 'Por evacuar', IN_PROGRESS: 'En curso', DONE: 'Evacuada' };
export const EVACUATION_IN_CHARGE_LABELS: Record<EvacuationInCharge, string> = { FIREFIGHTERS: 'Bomberos', POLICE: 'Carabineros', MUNICIPALITY: 'Municipalidad', OTHER: 'Otra institución' };
export const WATER_SOURCE_KIND_LABELS: Record<WaterSourceKind, string> = {
  RESERVOIR: 'Tranque',
  POOL: 'Piscina',
  TANK: 'Estanque',
  RIVER: 'Río o estero',
  RURAL_HYDRANT: 'Grifo rural',
  HELICOPTER_LOADING: 'Carga de helicóptero',
  OTHER: 'Otra',
};

export const VICTIM_STATUS_LABELS: Record<VictimStatus, string> = { POSSIBLE: 'Posible', CONFIRMED: 'Confirmada', RESCUED: 'Rescatada' };
export const VICTIM_STATUSES: readonly VictimStatus[] = ['POSSIBLE', 'CONFIRMED', 'RESCUED'];

export const GEOMETRY_LABELS: Record<DrawableGeometryType, string> = { Point: 'Un punto', LineString: 'Una línea', Polygon: 'Un área' };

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
export function markTitle(mark: Pick<TacticalMark, 'kind' | 'victimStatus'> & Partial<Pick<TacticalMark, 'triageColor'>>): string {
  if (mark.kind === 'AREA' && mark.triageColor) return TRIAGE_AREA_LABELS[mark.triageColor];
  const kind = TACTICAL_KINDS[mark.kind].label;
  return mark.kind === 'VICTIM' && mark.victimStatus ? `${kind} (${VICTIM_STATUS_LABELS[mark.victimStatus].toLowerCase()})` : kind;
}

/** El texto en el mapa: «Persona postrada (posible) · 2º piso». */
export function markLabel(mark: Pick<TacticalMark, 'kind' | 'victimStatus' | 'label' | 'floor'> & Partial<Pick<TacticalMark, 'evacuation' | 'meetingPoint' | 'fireFront' | 'lookout' | 'triageColor'>>): string {
  // Contrato 68: «Área roja · zona norte».
  if (mark.kind === 'AREA' && mark.triageColor) return [TRIAGE_AREA_LABELS[mark.triageColor], mark.label].filter(Boolean).join(' · ');
  const status = mark.kind === 'VICTIM' && mark.victimStatus ? ` (${VICTIM_STATUS_LABELS[mark.victimStatus].toLowerCase()})` : '';
  if (mark.kind === 'EVACUATION_ZONE' && mark.evacuation) return `${mark.evacuation.placeName} · ${EVACUATION_STATUS_LABELS[mark.evacuation.status]}`;
  if (mark.kind === 'MEETING_POINT' && mark.meetingPoint) return `${mark.meetingPoint.placeName}${mark.meetingPoint.shelter ? ' · albergue' : ''}`;
  if (mark.kind === 'FIRE_FRONT' && mark.fireFront) return `${mark.label ?? 'Frente activo'} · intensidad ${FIRE_FRONT_INTENSITY_LABELS[mark.fireFront.intensity].toLowerCase()}`;
  if (mark.kind === 'LOOKOUT' && mark.lookout?.radioChannel) return `${mark.label ?? 'Vigía'} · canal ${mark.lookout.radioChannel}`;
  const name = mark.label ? `${mark.label}${status}` : markTitle(mark);
  return [name, floorText(mark.floor)].filter(Boolean).join(' · ');
}

const COMPASS = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'];

/** 8 rumbos, como la bitácora: 225 → «SO». */
export function compassText(degrees: number): string {
  return COMPASS[Math.round((((degrees % 360) + 360) % 360) / 45) % 8];
}

/** «Viento SO 15 km/h» (de dónde viene), con las ráfagas si las hay: «Viento SO 15 km/h, ráfagas 40». */
export function windText(wind: Pick<TacticalWind, 'fromDegrees' | 'speedKmh'> & { gustKmh?: number | null }): string {
  return `Viento ${compassText(wind.fromDegrees)} ${wind.speedKmh} km/h${wind.gustKmh ? `, ráfagas ${wind.gustKmh}` : ''}`;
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
    case 'MultiPolygon':
      return { type: 'MultiPolygon', rings: (geometry.coordinates as number[][][][]).map((polygon) => openRing((polygon[0] ?? []).map(point))) };
    default:
      return { type: 'Polygon', ring: openRing(((geometry.coordinates as number[][][])[0] ?? []).map(point)) };
  }
}

/** El anillo de GeoJSON repite el primer punto al final; en el mapa va abierto. */
function openRing(ring: MapPoint[]): MapPoint[] {
  const last = ring.at(-1);
  if (ring.length > 1 && last && last.lat === ring[0].lat && last.lng === ring[0].lng) ring.pop();
  return ring;
}

export function toGeoJson(geometry: TacticalGeometry): { type: TacticalGeometryType; coordinates: number[] | number[][] | number[][][] | number[][][][] } {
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
    case 'MultiPolygon':
      return {
        type: 'MultiPolygon',
        coordinates: geometry.rings.map((points) => {
          const ring = points.map(pair);
          return [[...ring, ring[0]]];
        }),
      };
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
  const points = geometry.type === 'LineString' ? geometry.points : geometry.type === 'Polygon' ? geometry.ring : geometry.rings.flat();
  const sum = points.reduce((acc, p) => ({ lat: acc.lat + p.lat, lng: acc.lng + p.lng }), { lat: 0, lng: 0 });
  return { lat: sum.lat / points.length, lng: sum.lng / points.length };
}

/** Una geometría para el mapa: el perímetro con varios focos se dibuja como varias áreas. */
export function shapeGeometries(geometry: TacticalGeometry): MapShape['geometry'][] {
  return geometry.type === 'MultiPolygon' ? geometry.rings.map((ring) => ({ type: 'Polygon' as const, ring })) : [geometry];
}

/** Mínimo de puntos de cada geometría para poder guardarla. */
export function geometryReady(type: DrawableGeometryType, points: readonly MapPoint[]): boolean {
  return points.length >= (type === 'Point' ? 1 : type === 'LineString' ? 2 : 3);
}

export function geometryFromPoints(type: DrawableGeometryType, points: readonly MapPoint[]): TacticalGeometry {
  if (type === 'Point') return { type, point: points[0] };
  if (type === 'LineString') return { type, points };
  return { type, ring: points };
}

// --- Al mapa ---------------------------------------------------------------------------------------------------------

/** Las marcas visibles según las capas encendidas, como formas del mapa. Los lados A-D van como cuatro letras. */
export function toMapShapes(marks: readonly TacticalMark[], layers: ReadonlySet<TacticalLayer>, selectedId: string | null = null, risky: ReadonlySet<string> = new Set()): MapShape[] {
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
    const atRisk = risky.has(mark.id);
    const base = {
      id: mark.id,
      symbol: tacticalSymbol(mark.kind, mark.victimStatus) ?? undefined,
      label: atRisk ? `${markLabel(mark)} · EN RIESGO` : markLabel(mark),
      tone: atRisk ? ('accent' as const) : markTone(mark, info.tone),
      dashed: info.dashed || (mark.kind === 'VICTIM' && mark.victimStatus === 'POSSIBLE'),
      hatch: info.hatch || (mark.kind === 'EVACUATION_ZONE' && mark.evacuation?.status !== 'DONE'),
      selected,
    };
    if (geometry.type === 'MultiPolygon') {
      geometry.rings.forEach((ring, index) => shapes.push({ ...base, label: index === 0 ? base.label : undefined, symbol: index === 0 ? base.symbol : undefined, geometry: { type: 'Polygon', ring } }));
      continue;
    }
    shapes.push({ ...base, geometry: geometry as MapShape['geometry'] });
  }
  return shapes;
}

/** El color de una marca según su estado: la zona evacuada pasa a verde; el frente fuerte, a rojo. */
function markTone(mark: TacticalMark, tone: MapAreaTone): MapAreaTone {
  if (mark.kind === 'AREA' && mark.triageColor) return TRIAGE_AREA_TONES[mark.triageColor];
  if (mark.kind === 'VICTIM' && mark.victimStatus === 'RESCUED') return 'success';
  if (mark.kind === 'EVACUATION_ZONE') return mark.evacuation?.status === 'DONE' ? 'success' : mark.evacuation?.status === 'IN_PROGRESS' ? 'info' : 'warning';
  if (mark.kind === 'FIRE_FRONT') return mark.fireFront?.intensity === 'LOW' ? 'warning' : 'accent';
  return tone;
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
    case 'WILDFIRE_NOT_ACTIVE':
      return 'Activa el modo forestal para usar esto.';
    case 'PERIMETER_EXISTS':
      return 'Ya hay un perímetro: tócalo en el mapa y usa «Mover» para actualizarlo.';
    case 'AIR_ASSET_RELEASED':
      return 'Ese medio aéreo ya se retiró.';
    case 'TOO_MANY_MARKS':
      return `El mapa ya tiene ${details['max'] ?? 200} marcas, el máximo. Quita las que ya no sirven.`;
    case 'INVALID_GEOMETRY':
      return GEOMETRY_REASONS[String(details['reason'])] ?? 'La marca no es válida. Dibújala de nuevo.';
    case 'ID_CONFLICT':
      return 'La marca chocó con otra. Vuelve a intentarlo.';
    case 'TRIAGE_COLOR_NOT_AREA':
      return 'El color de triage va solo en una «Zona». Quítale el color o dibújala como zona.';
    case 'VALIDATION_ERROR':
      return 'Revisa los datos de la marca.';
    default:
      return 'No se pudo guardar. Revisa la conexión y vuelve a intentarlo.';
  }
}

const GEOMETRY_REASONS: Record<string, string> = {
  WRONG_TYPE: 'Ese tipo de marca no se dibuja así.',
  TOO_FAR: 'La marca queda demasiado lejos de la emergencia (10 km; 30 km en modo forestal).',
  TOO_FEW_POINTS: 'Faltan puntos: una línea necesita 2 y un área, 3.',
  TOO_MANY_POINTS: 'Tiene demasiados puntos (hasta 100).',
  SELF_INTERSECTING: 'Los bordes del área se cruzan. Dibújala de nuevo, siguiendo el contorno.',
  OUT_OF_RANGE: 'La marca queda fuera de Chile.',
  TOO_SMALL: 'El área es muy chica (mínimo 1 m²).',
  TOO_LARGE: 'El área es muy grande (50 km²; 2.000 km² el perímetro y la evacuación en modo forestal).',
};

/** Rechazos del lote de la tablet (contrato 32), para la lista de eventos rechazados. */
export const TACTICAL_REJECTION_LABELS: Record<string, string> = {
  TACTICAL_MARK_NOT_FOUND: 'la marca es de otra emergencia',
  TOO_MANY_MARKS: 'el mapa ya tiene el máximo de marcas',
  INVALID_GEOMETRY: 'la marca no tiene una forma válida',
  INVALID_MARK_FIELDS: 'la marca venía con datos de otro tipo',
  WILDFIRE_NOT_ACTIVE: 'la emergencia no está en modo forestal',
  WILDFIRE_ALERT_NOT_FOUND: 'la alerta forestal ya no existe',
  PERIMETER_EXISTS: 'ya había un perímetro: se actualiza el existente',
};
