import { BOARD_REJECTION_LABELS, TASK_LABELS } from 'src/app/shared/command-board/command-board';
import { MAYDAY_REJECTION_LABELS, OUTCOME_LABELS } from 'src/app/shared/mayday/mayday';
import { PERSONNEL_REJECTION_LABELS } from 'src/app/shared/personnel/personnel';
import { LOGISTICS_REJECTION_LABELS, REQUEST_KIND_LABELS, STEP_LABELS } from 'src/app/shared/logistics/logistics';
import { TASK_FORCE_REJECTION_LABELS } from 'src/app/shared/task-force/task-force';
import { markLabel, TACTICAL_REJECTION_LABELS, windText } from 'src/app/shared/tactical-map/tactical-map';
import { AED_STATUS_LABELS } from 'src/app/shared/aeds';
import { HYDRANT_STATUS_LABELS } from 'src/app/shared/hydrants';
import { CannotDepartReason, DeviceCheckKey, EquipmentUnavailableReason, FuelLevel, PresenceState, VehicleLogWarningCode, VehicleTabletEvent } from './vehicle-tablet.models';
export { FACT_LABELS, DISPATCH_STATUS_LABELS, DISPATCH_STATUS_TONE, VEHICLE_TYPE_LABELS, clockTime, distanceLabel, duration } from 'src/app/modules/dispatch/data-access/dispatch-labels';

/** Hechos que la alarma resalta como críticos (contrato 10, punto 11). */
export const CRITICAL_FACTS: readonly string[] = ['PEOPLE_TRAPPED', 'INJURED', 'GAS_OR_CHEMICALS'];

export const CANNOT_DEPART_LABELS: Record<CannotDepartReason, string> = {
  NO_DRIVER: 'Sin maquinista',
  NO_CREW: 'Sin dotación',
  BREAKDOWN: 'En panne (6-11)',
  OTHER: 'Otro motivo',
};

export const FUEL_LABELS: Record<FuelLevel, string> = {
  RESERVE: 'Reserva',
  QUARTER: '1/4',
  HALF: '1/2',
  THREE_QUARTERS: '3/4',
  FULL: 'Lleno',
};
export const FUEL_LEVELS: readonly FuelLevel[] = ['RESERVE', 'QUARTER', 'HALF', 'THREE_QUARTERS', 'FULL'];

/** Por qué queda material no disponible (cierre y «Material del carro»). */
export const UNAVAILABLE_REASON_LABELS: Record<EquipmentUnavailableReason, string> = {
  RECHARGE: 'Por recargar',
  REFUEL: 'Por cargar combustible',
  CLEANING: 'A lavado',
  REPAIR: 'En reparación',
  LOST: 'Perdido',
  OTHER: 'Otro motivo',
};
/** Tras una cantidad: «3 por recargar», «2 perdidos». */
export const UNAVAILABLE_REASON_COUNT: Record<EquipmentUnavailableReason, string> = {
  RECHARGE: 'por recargar',
  REFUEL: 'sin combustible',
  CLEANING: 'a lavado',
  REPAIR: 'en reparación',
  LOST: 'perdidos',
  OTHER: 'no disponibles por otro motivo',
};
export const UNAVAILABLE_REASONS = Object.keys(UNAVAILABLE_REASON_LABELS) as EquipmentUnavailableReason[];

export const CLOSE_WARNING_LABELS: Record<VehicleLogWarningCode, string> = {
  ODOMETER_BACKWARDS: 'El kilometraje de llegada es menor que el de salida.',
  ODOMETER_JUMP: 'El recorrido es mucho más largo que la distancia a la emergencia.',
  PUMP_HOURS_BACKWARDS: 'El horómetro quedó menor que al salir.',
  PUMP_HOURS_JUMP: 'El horómetro subió más que el tiempo de la salida.',
  WATER_OVER_CAPACITY: 'El agua usada supera el estanque, sin grifo ni abastecimiento.',
  LOW_FUEL: 'Combustible bajo: se avisará a material mayor.',
};

/** Rechazos de un evento del lote, en palabras para la tripulación. */
export const EVENT_REJECTION_LABELS: Record<string, string> = {
  VEHICLE_NOT_DISPATCHED: 'la central no tiene despachado este carro a esa emergencia',
  SELF_DISPATCH_NOT_ALLOWED: 'el cuerpo no usa salida libre',
  INCIDENT_NOT_FOUND: 'la emergencia no existe',
  INCIDENT_CLOSED: 'la emergencia ya está cerrada',
  INVALID_OCCURRED_AT: 'la hora de la tablet está adelantada',
  INVALID_EVENT: 'venía con datos que el sistema no reconoce',
  ID_CONFLICT: 'el evento chocó con otro',
  RADIO_CODE_MISMATCH: 'la clave no corresponde',
  HYDRANT_NOT_FOUND: 'el grifo ya no está en el catastro',
  AED_NOT_FOUND: 'el desfibrilador ya no está en el catastro',
  ...TACTICAL_REJECTION_LABELS,
  NOT_IN_CREW: 'esa persona no va a bordo de este carro',
  ...BOARD_REJECTION_LABELS,
  ...PERSONNEL_REJECTION_LABELS,
  ...MAYDAY_REJECTION_LABELS,
  ...TASK_FORCE_REJECTION_LABELS,
  ...LOGISTICS_REJECTION_LABELS,
};

