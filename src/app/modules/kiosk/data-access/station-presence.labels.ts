import { CompanySummary, PersonTag, PresenceSource, PresenceState, StationPerson, VehicleCapacity } from './station-presence.models';

export const PERSON_TAG_LABELS: Record<PersonTag, string> = { OFFICER: 'Oficial', DRIVER: 'Maquinista', RESCUE: 'Rescate' };
/** Etiqueta corta de la pantalla de disponibilidad. */
export const PERSON_TAG_SHORT: Record<PersonTag, string> = { OFFICER: 'Of', DRIVER: 'Maq', RESCUE: 'Resc' };

export const PRESENCE_SOURCE_LABELS: Record<PresenceSource, string> = {
  KIOSK: 'marcador',
  APP: 'app',
  RADIO: 'radio',
  PHONE: 'teléfono',
  WHATSAPP: 'WhatsApp',
};

export const PRESENCE_STATE_LABELS: Record<PresenceState, string> = {
  AT_STATION: 'En el cuartel · 0-9',
  ON_DUTY_AWAY: '0-9 fuera',
  OFF_DUTY: '0-8',
  NO_REPORT: 'Sin reporte',
};

/** Tono de cada estado: el estado siempre va además en texto. */
export type PresenceTone = 'success' | 'info' | 'warning' | 'inactive';
export const PRESENCE_TONE: Record<PresenceState, PresenceTone> = {
  AT_STATION: 'success',
  ON_DUTY_AWAY: 'info',
  OFF_DUTY: 'warning',
  NO_REPORT: 'inactive',
};

export function clock(iso: string | null): string {
  return iso ? new Date(iso).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', hour12: false }) : '';
}

/** «En el cuartel desde 21:10», «0-9 desde 20:12 · WhatsApp», «0-8 desde 19:00», «Sin reporte». */
export function presenceLine(person: StationPerson): string {
  const source = person.source && person.source !== 'KIOSK' ? ` · ${PRESENCE_SOURCE_LABELS[person.source]}` : '';
  switch (person.state) {
    case 'AT_STATION':
      return `En el cuartel desde ${clock(person.since)}`;
    case 'ON_DUTY_AWAY':
      return `0-9 desde ${clock(person.since)}${source}`;
    case 'OFF_DUTY':
      return `0-8 desde ${clock(person.since)}${source}`;
    default:
      return guardPending(person) ? (person.guardStatus === 'ABSENT' ? 'No llegó · de guardia' : 'Sin reporte · de guardia') : 'Sin reporte';
  }
}

/** Inscrito en la guardia de esta noche y todavía sin llegar (contrato 42): el texto va en tono de advertencia. */
export function guardPending(person: StationPerson): boolean {
  return !!person.onGuardTonight && person.state === 'NO_REPORT' && person.guardStatus !== 'PRESENT';
}

/** «Vol. Pérez», «Vol. Pérez · apoyo 2ª», «Maquinista 0-9 fuera, con demora», «Sin maquinista». */
export function capacityLine(vehicle: VehicleCapacity): string {
  switch (vehicle.status) {
    case 'READY':
      return vehicle.driver ? `${vehicle.driver.name}${vehicle.driver.support ? ` · apoyo ${vehicle.driver.companyNumber}ª` : ''}` : 'Sale de inmediato';
    case 'DELAYED':
      return 'Maquinista 0-9 fuera, con demora';
    case 'NO_DRIVER':
      return 'Sin maquinista';
    case 'OUT_OF_SERVICE':
      return 'Fuera de servicio';
    default:
      return 'En una emergencia';
  }
}

export const CAPACITY_TONE: Record<VehicleCapacity['status'], PresenceTone> = {
  READY: 'success',
  DELAYED: 'warning',
  NO_DRIVER: 'warning',
  OUT_OF_SERVICE: 'inactive',
  DISPATCHED: 'info',
};

export function companySummaryLine(summary: CompanySummary, ready: number, total: number): string {
  switch (summary) {
    case 'READY_NOW':
      return `Sale de inmediato · ${ready} de ${total} ${total === 1 ? 'carro' : 'carros'}`;
    case 'DELAYED':
      return 'Sale con demora · maquinista fuera';
    case 'NO_DRIVER':
      return 'Sin maquinista disponible';
    default:
      return 'Sin carros disponibles en el cuartel';
  }
}

/** Marcar desde el celular (código o QR): el error en lenguaje humano. */
export function checkInErrorText(code: string | null | undefined, status: number): string {
  switch (code) {
    case 'KIOSK_CODE_EXPIRED':
      return 'El código cambió o no es de este cuartel. Vuelve a mirarlo en el marcador.';
    case 'TOO_MANY_ATTEMPTS':
      return 'Demasiados códigos incorrectos. Espera unos minutos o marca con tu PIN en el marcador.';
    case 'FIREFIGHTER_NOT_LINKED':
      return 'Tu cuenta no está ligada a un voluntario. Avisa a tu oficial.';
    case 'ATTENDANCE_NOT_FOUND':
      return 'No estás marcado en el cuartel: no hay salida que marcar.';
  }
  return status > 0 && status < 500 ? 'No se pudo marcar. Vuelve a intentarlo.' : 'No hay conexión. Vuelve a intentarlo.';
}

/** «Entrada 21:10. Quedas 0-9 en el cuartel.» o «Salida 23:40. Sigues 0-9, fuera del cuartel.» */
export function checkInMessage(result: Readonly<{ direction: string; at: string; alreadyIn?: boolean }>): string {
  if (result.alreadyIn) return `Ya estabas en el cuartel desde las ${clock(result.at)}.`;
  return result.direction === 'IN' ? `Entrada ${clock(result.at)}. Quedas 0-9 en el cuartel.` : `Salida ${clock(result.at)}. Sigues 0-9, fuera del cuartel.`;
}
