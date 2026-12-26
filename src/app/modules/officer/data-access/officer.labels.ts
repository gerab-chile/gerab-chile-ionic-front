import { CloseBlocker, CloseBlockerCode, CommandEventRejection, CommandEventWarningCode, IncidentMilestoneType } from './officer.models';

/** Grilla de hitos «un toque», en el orden del mockup (`*-06-panel-oficial`). La falsa alarma va aparte, en «Otras claves». */
export const MILESTONE_TILES: readonly Readonly<{ type: IncidentMilestoneType; label: string; icon: string }>[] = [
  { type: 'CONTROLLED', label: 'Controlado', icon: 'shield-check' },
  { type: 'PERSON_RESCUED', label: 'Persona rescatada', icon: 'heart' },
  { type: 'SUPPORT_REQUESTED', label: 'Solicitar apoyo', icon: 'megaphone' },
  { type: 'INJURED', label: 'Lesionado', icon: 'square-plus' },
  { type: 'EXTINGUISHED', label: 'Extinguido', icon: 'droplet' },
  { type: 'WITHDRAWAL', label: 'Retiro de carros', icon: 'undo-2' },
];

export const MILESTONE_LABELS: Record<IncidentMilestoneType, string> = {
  CONTROLLED: 'Controlado · 6-7',
  PERSON_RESCUED: 'Persona rescatada',
  SUPPORT_REQUESTED: 'Solicitar apoyo',
  INJURED: 'Lesionado',
  EXTINGUISHED: 'Extinguido',
  WITHDRAWAL: 'Retiro de carros',
  FALSE_ALARM: 'Falsa alarma · 6-16',
};

/** Estos tres cambian el estado de la emergencia (lo ve la central). */
export const STATUS_MILESTONES: readonly IncidentMilestoneType[] = ['CONTROLLED', 'WITHDRAWAL', 'FALSE_ALARM'];

export const COMMAND_WARNING_LABELS: Record<CommandEventWarningCode, string> = {
  NOT_IN_INCIDENT: 'Tomaste el mando sin haber respondido «voy» ni ir en un carro. Quedó registrado igual.',
  OUT_OF_ORDER: 'Llegó después de otro cambio de estado: quedó en la bitácora, pero el estado de la emergencia no retrocede.',
  SAME_COMMANDER: 'Ya estabas a cargo.',
  SAME_STATUS: 'La emergencia ya estaba en ese estado. El hito quedó en la bitácora.',
  SKIPPED_STATUS: 'La emergencia saltó un estado intermedio.',
  STATUS_NOT_REVERTED: 'El hito quedó anulado, pero el estado de la emergencia no vuelve atrás: pídeselo a la central.',
  ALREADY_VOIDED: 'Ese hito ya estaba anulado.',
  COMMANDER_WITHOUT_PERMISSION: 'Tomaste el mando de una búsqueda sin el permiso para dirigir búsquedas. Quedó registrado para que la comandancia lo revise.',
  SAME_TASK: 'El carro ya tenía esa tarea.',
  BRIEFING_INCOMPLETE: 'El mando se transfirió con el traspaso incompleto. Quedó así en la bitácora.',
  LOW_ENTRY_PRESSURE: 'Entró con menos del 90 % de la presión del cilindro.',
  READING_ABOVE_LAST: 'La lectura es mayor que la anterior: revisa que se haya oído bien por radio.',
  RATE_RECALCULATED: 'El sistema recalculó el consumo con entradas que el celular no tenía. La autonomía ya usa el nuevo.',
  LATE_CONFIRMATION: 'Confirmó después de cerrado el control. Quedó en la bitácora.',
  PERSON_NOT_IN_CHECK: 'Alguien de los marcados llegó después de iniciado el control: entra en el siguiente.',
  ALREADY_IN_MAYDAY: 'Esa persona ya estaba en un MAYDAY activo: lo marcado se sumó a ese.',
};