/** Revisión del equipo (`ingreso/tablet-02`): título e ícono de cada comprobación. */
export const DEVICE_CHECKS: readonly Readonly<{ key: DeviceCheckKey; title: string; icon: string }>[] = [
  { key: 'GPS', title: 'GPS', icon: 'map-pin' },
  { key: 'INTERNET', title: 'Internet', icon: 'wifi' },
  { key: 'OFFLINE', title: 'Funciona sin conexión', icon: 'save' },
  { key: 'SOUND', title: 'Sonido de alarma', icon: 'volume-2' },
  { key: 'SCREEN', title: 'Pantalla siempre encendida', icon: 'sun' },
  { key: 'KIOSK_MODE', title: 'Modo kiosko', icon: 'lock' },
  { key: 'CHARGER', title: 'Cargador del carro', icon: 'plug' },
];

/** «En el cuartel desde 21:40», «0-9 fuera», «Sin reporte». */
export function presenceLabel(state: PresenceState, sinceClock: string | null): string {
  switch (state) {
    case 'AT_STATION':
      return sinceClock ? `En el cuartel desde ${sinceClock}` : 'En el cuartel';
    case 'ON_DUTY_AWAY':
      return '0-9 fuera del cuartel';
    case 'OFF_DUTY':
      return '0-8 no disponible';
    default:
      return 'Sin reporte';
  }
}

