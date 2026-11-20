import type { GeoJSONFeature as MapGeoJSONFeature } from 'maplibre-gl';

/** Caja en grados. */
export type MapBounds = Readonly<{ minLat: number; minLng: number; maxLat: number; maxLng: number }>;
export type MapLine = readonly (readonly [number, number])[];

/**
 * Contexto del terreno en vectores (contrato 27): caminos, agua y lugares de una zona, tomados de las teselas de Protomaps
 * (OpenStreetMap) ya cargadas, recortados a la caja y simplificados. En [lng, lat]. Sirve para dibujar un esquema sin
 * teselas (el PDF del reporte de búsqueda).
 */
export type MapVectorContext = Readonly<{
  roads: readonly Readonly<{ name: string | null; kind: 'MAJOR' | 'MINOR' | 'PATH'; line: MapLine }>[];
  water: readonly Readonly<{ name: string | null; kind: 'RIVER' | 'STREAM'; line: MapLine }>[];
  waterAreas: readonly Readonly<{ name: string | null; ring: MapLine }>[];
  places: readonly Readonly<{ name: string; point: readonly [number, number] }>[];
}>;

/** Nivel 1: todo; nivel 2: sin senderos ni calles menores y más simplificado (si el backend dice que es mucho). */
export type MapContextLevel = 1 | 2;

const LIMITS = { features: 400, points: 4000, places: 100 };

export function buildVectorContext(
  features: { roads: MapGeoJSONFeature[]; water: MapGeoJSONFeature[]; places: MapGeoJSONFeature[] },
  bounds: MapBounds,
  level: MapContextLevel,
): MapVectorContext {
  // Tolerancia en grados: ~8 m en el nivel 1, ~25 m en el 2 (a la latitud de Chile central, 1° ≈ 111 km).
  const tolerance = level === 1 ? 0.00007 : 0.00022;
  const inside = (lng: number, lat: number) => lng >= bounds.minLng && lng <= bounds.maxLng && lat >= bounds.minLat && lat <= bounds.maxLat;
  const seen = new Set<string>();

  const roads: { name: string | null; kind: 'MAJOR' | 'MINOR' | 'PATH'; line: MapLine }[] = [];
  for (const feature of features.roads) {
    const kind = roadKind(feature.properties?.['kind']);
    if (!kind || (level === 2 && kind !== 'MAJOR')) continue;
    for (const line of lines(feature)) {
      for (const part of clip(line, inside)) addLine(roads, seen, { name: nameOf(feature), kind, line: simplify(part, tolerance) });
    }
  }

  const water: { name: string | null; kind: 'RIVER' | 'STREAM'; line: MapLine }[] = [];
  const waterAreas: { name: string | null; ring: MapLine }[] = [];
  for (const feature of features.water) {
    if (feature.geometry.type === 'LineString' || feature.geometry.type === 'MultiLineString') {
      const kind = waterKind(feature.properties?.['kind_detail'] ?? feature.properties?.['kind']);
      for (const line of lines(feature)) {
        for (const part of clip(line, inside)) addLine(water, seen, { name: nameOf(feature), kind, line: simplify(part, tolerance) });
      }
    } else if (feature.geometry.type === 'Polygon' || feature.geometry.type === 'MultiPolygon') {
      const polygons = feature.geometry.type === 'Polygon' ? [feature.geometry.coordinates] : feature.geometry.coordinates;
      for (const polygon of polygons) {
        const ring = (polygon[0] ?? []) as [number, number][];
        if (!ring.some(([lng, lat]) => inside(lng, lat))) continue;
        const simple = simplify(ring.map(([lng, lat]) => [clamp(lng, bounds.minLng, bounds.maxLng), clamp(lat, bounds.minLat, bounds.maxLat)] as const), tolerance);
        const key = JSON.stringify(simple);
        if (simple.length >= 4 && !seen.has(key)) {
          seen.add(key);
          waterAreas.push({ name: nameOf(feature), ring: simple });
        }
      }
    }
  }

  const places: { name: string; point: readonly [number, number] }[] = [];
  const placeNames = new Set<string>();
  for (const feature of features.places) {
    const name = nameOf(feature);
    if (!name || placeNames.has(name) || feature.geometry.type !== 'Point') continue;
    const [lng, lat] = feature.geometry.coordinates as [number, number];
    if (!inside(lng, lat)) continue;
    placeNames.add(name);
    places.push({ name: name.slice(0, 80), point: [round(lng), round(lat)] });
  }

  return fit({ roads, water, waterAreas, places: places.slice(0, LIMITS.places) });
}

