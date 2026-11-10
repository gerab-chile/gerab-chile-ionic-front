import { AlertResponseType, CrewRole, IncidentEventOrigin } from 'src/app/core/api/operations/models';
import { readApiError } from 'src/app/core/utils';
import { StatusDotState } from 'src/ui';
import { MyCompanyVehicle, MyIncidentDetail } from './company.models';

export function clock(iso: string | null | undefined): string {
  return iso ? new Date(iso).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', hour12: false }) : '';
}

/** «10 nov» (la hora va aparte, en IBM Plex Mono). */
export function day(iso: string): string {
  return new Date(iso).toLocaleDateString('es-CL', { day: 'numeric', month: 'short' }).replace('.', '');
}

/** «10 nov · 01:25» (texto para lectores de pantalla). */
export function dayAndTime(iso: string): string {
  return `${day(iso)} · ${clock(iso)}`;
}

/** Punto de estado del carro en «Mi compañía ahora» (siempre va con su texto). */
export function vehicleState(vehicle: MyCompanyVehicle): StatusDotState {
  if (vehicle.status === 'ON_INCIDENT') return 'en-route';
  if (vehicle.status === 'OUT_OF_SERVICE') return 'inactive';
  if (vehicle.readiness === 'READY') return 'available';
  if (vehicle.readiness === 'DELAYED' || vehicle.readiness === 'NO_DRIVER') return 'en-route';
  return 'inactive';
}

/** «En emergencia N° 43 · salió 01:25», «Sale ya · 1 maquinista», «Fuera de servicio · en taller». */
export function vehicleLine(vehicle: MyCompanyVehicle): string {
  if (vehicle.status === 'ON_INCIDENT') {
    const departed = vehicle.incident?.departedAt ? ` · salió ${clock(vehicle.incident.departedAt)}` : '';
    return vehicle.incident ? `En emergencia N° ${vehicle.incident.number}${departed}` : 'En una emergencia';
  }
  if (vehicle.status === 'OUT_OF_SERVICE')
    return vehicle.outOfServiceReason ? `Fuera de servicio · ${vehicle.outOfServiceReason}` : 'Fuera de servicio';
  const crew = vehicle.crewShort ? ' · falta dotación' : '';
  switch (vehicle.readiness) {
    case 'READY':
      return `Sale ya · ${vehicle.driversAtStation} ${
        vehicle.driversAtStation === 1 ? 'maquinista' : 'maquinistas'
      }${crew}`;
    case 'DELAYED':
      return `Con demora · maquinista 0-9 fuera${crew}`;
    case 'NO_DRIVER':
      return 'Sin maquinista';
    case 'DISPATCHED':
      return 'En una emergencia';
    default:
      return 'Fuera de servicio';
  }
}

/** Mi respuesta a la alarma, en pasado (lista y detalle de emergencias). */
export const MY_RESPONSE_LABELS: Record<AlertResponseType, string> = {
  GOING_TO_STATION: 'Fui al cuartel',
  GOING_TO_SCENE: 'Fui directo',
  NOT_AVAILABLE: 'No pude ir',
};

export const CREW_ROLE_LABELS: Record<CrewRole, string> = {
  DRIVER: 'Maquinista',
  OFFICER: 'Oficial',
  CREW: 'Dotación',
};

export const LOG_ORIGIN_LABELS: Record<IncidentEventOrigin, string> = {
  DISPATCH_CENTER: 'Central',
  VEHICLE_TABLET: 'Tablet',
  OFFICER: 'Oficial',
  SYSTEM: 'Sistema',
};

/** Las horas del parte, en orden. */
export const INCIDENT_TIMES: readonly Readonly<{ key: keyof MyIncidentDetail['times']; label: string }>[] = [
  { key: 'receivedAt', label: 'Llamado' },
  { key: 'alarmAt', label: 'Alarma' },
  { key: 'firstDepartureAt', label: 'Primera salida' },
  { key: 'firstOnSceneAt', label: '6-3 en el lugar' },
  { key: 'controlledAt', label: '6-7 controlada' },
  { key: 'operationallyClosedAt', label: 'Cierre operativo' },
];

/** Período de la lista de emergencias (el backend acepta hasta 366 días). */
export type IncidentRange = '30' | '90' | '365';
export const INCIDENT_RANGES: readonly Readonly<{ value: IncidentRange; label: string }>[] = [
  { value: '30', label: '30 días' },
  { value: '90', label: '90 días' },
  { value: '365', label: '1 año' },
];

/** Fechas locales `from` y `to` de los últimos `days` días (hoy incluido). */
export function rangeDates(days: number): Readonly<{ from: string; to: string }> {
  const to = new Date();
  const from = new Date(to);
  from.setDate(from.getDate() - (days - 1));
  return { from: isoDate(from), to: isoDate(to) };
}

function isoDate(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(
    2,
    '0',
  )}`;
}

/** Error de las pantallas del voluntario, en lenguaje humano. */
export function errorText(error: unknown): { text: string; offline: boolean } {
  const { code, status } = readApiError(error);
  if (code === 'FIREFIGHTER_NOT_LINKED')
    return {
      text: 'Tu cuenta no está ligada a un voluntario. Pídeselo a tu cuerpo desde «Voluntarios».',
      offline: false,
    };
  if (code === 'DATE_RANGE_TOO_LONG') return { text: 'Elige un período de hasta un año.', offline: false };
  if (status === 404) return { text: 'Esta emergencia no es de tu compañía ni la respondiste.', offline: false };
  if (status === 0) return { text: 'No hay conexión. Se actualiza al recuperarla.', offline: true };
  return { text: 'No se pudo cargar. Vuelve a intentarlo en un momento.', offline: false };
}