export const COMMAND_REJECTION_LABELS: Record<CommandEventRejection | 'INVALID_EVENT' | `SECTOR_AREA_INVALID.${'KIND' | 'GEOMETRY' | 'NOT_FOUND' | 'IN_USE'}`, string> = {
  INCIDENT_CLOSED: 'La emergencia ya está cerrada.',
  MILESTONE_NOT_FOUND: 'El hito que querías anular ya no está.',
  FIREFIGHTER_NOT_LINKED: 'Tu cuenta no está ligada a un voluntario. Pide a tu cuerpo que te invite desde «Voluntarios».',
  INVALID_OCCURRED_AT: 'La hora del celular no calza. Revisa la fecha y hora del equipo.',
  ID_CONFLICT: 'Se repitió un identificador. Vuelve a marcarlo.',
  INVALID_EVENT: 'El dato no es válido.',
  // Contrato 70: la rehabilitación (el front la manda por su propia cola; esto cubre el lote del oficial).
  REHAB_DISABLED: 'La rehabilitación no está activa en esta emergencia.',
  REHAB_LEAD_DISABLED: 'El cuerpo no usa encargado de rehabilitación.',
  REHAB_ALREADY_OPEN: 'Esa persona ya estaba en rehabilitación.',
  REHAB_NOT_FOUND: 'Esa rehabilitación no existe.',
  REHAB_CLOSED: 'Esa persona ya había salido de rehabilitación.',
  REHAB_MARK_INVALID: 'El lugar de rehabilitación ya no está en el mapa.',
  RETURN_RULE_NOT_MET: 'No cumple la regla del cuerpo para volver a la línea.',
  OVERRIDE_NOTE_REQUIRED: 'Para forzar el regreso hace falta una nota.',
  INVALID_VITALS: 'Un signo está fuera de rango.',
  INVALID_REHAB_FIELDS: 'Faltaban datos de la rehabilitación.',
  NOT_REHAB_LEAD: 'No eras el encargado de rehabilitación a esa hora.',
  NOT_COMMANDER: 'No estabas a cargo a esa hora: solo quien está a cargo cambia el tablero.',
  COMMAND_SESSION_ENDED: 'Se marcó después de que se cerró la sesión de ese oficial en la tablet de mando.',
  DISPATCH_NOT_IN_INCIDENT: 'Ese carro no es de esta emergencia.',
  PERSON_NOT_IN_INCIDENT: 'Esa persona no está en la emergencia: no va en un carro ni tiene asistencia.',
  GROUP_NOT_FOUND: 'Ese grupo ya no existe.',
  INVALID_BOARD_FIELDS: 'Faltaban datos o un texto era muy largo.',
  ENTRY_ALREADY_OPEN: 'Esa persona ya tenía una entrada con ERA abierta.',
  ENTRY_NOT_FOUND: 'Esa entrada con ERA no existe.',
  ENTRY_CLOSED: 'Esa entrada con ERA ya estaba cerrada o anulada.',
  CYLINDER_NOT_FOUND: 'Ese cilindro no está en la configuración de esta emergencia.',
  PRESSURE_OUT_OF_RANGE: 'La presión está fuera de rango para ese cilindro.',
  CHECK_NOT_FOUND: 'Ese control de personal no existe.',
  PERSON_NOT_IN_CHECK: 'Nadie de los marcados estaba en ese control.',
  INVALID_PERSONNEL_FIELDS: 'Faltaban datos o un texto era muy largo.',
  MAYDAY_NOT_FOUND: 'Ese MAYDAY no existe.',
  MAYDAY_CLOSED: 'Ese MAYDAY ya terminó.',
  INVALID_MAYDAY_FIELDS: 'Faltaban datos del MAYDAY o un texto era muy largo.',
  // Contrato 53: fuerza de tarea.
  SECTOR_NOT_FOUND: 'Ese sector ya no existe.',
  SECTOR_CLOSED: 'El sector está cerrado.',
  SECTOR_NOT_EMPTY: 'El sector todavía tiene unidades: muévelas antes de cerrarlo.',
  UNIT_NOT_IN_INCIDENT: 'Esa unidad ya no está en la emergencia.',
  EXTERNAL_UNIT_NOT_FOUND: 'Esa unidad externa ya no existe.',
  EXTERNAL_UNIT_RELEASED: 'La unidad ya se retiró.',
  RELIEF_NOT_FOUND: 'Ese descanso ya terminó.',
  NOT_SECTOR_LEADER: 'Solo el jefe de ese sector o quien está a cargo puede cambiarlo.',
  INVALID_TASK_FORCE_FIELDS: 'Faltaban datos o un texto era muy largo.',
  SECTOR_AREA_INVALID: 'Esa zona del mapa no sirve como área del sector.',
  'SECTOR_AREA_INVALID.KIND': 'Esa zona no sirve para este tipo de sector: usa una zona de trabajo (o la zona de espera o la zona segura que le corresponda).',
  'SECTOR_AREA_INVALID.GEOMETRY': 'El área del sector tiene que ser una zona dibujada, no un punto ni una línea.',
  'SECTOR_AREA_INVALID.NOT_FOUND': 'Esa zona ya no está en el mapa táctico.',
  'SECTOR_AREA_INVALID.IN_USE': 'Esa zona ya es el área de otro sector.',
};

