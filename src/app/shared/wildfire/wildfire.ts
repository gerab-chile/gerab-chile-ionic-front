import {
  AirAssetAgency,
  AirAssetKind,
  AirAssetResponseDto,
  DropZoneResponseDto,
  LacesItem,
  WaterSourceResponseDto,
  WildfireAlertKind,
  WildfireAlertResponseDto,
  WildfirePerimeterVersionResponseDto,
  WildfireResponseDto,
  WildfireSettingsResponseDto,
  WildfireThreat,
} from 'src/app/core/api/operations/models';
import type { MapPoint } from 'src/ui';
import { compassText, TacticalMark, TacticalWind } from '../tactical-map/tactical-map';

/** Modo forestal de una emergencia (contrato 52). Nombres del front sobre los tipos generados. */
export type Wildfire = Readonly<WildfireResponseDto>;
export type WildfireAlert = Readonly<WildfireAlertResponseDto>;
export type AirAsset = Readonly<AirAssetResponseDto>;
export type DropZone = Readonly<DropZoneResponseDto>;
export type WaterSource = Readonly<WaterSourceResponseDto>;
export type PerimeterVersion = Readonly<WildfirePerimeterVersionResponseDto>;
export type WildfireSettings = Readonly<WildfireSettingsResponseDto>;
export type { AirAssetAgency, AirAssetKind, LacesItem, WildfireAlertKind, WildfireThreat };

export const AIR_KIND_LABELS: Record<AirAssetKind, string> = { HELICOPTER: 'Helicóptero', AIRPLANE: 'Avión' };
export const AIR_AGENCY_LABELS: Record<AirAssetAgency, string> = { CONAF: 'CONAF', AIR_FORCE: 'Fuerza Aérea', PRIVATE: 'Privado', OTHER: 'Otra institución' };
export const LACES_LABELS: Record<LacesItem, string> = { LOOKOUT: 'Sin vigía', ESCAPE_ROUTE: 'Sin rutas de escape', SAFETY_ZONE: 'Sin zona segura' };
export const ALERT_KIND_LABELS: Record<WildfireAlertKind, string> = { WIND_SHIFT: 'Cambio de viento', SAFETY_AT_RISK: 'Zona en riesgo', THIRTY_RULE: 'Regla 30-30-30' };

/** «128,4 ha». */
export function hectaresText(hectares: number | null | undefined): string {
  if (hectares === null || hectares === undefined) return '—';
  return `${hectares.toLocaleString('es-CL', { maximumFractionDigits: 1, minimumFractionDigits: hectares < 100 ? 1 : 0 })} ha`;
}

/** «+23,1 ha en la última hora», o nada si no hay con qué comparar. */
export function growthText(growth: number | null | undefined): string {
  if (growth === null || growth === undefined) return '';
  const sign = growth > 0 ? '+' : growth < 0 ? '−' : '';
  return `${sign}${Math.abs(growth).toLocaleString('es-CL', { maximumFractionDigits: 1 })} ha en la última hora`;
}

/** «SO 22 km/h, ráfagas 40 · 31 °C · 24 %». */
export function weatherLine(wind: Pick<TacticalWind, 'fromDegrees' | 'speedKmh'> & { gustKmh?: number | null; temperatureC?: number | null; humidityPct?: number | null }): string {
  return [
    `${compassText(wind.fromDegrees)} ${wind.speedKmh} km/h${wind.gustKmh ? `, ráfagas ${wind.gustKmh}` : ''}`,
    wind.temperatureC !== null && wind.temperatureC !== undefined ? `${Math.round(wind.temperatureC)} °C` : null,
    wind.humidityPct !== null && wind.humidityPct !== undefined ? `${Math.round(wind.humidityPct)} % de humedad` : null,
  ]
    .filter(Boolean)
    .join(' · ');
}

/** Las alertas que siguen pidiendo atención: las que yo no he marcado «Visto». */
export function pendingAlerts(wildfire: Wildfire | null): readonly WildfireAlert[] {
  return (wildfire?.alerts ?? []).filter((alert) => !alert.acknowledgedByMe);
}

