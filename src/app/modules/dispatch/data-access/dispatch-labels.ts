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

// ---------- Dashboard de la central (contrato 07) ----------

export const DISPATCH_STATUS_LABELS: Record<string, string> = {
  ALERTED: 'Alarma',
  EN_ROUTE: 'En ruta',
  ON_SCENE: 'En el lugar',
  LEAVING_SCENE: 'Retirándose',
  IN_STATION: 'En el cuartel',
  OUT_OF_SERVICE: 'Fuera de servicio',
};

/** Color del punto de estado (siempre junto al texto: el estado nunca va solo por color). */
export const DISPATCH_STATUS_TONE: Record<string, 'alarm' | 'warning' | 'info' | 'success' | 'inactive'> = {
  ALERTED: 'warning',
  EN_ROUTE: 'warning',
  ON_SCENE: 'alarm',
  LEAVING_SCENE: 'info',
  IN_STATION: 'success',
  OUT_OF_SERVICE: 'inactive',
};

/** Estados que la central marca por radio, con la clave operativa habitual. */
export const DISPATCH_STATUS_OPTIONS: readonly { status: 'EN_ROUTE' | 'ON_SCENE' | 'LEAVING_SCENE' | 'IN_STATION' | 'OUT_OF_SERVICE'; label: string; code: string | null }[] = [
  { status: 'EN_ROUTE', label: 'En ruta', code: '6-0' },
  { status: 'ON_SCENE', label: 'En el lugar', code: '6-3' },
  { status: 'LEAVING_SCENE', label: 'Retirándose', code: '6-9' },
  { status: 'IN_STATION', label: 'En el cuartel', code: '6-10' },
  { status: 'OUT_OF_SERVICE', label: 'Fuera de servicio', code: null },
];

export const DISPATCH_STATUS_WARNING_LABELS: Record<string, string> = {
  SKIPPED_STATUS: 'se saltó un estado',
  BACKWARD_STATUS: 'volvió a un estado anterior',
  SAME_STATUS: 'ya estaba en ese estado',
  OUT_OF_ORDER: 'llegó con hora anterior: quedó en la bitácora sin cambiar el estado',
};

export const INCIDENT_STATUS_LABELS: Record<string, string> = {
  ACTIVE: 'Activa',
  CONTROLLED: 'Controlada',
  WITHDRAWING: 'Retirándose',
  OPERATIONALLY_CLOSED: 'Cierre operativo',
  CLOSED: 'Cerrada',
};

/** Etiqueta corta de cada aviso 1-x; si el cuerpo usa otra clave, se muestra el nombre que trae el backend. */
export const AGENCY_LABELS: Record<string, string> = {
  '1-0': 'Carabineros',
  '1-2': 'Ambulancia',
  '1-4': 'Empresa',
  '1-5': 'CONAF',
};

/** «escala» (en minúscula, para «Falta: escala»). */
export function vehicleTypeShort(type: VehicleType): string {
  return VEHICLE_TYPE_LABELS_LOWER[type];
}

const VEHICLE_TYPE_LABELS_LOWER: Record<VehicleType, string> = {
  PUMP: 'bomba',
  LADDER: 'escala',
  RESCUE: 'rescate',
  TANKER: 'cisterna',
  COMMAND: 'jefatura',
  SPECIALTY: 'especialidad',
};

/** «01:24» (hora local del hecho). */
export function clockTime(iso: string): string {
  return new Date(iso).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', hour12: false });
}

/** «00:19:02» o «1:35» (minutos y segundos) entre dos momentos. */
export function duration(fromIso: string, to: Date | string, withHours = true): string {
  const seconds = Math.max(0, Math.floor((new Date(to).getTime() - new Date(fromIso).getTime()) / 1000));
  const h = Math.floor(seconds / 3600);
  const m = Math.floor(seconds / 60) % 60;
  const s = String(seconds % 60).padStart(2, '0');
  return withHours ? `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${s}` : `${h * 60 + m}:${s}`;
}

/** Secciones del encabezado de la central (las que aún no existen se muestran apagadas). */
export const CENTRAL_NAV: { label: string; link?: string; exact?: boolean }[] = [
  { label: 'Operación', link: '/dispatch', exact: true },
  { label: 'Disponibilidad', link: '/dispatch/availability' },
  { label: 'Material mayor', link: '/dispatch/material' },
  { label: 'Informes', link: '/dispatch/reports' },
];

/**
 * El encabezado según los permisos: con la central, todas sus secciones; sin ella (teniente de máquinas, capitán), solo
 * Material mayor e Informes (si tiene `reports:see`), y el logo vuelve al inicio.
 */
export function centralNavFor(permissions: ReadonlySet<string>): Readonly<{ nav: { label: string; link?: string; exact?: boolean }[]; homeLink: string }> {
  if (permissions.has('dispatch-center:operate')) return { nav: CENTRAL_NAV, homeLink: '/dispatch' };
  const nav = [{ label: 'Material mayor', link: '/dispatch/material' }, ...(permissions.has('reports:see') ? [{ label: 'Informes', link: '/dispatch/reports' }] : [])];
  return { nav, homeLink: '/home' };
}