const BLOCKER_LABELS: Record<CloseBlockerCode, string> = {
  NOT_OPERATIONALLY_CLOSED: 'Falta el cierre operativo de la central.',
  TYPE_NOT_CONFIRMED: 'Falta confirmar la clave.',
  FIELD_REPORT_INCOMPLETE: 'Faltan datos obligatorios en la toma de datos.',
  VEHICLE_LOGS_PENDING: 'Faltan bitácoras por validar.',
  PEOPLE_IN_FIELD: 'Quedan personas en terreno en la búsqueda: el puesto debe marcar su salida.',
  FINDING_NOT_CONFIRMED: 'Falta que el puesto confirme el hallazgo.',
  MAYDAY_ACTIVE: 'Hay un MAYDAY activo: el mando debe cerrarlo antes.',
};

/** «Faltan bitácoras por validar: B-2, R-1.» */
export function blockerText(blocker: CloseBlocker): string {
  const vehicles = blocker.details?.['vehicles'];
  if (blocker.code === 'VEHICLE_LOGS_PENDING' && Array.isArray(vehicles) && vehicles.length) {
    const codes = vehicles.map((vehicle: unknown) => (typeof vehicle === 'string' ? vehicle : ((vehicle as { vehicleCode?: string; code?: string }).vehicleCode ?? (vehicle as { code?: string }).code ?? ''))).filter(Boolean);
    if (codes.length) return `Faltan bitácoras por validar: ${codes.join(', ')}.`;
  }
  const missing = blocker.details?.['missing'];
  if (blocker.code === 'FIELD_REPORT_INCOMPLETE' && Array.isArray(missing)) {
    return `Faltan ${missing.length} ${missing.length === 1 ? 'dato obligatorio' : 'datos obligatorios'} en la toma de datos.`;
  }
  return BLOCKER_LABELS[blocker.code] ?? blocker.code;
}

/** «Tte.» para «Teniente», como en la radio; el resto del cargo va completo. */
export function rankPrefix(roleName: string | null): string {
  if (!roleName) return '';
  const short: Record<string, string> = { teniente: 'Tte.', capitán: 'Cap.', capitan: 'Cap.', comandante: 'Cmdte.', director: 'Dir.' };
  return short[roleName.split(' ')[0]!.toLowerCase()] ?? roleName;
}

/** «00:19:02» desde la alarma. */
export function stopwatch(seconds: number): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${pad(Math.floor(seconds / 3600))}:${pad(Math.floor((seconds % 3600) / 60))}:${pad(seconds % 60)}`;
}

/** «14:38», en la hora del equipo. */
export function clockTime(iso: string): string {
  return new Date(iso).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', hour12: false });
}