/** Las rutas y zonas en riesgo: con una alerta sin «Visto» de alguien, o de los últimos 30 minutos. */
export function riskyMarkIds(wildfire: Wildfire | null, now = Date.now()): ReadonlySet<string> {
  const ids = new Set<string>();
  for (const alert of wildfire?.alerts ?? []) {
    if (alert.kind !== 'SAFETY_AT_RISK' || !alert.markId) continue;
    if (!alert.acknowledged || now - new Date(alert.raisedAt).getTime() < 30 * 60_000) ids.add(alert.markId);
  }
  return ids;
}

/** Las zonas de no ingreso que siguen vigentes (no llega evento al vencer: se ocultan a su hora). */
export function liveDropZones(wildfire: Wildfire | null, now = Date.now()): readonly DropZone[] {
  return (wildfire?.dropZones ?? []).filter((zone) => new Date(zone.until).getTime() > now);
}

/** Un círculo como polígono de 32 lados, para dibujar la zona de no ingreso. */
export function circleRing(center: MapPoint, radiusM: number, sides = 32): MapPoint[] {
  const ring: MapPoint[] = [];
  for (let i = 0; i < sides; i++) {
    const bearing = (i / sides) * 2 * Math.PI;
    ring.push({
      lat: center.lat + (radiusM * Math.cos(bearing)) / 111_320,
      lng: center.lng + (radiusM * Math.sin(bearing)) / (111_320 * Math.cos((center.lat * Math.PI) / 180)),
    });
  }
  return ring;
}

// --- La alerta sin señal en la tablet (decisión 8): la misma regla que el backend ------------------------------------

type Xy = Readonly<{ x: number; y: number }>;

/** Puntos de una marca en metros, en un plano local alrededor de `origin` (sirve para algunos km). */
function toXy(origin: MapPoint, point: readonly number[]): Xy {
  const [lng, lat] = point;
  return { x: (lng - origin.lng) * 111_320 * Math.cos((origin.lat * Math.PI) / 180), y: (lat - origin.lat) * 111_320 };
}

/** Los segmentos y vértices de una geometría GeoJSON del mapa táctico, en metros. */
function parts(geometry: TacticalMark['geometry'], origin: MapPoint): { points: Xy[]; segments: [Xy, Xy][]; rings: Xy[][] } {
  const coords = geometry.coordinates as unknown;
  const xy = (c: number[]) => toXy(origin, c);
  const segmentsOf = (line: Xy[], close: boolean): [Xy, Xy][] => {
    const out: [Xy, Xy][] = [];
    for (let i = 0; i < line.length - 1; i++) out.push([line[i], line[i + 1]]);
    if (close && line.length > 2) out.push([line[line.length - 1], line[0]]);
    return out;
  };
  switch (geometry.type) {
    case 'Point':
      return { points: [xy(coords as number[])], segments: [], rings: [] };
    case 'LineString': {
      const line = (coords as number[][]).map(xy);
      return { points: line, segments: segmentsOf(line, false), rings: [] };
    }
    case 'Polygon': {
      const ring = ((coords as number[][][])[0] ?? []).map(xy);
      return { points: ring, segments: segmentsOf(ring, true), rings: [ring] };
    }
    default: {
      const rings = (coords as number[][][][]).map((polygon) => (polygon[0] ?? []).map(xy));
      return { points: rings.flat(), segments: rings.flatMap((ring) => segmentsOf(ring, true)), rings };
    }
  }
}

function pointSegment(p: Xy, [a, b]: [Xy, Xy]): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const length = dx * dx + dy * dy;
  const t = length ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / length)) : 0;
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

function inside(p: Xy, ring: readonly Xy[]): boolean {
  let hit = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i];
    const b = ring[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) hit = !hit;
  }
  return hit;
}

