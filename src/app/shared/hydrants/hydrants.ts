import {
  HydrantLocationSource as HydrantLocationSourceEnum,
  HydrantResponseDto,
  HydrantStatus as HydrantStatusEnum,
  HydrantType as HydrantTypeEnum,
  NearbyHydrantsResponseDto,
} from 'src/app/core/api/operations/models';
import { HYDRANT_STATUS_TEXT, MapHydrant, NearbyHydrant, NearbyHydrants } from 'src/ui';

/** Catastro de grifos (contrato 20): nombres del front sobre los tipos generados, compartidos por la tablet, la central, el oficial y el catastro. */
export type HydrantStatus = `${HydrantStatusEnum}`;
export type HydrantType = `${HydrantTypeEnum}`;
export type HydrantLocationSource = `${HydrantLocationSourceEnum}`;
export type Hydrant = Readonly<HydrantResponseDto>;
export type HydrantNearby = Readonly<NearbyHydrantsResponseDto>;

export const HYDRANT_STATUS_LABELS: Record<HydrantStatus, string> = HYDRANT_STATUS_TEXT;
/** Del más usable al menos: el orden de las opciones al cambiar el estado. */
export const HYDRANT_STATUSES: readonly HydrantStatus[] = ['AVAILABLE', 'LOW_PRESSURE', 'NO_PRESSURE', 'OUT_OF_SERVICE', 'UNKNOWN'];
/** Los que la central ve como «Grifos con problemas» (decisión 2: no vuelven solos a disponible). */
export const HYDRANT_PROBLEMS: readonly HydrantStatus[] = ['LOW_PRESSURE', 'NO_PRESSURE', 'OUT_OF_SERVICE'];

export const HYDRANT_TYPE_LABELS: Record<HydrantType, string> = { PILLAR: 'De columna', UNDERGROUND: 'Subterráneo', OTHER: 'Otro' };

export const HYDRANT_LOCATION_LABELS: Record<HydrantLocationSource, string> = {
  GPS: 'GPS en terreno',
  MAP: 'Marcado en el mapa',
  IMPORT: 'Planilla',
  GEOCODED: 'Desde la dirección, por confirmar',
};

/** Radio y cantidad de los cercanos (decisión 3), los mismos que calcula el backend. */
export const NEARBY_RADIUS_METERS = 300;
const NEARBY_MAX = 3;
const NEAREST_OUTSIDE_METERS = 2000;

/** «Por ubicar»: sin ubicación o ubicado desde la dirección, sin confirmar en terreno. */
export function needsLocation(hydrant: Hydrant): boolean {
  return !hydrant.location || hydrant.locationSource === 'GEOCODED';
}

/** Para la capa del mapa: los que tienen ubicación, con los cercanos destacados. */
export function toMapHydrants(hydrants: readonly Hydrant[], highlighted: ReadonlySet<string> = new Set()): MapHydrant[] {
  return hydrants.flatMap((hydrant) =>
    hydrant.location ? [{ id: hydrant.id, point: hydrant.location, code: hydrant.code, status: hydrant.status, highlighted: highlighted.has(hydrant.id) }] : [],
  );
}

export function nearbyIds(nearby: HydrantNearby | null | undefined): Set<string> {
  if (!nearby) return new Set();
  return new Set([...nearby.hydrants, ...(nearby.nearestOutside ? [nearby.nearestOutside] : [])].map((hydrant) => hydrant.id));
}

/**
 * Los cercanos a un punto, calculados en el equipo con la lista guardada (la tablet en reposo, sin emergencia):
 * la misma regla del backend (hasta 3 a menos de 300 m; si no, el más cercano hasta 2 km).
 */
export function nearestHydrants(hydrants: readonly Hydrant[], point: Readonly<{ lat: number; lng: number }>): NearbyHydrants {
  const ranked = hydrants
    .flatMap((hydrant): NearbyHydrant[] =>
      hydrant.location
        ? [{ id: hydrant.id, code: hydrant.code, status: hydrant.status, statusNote: hydrant.statusNote, lastInspectedOn: hydrant.lastInspectedOn, distanceMeters: Math.round(meters(point, hydrant.location)) }]
        : [],
    )
    .sort((a, b) => a.distanceMeters - b.distanceMeters);
  const inside = ranked.filter((hydrant) => hydrant.distanceMeters <= NEARBY_RADIUS_METERS).slice(0, NEARBY_MAX);
  const outside = inside.length ? null : (ranked.find((hydrant) => hydrant.distanceMeters <= NEAREST_OUTSIDE_METERS) ?? null);
  return { radiusMeters: NEARBY_RADIUS_METERS, hydrants: inside, nearestOutside: outside };
}

/** Distancia en línea recta (haversine), en metros. */
export function meters(a: Readonly<{ lat: number; lng: number }>, b: Readonly<{ lat: number; lng: number }>): number {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * 6_371_000 * Math.asin(Math.sqrt(h));
}

/** «12/09/2026» desde `YYYY-MM-DD`. */
export function inspectedLabel(date: string | null): string | null {
  if (!date) return null;
  const [year, month, day] = date.split('-');
  return `${day}/${month}/${year}`;
}
