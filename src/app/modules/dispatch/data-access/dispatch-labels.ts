import { CallOutcome, DispatchWarningCode, IncidentFact, VehicleType } from './new-call.models';

export { PRIORITY_LABELS, VEHICLE_TYPE_LABELS, companyLabel } from 'src/app/modules/tenant-setup/data-access/operations-labels';

export const FACT_LABELS: Record<IncidentFact, string> = {
  SMOKE_VISIBLE: 'Humo visible',
  FLAMES_VISIBLE: 'Llamas visibles',
  PEOPLE_TRAPPED: 'Personas atrapadas (posible)',
  DWELLING: 'Vivienda',
  COMMERCIAL_OR_INDUSTRIAL: 'Comercio o industria',
  VEHICLES_INVOLVED: 'Vehículos involucrados',
  GAS_OR_CHEMICALS: 'Gas o químicos',
  INJURED: 'Lesionados',
  GAS_SMELL: 'Olor a gas',
  VEGETATION: 'Pastizal o vegetación',
  ELECTRICAL_HAZARD: 'Cables o electricidad',
};

/** «Por: humo visible + vivienda + personas atrapadas». */
export const FACT_REASON_LABELS: Record<IncidentFact, string> = {
  SMOKE_VISIBLE: 'humo visible',
  FLAMES_VISIBLE: 'llamas visibles',
  PEOPLE_TRAPPED: 'personas atrapadas',
  DWELLING: 'vivienda',
  COMMERCIAL_OR_INDUSTRIAL: 'comercio o industria',
  VEHICLES_INVOLVED: 'vehículos involucrados',
  GAS_OR_CHEMICALS: 'gas o químicos',
  INJURED: 'lesionados',
  GAS_SMELL: 'olor a gas',
  VEGETATION: 'vegetación',
  ELECTRICAL_HAZARD: 'cables o electricidad',
};

/** Resultados de «Llamado sin emergencia» (LINKED sale de «Unir a la emergencia N»; NEW_INCIDENT, de dar la alarma). */
export const CALL_OUTCOME_LABELS: Record<Exclude<CallOutcome, 'LINKED' | 'NEW_INCIDENT'>, string> = {
  INFORMATIVE: 'Informativo',
  FALSE_ALARM: 'Falsa alarma',
  REFERRED: 'Derivado a otra institución',
};

export const DISPATCH_WARNING_LABELS: Record<DispatchWarningCode, string> = {
  VEHICLE_OUT_OF_SERVICE: 'está fuera de servicio',
  VEHICLE_ALREADY_DISPATCHED: 'ya estaba en otra emergencia',
  NO_QUALIFIED_DRIVER: 'no tiene maquinista habilitado',
};

/** «1 portaescala», «2 bombas» (material que no alcanzó a cubrirse). */
const VEHICLE_TYPE_COUNT: Record<VehicleType, [string, string]> = {
  PUMP: ['bomba', 'bombas'],
  LADDER: ['portaescala', 'portaescalas'],
  RESCUE: ['carro de rescate', 'carros de rescate'],
  TANKER: ['cisterna', 'cisternas'],
  COMMAND: ['carro de jefatura', 'carros de jefatura'],
  SPECIALTY: ['carro de especialidad', 'carros de especialidad'],
};

export function vehicleCountLabel(type: VehicleType, count: number): string {
  return `${count} ${VEHICLE_TYPE_COUNT[type][count === 1 ? 0 : 1]}`;
}

/** «80 m» · «1,9 km». */
export function distanceLabel(meters: number): string {
  return meters < 1000 ? `${Math.round(meters)} m` : `${(meters / 1000).toLocaleString('es-CL', { maximumFractionDigits: 1 })} km`;
}