/** La distancia en metros entre dos marcas (0 si se tocan o una está dentro de la otra). */
export function markDistance(a: TacticalMark, b: TacticalMark, origin: MapPoint): number {
  const pa = parts(a.geometry, origin);
  const pb = parts(b.geometry, origin);
  if (pa.points.some((p) => pb.rings.some((ring) => inside(p, ring))) || pb.points.some((p) => pa.rings.some((ring) => inside(p, ring)))) return 0;
  let best = Infinity;
  for (const p of pa.points) for (const s of pb.segments.length ? pb.segments : pb.points.map((q) => [q, q] as [Xy, Xy])) best = Math.min(best, pointSegment(p, s));
  for (const p of pb.points) for (const s of pa.segments.length ? pa.segments : pa.points.map((q) => [q, q] as [Xy, Xy])) best = Math.min(best, pointSegment(p, s));
  return best;
}

/** Si el viento (de dónde viene) sopla desde `threat` hacia `target`: dentro de ±45° del rumbo. */
export function windTowards(threat: TacticalMark, target: TacticalMark, windFrom: number, origin: MapPoint): boolean {
  const center = (m: TacticalMark) => {
    const points = parts(m.geometry, origin).points;
    return { x: points.reduce((n, p) => n + p.x, 0) / points.length, y: points.reduce((n, p) => n + p.y, 0) / points.length };
  };
  const from = center(threat);
  const to = center(target);
  const bearing = ((Math.atan2(to.x - from.x, to.y - from.y) * 180) / Math.PI + 360) % 360;
  const goingTo = (windFrom + 180) % 360;
  const diff = Math.abs(((bearing - goingTo + 540) % 360) - 180);
  return diff <= 45;
}

export type LocalRisk = Readonly<{ markId: string; threat: WildfireThreat; threatMarkId: string | null; distanceM: number }>;

/**
 * Las rutas de escape y zonas seguras en riesgo con lo que tiene la tablet: a `riskM` o menos del perímetro o de un
 * frente, o a `windRiskM` o menos con el viento soplando hacia ellas.
 */
export function localRisks(marks: readonly TacticalMark[], windFrom: number | null, origin: MapPoint, riskM: number, windRiskM: number): LocalRisk[] {
  const threats = marks.filter((m) => m.kind === 'PERIMETER' || m.kind === 'FIRE_FRONT');
  const targets = marks.filter((m) => m.kind === 'ESCAPE_ROUTE' || m.kind === 'SAFETY_ZONE');
  const risks: LocalRisk[] = [];
  for (const target of targets) {
    let found: LocalRisk | null = null;
    for (const threat of threats) {
      const distance = markDistance(threat, target, origin);
      const kind: WildfireThreat = threat.kind === 'PERIMETER' ? 'PERIMETER' : 'FIRE_FRONT';
      if (distance <= riskM) found = !found || distance < found.distanceM ? { markId: target.id, threat: kind, threatMarkId: threat.id, distanceM: distance } : found;
      else if (windFrom !== null && distance <= windRiskM && windTowards(threat, target, windFrom, origin) && !found)
        found = { markId: target.id, threat: 'WIND', threatMarkId: threat.id, distanceM: distance };
    }
    if (found) risks.push(found);
  }
  return risks;
}

/** Errores del contrato 52 en palabras (los del mapa táctico van con `tacticalErrorText`). */
export function wildfireErrorText(code: string | null | undefined, status: number): string {
  switch (code) {
    case 'WILDFIRE_NOT_ACTIVE':
      return 'Activa el modo forestal para usar esto.';
    case 'AIR_ASSET_RELEASED':
      return 'Ese medio aéreo ya se retiró.';
    case 'INCIDENT_CLOSED':
      return 'La emergencia está cerrada.';
    case 'STALE_UPDATE':
    case 'VERSION_CONFLICT':
    case 'STALE_WILDFIRE_SETTINGS':
      return 'Otra persona hizo cambios. Se cargó lo último.';
    case 'PERMISSION_DENIED':
    case 'FORBIDDEN':
      return 'No tienes permiso para hacer esto.';
    case 'VALIDATION_ERROR':
      return 'Revisa los datos.';
  }
  if (status === 0) return 'No hay conexión. Vuelve a intentarlo.';
  return 'No se pudo guardar. Vuelve a intentarlo.';
}