/** Si se pasa del límite, saca primero lo menos importante: senderos, calles menores, esteros. */
function fit(context: MapVectorContext): MapVectorContext {
  const count = (c: MapVectorContext) => ({
    features: c.roads.length + c.water.length + c.waterAreas.length,
    points: [...c.roads.map((r) => r.line.length), ...c.water.map((w) => w.line.length), ...c.waterAreas.map((a) => a.ring.length)].reduce((a, b) => a + b, 0),
  });
  let current = context;
  const steps: ((c: MapVectorContext) => MapVectorContext)[] = [
    (c) => ({ ...c, roads: c.roads.filter((r) => r.kind !== 'PATH') }),
    (c) => ({ ...c, water: c.water.filter((w) => w.kind === 'RIVER' || !!w.name) }),
    (c) => ({ ...c, roads: c.roads.filter((r) => r.kind === 'MAJOR' || !!r.name) }),
    (c) => ({ ...c, roads: c.roads.filter((r) => r.kind === 'MAJOR') }),
  ];
  for (const step of steps) {
    const { features, points } = count(current);
    if (features <= LIMITS.features && points <= LIMITS.points) return current;
    current = step(current);
  }
  // Último recurso: las líneas más largas primero, hasta el tope.
  const { features, points } = count(current);
  if (features <= LIMITS.features && points <= LIMITS.points) return current;
  let budget = LIMITS.points;
  const keep = <T extends { line: MapLine }>(list: readonly T[]) =>
    [...list].sort((a, b) => b.line.length - a.line.length).filter((item) => (budget -= item.line.length) >= 0);
  return { ...current, roads: keep(current.roads).slice(0, LIMITS.features / 2), water: keep(current.water).slice(0, LIMITS.features / 4), waterAreas: [] };
}

function addLine<T extends { line: MapLine }>(list: T[], seen: Set<string>, item: T) {
  if (item.line.length < 2) return;
  const key = JSON.stringify(item.line);
  if (seen.has(key)) return;
  seen.add(key);
  list.push(item);
}

function roadKind(kind: unknown): 'MAJOR' | 'MINOR' | 'PATH' | null {
  if (kind === 'highway' || kind === 'major_road') return 'MAJOR';
  if (kind === 'minor_road' || kind === 'other') return 'MINOR';
  if (kind === 'path') return 'PATH';
  return null;
}

function waterKind(kind: unknown): 'RIVER' | 'STREAM' {
  return kind === 'river' ? 'RIVER' : 'STREAM';
}

function nameOf(feature: MapGeoJSONFeature): string | null {
  const name = feature.properties?.['name:es'] ?? feature.properties?.['name'];
  return typeof name === 'string' && name.trim() ? name.trim().slice(0, 80) : null;
}

function lines(feature: MapGeoJSONFeature): [number, number][][] {
  if (feature.geometry.type === 'LineString') return [feature.geometry.coordinates as [number, number][]];
  if (feature.geometry.type === 'MultiLineString') return feature.geometry.coordinates as [number, number][][];
  return [];
}

/** Partes de la línea dentro de la caja (se corta al salir; sin intersección exacta, basta para un esquema). */
function clip(line: [number, number][], inside: (lng: number, lat: number) => boolean): [number, number][][] {
  const parts: [number, number][][] = [];
  let current: [number, number][] = [];
  for (const point of line) {
    if (inside(point[0], point[1])) current.push(point);
    else if (current.length) {
      parts.push(current);
      current = [];
    }
  }
  if (current.length) parts.push(current);
  return parts.filter((part) => part.length >= 2);
}

/** Douglas-Peucker, con 6 decimales (~10 cm). */
function simplify(line: readonly (readonly [number, number])[], tolerance: number): MapLine {
  if (line.length <= 2) return line.map(([lng, lat]) => [round(lng), round(lat)] as const);
  const keep = new Array<boolean>(line.length).fill(false);
  keep[0] = keep[line.length - 1] = true;
  const stack: [number, number][] = [[0, line.length - 1]];
  while (stack.length) {
    const [start, end] = stack.pop()!;
    let max = 0;
    let index = -1;
    for (let i = start + 1; i < end; i++) {
      const distance = segmentDistance(line[i], line[start], line[end]);
      if (distance > max) {
        max = distance;
        index = i;
      }
    }
    if (max > tolerance && index > 0) {
      keep[index] = true;
      stack.push([start, index], [index, end]);
    }
  }
  return line.filter((_, i) => keep[i]).map(([lng, lat]) => [round(lng), round(lat)] as const);
}

function segmentDistance(p: readonly [number, number], a: readonly [number, number], b: readonly [number, number]): number {
  const [x, y] = p;
  const [x1, y1] = a;
  const [x2, y2] = b;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const length = dx * dx + dy * dy;
  const t = length ? Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / length)) : 0;
  return Math.hypot(x - (x1 + t * dx), y - (y1 + t * dy));
}

function round(value: number): number {
  return Math.round(value * 1e6) / 1e6;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