/** «48.212» (miles con punto). */
export function thousands(value: number, decimals = 0): string {
  return value.toLocaleString('es-CL', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
}

const RADIO_TEXT: Record<string, string> = {
  MARK_ON_SCENE: 'Llegada al lugar (6-3)',
  MARK_LEAVING_SCENE: 'Retiro del lugar (6-9)',
  MARK_IN_STATION: 'En el cuartel (6-10)',
  MARK_BREAKDOWN: 'En panne (6-11)',
  MARK_COLLISION: 'Colisión (6-12)',
};

/** Texto de un evento que sigue en la tablet (el backend arma el suyo al recibirlo). */
export function localEventText(event: VehicleTabletEvent): string {
  switch (event.type) {
    case 'DEPART':
    case 'SELF_DEPART':
      return `Salida desde el cuartel · ${event.crew.length} a bordo`;
    case 'CANNOT_DEPART':
      return `No puede salir · ${CANNOT_DEPART_LABELS[event.reason].toLowerCase()}`;
    case 'RADIO_CODE':
      return RADIO_TEXT[event.action] ?? event.action;
    case 'PUMP_STARTED':
      return 'Bomba en uso';
    case 'PUMP_STOPPED':
      return 'Bomba detenida';
    case 'HYDRANT_CONNECTED':
      return `Conectado a grifo ${event.hydrant}`;
    case 'HYDRANT_DISCONNECTED':
      return 'Desconectado del grifo';
    case 'WATER_LEVEL':
      return `Agua del estanque al ${event.percent} %`;
    case 'SUPPLY_REQUESTED':
      return 'Pide abastecimiento de agua';
    case 'SUPPORT_REQUESTED':
      return 'Pide apoyo';
    case 'CREW_TO_ZONE':
      return `Personal a la zona · ${event.count} ingresaron`;
    case 'NOTE':
      return event.text;
    case 'CREW_CONFIRMED':
      return 'Se suma a la tripulación';
    case 'HYDRANT_STATUS_REPORTED':
      return `Grifo: ${HYDRANT_STATUS_LABELS[event.hydrantStatus]}${event.note ? ` (${event.note})` : ''}`;
    case 'AED_STATUS_REPORTED':
      return `DEA: ${AED_STATUS_LABELS[event.aedStatus]}${event.note ? ` (${event.note})` : ''}`;
    case 'FIELD_NOTE':
      return `Nota del lugar: ${event.fieldNote.title}`;
    case 'TACTICAL_MARK_SAVED':
      return `Mapa: ${markLabel({ kind: event.mark.kind, victimStatus: event.mark.victimStatus ?? null, label: event.mark.label ?? null, floor: event.mark.floor ?? null })}`;
    case 'TACTICAL_MARK_REMOVED':
      return 'Mapa: quitar una marca';
    case 'WIND_REPORTED':
      return windText(event);
    case 'WILDFIRE_ALERT_ACKNOWLEDGED':
      return 'Alerta forestal: visto';
    case 'WILDFIRE_ALERT_RAISED':
      return `Alerta forestal: zona en riesgo a ${Math.round(event.alert.distanceM)} m`;
    case 'TAKE_COMMAND':
      return 'Toma el mando (7-0)';
    case 'DAMAGE_RECORDED':
      return 'Daño registrado para el catastro';
    case 'DAMAGE_VOIDED':
      return 'Daño anulado';
    case 'TASK_ASSIGNED':
      return `Tarea: ${event.task.label || TASK_LABELS[event.task.kind]}`;
    case 'TASK_CLEARED':
      return 'Tarea: sin tarea';
    case 'REASSESSED':
      return 'Reevaluación';
    case 'COMMAND_TRANSFERRED':
      return 'Transferir el mando';
    case 'COMMAND_REQUESTED':
      return 'Pedido a la central';
    case 'ORG_POSITION_SET':
    case 'ORG_GROUP_SAVED':
    case 'ORG_GROUP_REMOVED':
      return 'Organigrama';
    case 'INITIAL_REPORT_SAVED':
      return 'Reporte inicial';
    case 'MILESTONE':
      return 'Hito';
    case 'VOID_MILESTONE':
      return 'Anular un hito';
    case 'ERA_ENTERED':
      return `ERA · entrada con ${event.entry.pressureBar} bar`;
    case 'ERA_READING':
      return `ERA · ${event.pressureBar} bar por radio`;
    case 'ERA_EXITED':
      return 'ERA · salida';
    case 'ERA_VOIDED':
      return 'ERA · anular una entrada';
    case 'ACCOUNTABILITY_STARTED':
      return 'Nuevo control de personal';
    case 'ACCOUNTABILITY_CONFIRMED':
      return 'Control de personal · confirmar';
    case 'ACCOUNTABILITY_CLOSED':
      return 'Cerrar el control de personal';
    case 'MAYDAY_DECLARED':
      return 'MAYDAY · bombero en peligro';
    case 'MAYDAY_UPDATED':
      return 'MAYDAY · actualizar';
    case 'MAYDAY_LOCATED':
      return 'MAYDAY · ubicado';
    case 'MAYDAY_RESCUE_SENT':
      return 'MAYDAY · enviar equipo de rescate';
    case 'MAYDAY_RESOLVED':
      return `MAYDAY terminado · ${OUTCOME_LABELS[event.outcome].toLowerCase()}`;
    // Contrato 53: la fuerza de tarea desde la tablet puesto de mando.
    case 'SECTOR_SAVED':
      return `Sector · ${event.taskForce.sector?.name ?? 'guardar'}`;
    case 'SECTOR_STATUS_SET':
      return 'Sector · estado y objetivo';
    case 'SECTOR_MEMBER_SET':
      return 'Fuerza de tarea · mover una unidad';
    case 'RELIEF_STARTED':
      return 'Fuerza de tarea · descanso';
    case 'RELIEF_ENDED':
      return 'Fuerza de tarea · volvió a trabajar';
    case 'UNIT_RELIEVED':
      return 'Fuerza de tarea · relevo';
    case 'EXTERNAL_UNIT_SAVED':
      return `Unidad externa · ${event.taskForce.unit?.callSign ?? 'guardar'}`;
    case 'EXTERNAL_UNIT_STATUS_SET':
      return 'Unidad externa · llegada o retiro';
    case 'EXTERNAL_UNIT_CONFIRMED':
      return 'Unidad externa · confirmar';
    case 'EXTERNAL_UNIT_DECLINED':
      return 'Unidad externa · descartar';
    case 'OPERATIONAL_PERIOD_SET':
      return 'Cambio de turno';
    case 'TANKER_CYCLE_MARKED':
      return `Cisterna · ${event.logistics.step ? STEP_LABELS[event.logistics.step].toLowerCase() : 'vuelta'}`;
    case 'LOGISTICS_REQUESTED':
      return `Pedido a logística · ${REQUEST_KIND_LABELS[(event.logistics.kind ?? 'OTHER') as keyof typeof REQUEST_KIND_LABELS]?.toLowerCase() ?? 'apoyo'}`;
    case 'FUEL_LOADED':
      return `Combustible · ${event.logistics.liters ?? 0} L`;
    case 'MATERIAL_REPORTED':
      return 'Material perdido o dañado';
    case 'LOGISTICS_CHIEF_SET':
    case 'WATER_POINT_SET':
    case 'WATER_POINT_CLOSED':
    case 'TANKER_SET':
    case 'WATER_NEED_SET':
    case 'SUPPLY_DELIVERED':
    case 'SUPPLY_RECEIVED':
    case 'STOCK_THRESHOLD_SET':
    case 'LOGISTICS_REQUEST_STATUS_SET':
    case 'DONATION_CENTER_ACTIVATED':
    case 'DONATION_RECEIVED':
    case 'DONATION_DELIVERED':
    case 'DONATION_REMAINDER':
    case 'LOGISTICS_TASK_SAVED':
    case 'LOGISTICS_TASK_CLOSED':
    case 'LOGISTICS_TASK_MEMBER_SET':
      return 'Logística';
  }
}
