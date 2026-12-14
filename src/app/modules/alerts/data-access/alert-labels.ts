import { FACT_REASON_LABELS } from 'src/app/modules/dispatch/data-access/dispatch-labels';
import { AlertResponse, AvailabilityReason, AvailabilityStatus, GeoPoint, MyAlert } from './alert.models';

export const RESPONSE_LABELS: Record<AlertResponse, string> = {
  GOING_TO_STATION: 'Voy en camino',
  GOING_TO_SCENE: 'Voy directo al lugar',
  NOT_AVAILABLE: 'No puedo asistir',
};

export const VEHICLE_STATUS_LABELS: Record<string, string> = {
  ALERTED: 'en alarma',
  EN_ROUTE: 'en ruta',
  ON_SCENE: 'en el lugar',
  LEAVING_SCENE: 'retirándose',
  IN_STATION: 'en el cuartel',
  OUT_OF_SERVICE: 'fuera de servicio',
};

/** «0-9» o «0-8». */
export function availabilityCode(status: AvailabilityStatus): string {
  return status === 'ON_DUTY' ? '0-9' : '0-8';
}

/** «Humo visible · personas atrapadas» (con mayúscula inicial). */
export function factsText(facts: readonly string[]): string {
  const text = facts.map((fact) => FACT_REASON_LABELS[fact as keyof typeof FACT_REASON_LABELS] ?? fact).join(' · ');
  return text ? text[0].toUpperCase() + text.slice(1) : '';
}

/** «B-2 y Q-2 · J-1 ya en camino»: los de mi compañía y, aparte, los de otras que ya van. */
export function dispatchText(alert: MyAlert): string {
  const mine = alert.vehicles.filter((v) => v.isMyCompany).map((v) => v.code);
  const moving = alert.vehicles.filter((v) => !v.isMyCompany && ['EN_ROUTE', 'ON_SCENE'].includes(v.vehicleStatus)).map((v) => v.code);
  const list = new Intl.ListFormat('es', { type: 'conjunction' });
  return [mine.length ? list.format(mine) : null, moving.length ? `${list.format(moving)} ya en camino` : null].filter(Boolean).join(' · ');
}

export const AVAILABILITY_REASON_LABELS: Record<AvailabilityReason, string> = {
  WORK: 'Trabajo',
  OUT_OF_TOWN: 'Fuera de la ciudad',
  SICK: 'Enfermo',
  OTHER: 'Otro',
};

/** Metros en línea recta (haversine). */
export function distanceMeters(from: GeoPoint, to: GeoPoint): number {
  const rad = (d: number) => (d * Math.PI) / 180;
  const h = Math.sin(rad(to.lat - from.lat) / 2) ** 2 + Math.cos(rad(from.lat)) * Math.cos(rad(to.lat)) * Math.sin(rad(to.lng - from.lng) / 2) ** 2;
  return 2 * 6_371_000 * Math.asin(Math.sqrt(h));
}

/** Distancia en línea recta, «1,8 km» o «650 m». */
export function distanceText(from: GeoPoint, to: GeoPoint): string {
  const meters = distanceMeters(from, to);
  return meters < 1000 ? `${Math.round(meters / 10) * 10} m` : `${(meters / 1000).toLocaleString('es-CL', { maximumFractionDigits: 1 })} km`;
}

/**
 * Minutos estimados de llegada (contrato 08, `etaMinutes`: «lo calcula el teléfono con su GPS»). La misma regla que usa
 * el backend con la ubicación en camino (contrato 66): línea recta × 1,3 por las calles, a 30 km/h, más 1 minuto para
 * estacionar y entrar. De 1 a 600, como acepta el backend.
 */
export function etaMinutes(from: GeoPoint, to: GeoPoint): number {
  const meters = distanceMeters(from, to) * 1.3;
  return Math.min(600, Math.max(1, Math.ceil(meters / 500 + 1)));
}

/** «0:32» o «12:05» desde un momento. */
export function sinceText(iso: string, now: Date): string {
  const seconds = Math.max(0, Math.floor((now.getTime() - new Date(iso).getTime()) / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

/** Waze con la ruta al punto (T-046); en la web abre la página de Waze. */
export function wazeUrl(point: GeoPoint): string {
  return `https://waze.com/ul?ll=${point.lat},${point.lng}&navigate=yes`;
}
