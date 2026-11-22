import { meters } from 'src/app/shared/hydrants';

/**
 * Ruta y tiempo de llegada (contrato 30). El backend recalcula la ruta con HERE al salir, cada 60 s y al desviarse; entre
 * un cálculo y otro `arrivalAt` queda fijo y el front descuenta el tiempo. La próxima indicación la elige el equipo con
 * su GPS sobre la línea, sin otra consulta.
 */
type Point = Readonly<{ lat: number; lng: number }>;
type Maneuver = Readonly<{ location: Point; distanceFromStartMeters: number }>;
type RouteLine = Readonly<{ geometry: Readonly<{ coordinates: readonly (readonly number[])[] }>; nextManeuvers: readonly Maneuver[] }>;

/** Minutos que faltan para `arrivalAt` (hacia arriba, nunca negativos), o `null` sin hora de llegada. */
export function minutesUntil(arrivalAt: string | null | undefined, now: number = Date.now()): number | null {
  if (!arrivalAt) return null;
  return Math.ceil(Math.max(0, new Date(arrivalAt).getTime() - now) / 60_000);
}

/** «01:31». */
export function arrivalClock(arrivalAt: string): string {
  return new Date(arrivalAt).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', hour12: false });
}

/** «1,9 km» o «300 m». */
export function routeDistance(distanceMeters: number): string {
  return distanceMeters < 1000 ? `${Math.round(distanceMeters / 10) * 10} m` : `${(distanceMeters / 1000).toLocaleString('es-CL', { maximumFractionDigits: 1 })} km`;
}

/** La línea de la ruta como puntos del mapa (`[lng, lat]` → `{ lat, lng }`). */
export function routePoints(route: RouteLine): Point[] {
  return route.geometry.coordinates.map(([lng, lat]) => ({ lat, lng }));
}

/** Cuánto se ha avanzado sobre la línea desde el inicio del cálculo: hasta el punto de la línea más cercano al carro. */
export function progressMeters(route: RouteLine, position: Point): number {
  const points = routePoints(route);
  if (points.length < 2) return 0;
  let best = 0;
  let bestGap = Infinity;
  let along = 0;
  for (let i = 0; i < points.length; i++) {
    if (i > 0) along += meters(points[i - 1], points[i]);
    const gap = meters(points[i], position);
    if (gap < bestGap) {
      bestGap = gap;
      best = along;
    }
  }
  return best;
}

/**
 * La próxima maniobra y cuánto falta para ella. Sin posición, la primera después del inicio. `null` si ya no queda
 * ninguna (o el carro pasó la última).
 */
export function nextManeuver<M extends Maneuver>(route: Readonly<{ geometry: RouteLine['geometry']; nextManeuvers: readonly M[] }>, position: Point | null): { maneuver: M; distanceMeters: number } | null {
  const along = position ? progressMeters(route, position) : 0;
  // 15 m de margen: al pasar la esquina ya se muestra la siguiente.
  const maneuver = route.nextManeuvers.find((item: M) => item.distanceFromStartMeters > along + 15);
  return maneuver ? { maneuver, distanceMeters: maneuver.distanceFromStartMeters - along } : null;
}
