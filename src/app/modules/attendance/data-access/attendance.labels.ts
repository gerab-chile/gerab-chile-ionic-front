import { CrewRole, CrewSource } from 'src/app/core/api/operations/models';
import { Boarding } from './attendance.api';

export const CREW_ROLE_LABELS: Record<CrewRole, string> = { DRIVER: 'Maquinista', OFFICER: 'Oficial', CREW: 'Dotación' };
export const CREW_ROLES: readonly CrewRole[] = ['CREW', 'DRIVER', 'OFFICER'];

/** Cómo entró a la asistencia. */
export const CREW_SOURCE_LABELS: Record<CrewSource, string> = {
  DEPART: 'tablet al salir',
  CONFIRMED: 'confirmado en la tablet',
  QR: 'QR del carro',
  DISPATCH_CENTER: 'central',
  OFFICER: 'oficial',
  SEARCH: 'entró a la búsqueda',
};

/** «Vas en el B-1 · Emergencia N° 45», «Quedaste en la asistencia de la N° 45 (B-1)» o «Ya estabas…». */
export function boardingMessage(boarding: Boarding): string {
  const number = `N° ${boarding.incident.number}`;
  if (!boarding.created) return `Ya estabas en la asistencia de la ${number} (${boarding.vehicle.code}).`;
  return boarding.stage === 'BEFORE_DEPARTURE'
    ? `Vas en el ${boarding.vehicle.code} · Emergencia ${number}.`
    : `Quedaste en la asistencia de la ${number} (${boarding.vehicle.code}).`;
}

/** Error al escanear el QR del carro, en lenguaje humano. */
export function boardingErrorText(code: string | null | undefined, status: number, details: Record<string, unknown>): string {
  switch (code) {
    case 'VEHICLE_QR_INVALID':
      return 'Ese QR del carro ya no sirve. Pide a tu oficial el impreso nuevo.';
    case 'VEHICLE_NOT_DISPATCHED':
      return `El ${typeof details['vehicleCode'] === 'string' ? details['vehicleCode'] : 'carro'} no está en una emergencia.`;
    case 'TOO_FAR':
      return `Estás a ${typeof details['distanceM'] === 'number' ? Math.round(details['distanceM']) + ' m' : 'más de 200 m'} del carro o de la emergencia. Acércate (máximo ${details['maxM'] ?? 200} m).`;
    case 'LOCATION_REQUIRED':
      return 'Activa la ubicación del teléfono para marcar que vas en el carro.';
    case 'INCIDENT_CLOSED':
      return 'Esa emergencia ya está cerrada.';
    case 'FIREFIGHTER_NOT_LINKED':
      return 'Tu cuenta no está ligada a un voluntario. Avisa a tu oficial.';
  }
  return status > 0 && status < 500 ? 'No se pudo marcar. Vuelve a intentarlo.' : 'No hay conexión. Vuelve a intentarlo.';
}
