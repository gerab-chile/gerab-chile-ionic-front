import { companyLabel, distanceLabel, VEHICLE_TYPE_LABELS } from './dispatch-labels';
import { CompanyRef, FleetVehicle, SuggestedVehicle } from './new-call.models';

/** Fila de «Recursos sugeridos», ya en palabras. `status` va solo si el carro no está disponible. */
export type VehicleRow = Readonly<{
  vehicleId: string;
  code: string;
  description: string;
  detail: string;
  status: string | null;
  /** Solo en los sugeridos (contrato 09): «Maquinista en el cuartel», «Maquinista 0-9 fuera» o «Sin maquinista 0-9». */
  crew: Readonly<{ label: string; tone: 'success' | 'warning' | 'critical' }> | null;
  suggested: boolean;
  /** Marcado por la sugerencia (material mínimo o bomba por defecto). */
  preselected: boolean;
  /** Contrato 16 · «Rescate · más cercano»: la especialidad necesaria que cubre (razón SPECIALTY). */
  specialtyReason: string | null;
  /** Contrato 40: sugerido pero sin marcar por la contingencia (fuera del límite o reserva del cuartel). */
  contingencyReason: string | null;
  /** Sus especialidades (la principal primero), para recalcular la cobertura si la central desmarca un carro. */
  specialtyIds: readonly string[];
}>;

/** Contrato 16 · cada especialidad que necesita la clave y qué carro marcado la cubre. */
export type SpecialtyCoverageRow = Readonly<{ id: string; name: string; codes: readonly string[]; available: boolean }>;

export function specialtyCoverage(required: readonly Readonly<{ id: string; name: string; vehicleId: string | null }>[], rows: readonly VehicleRow[], selected: readonly string[]): SpecialtyCoverageRow[] {
  const marked = rows.filter((row) => selected.includes(row.vehicleId));
  return required.map((specialty) => ({
    id: specialty.id,
    name: specialty.name,
    codes: marked.filter((row) => row.specialtyIds.includes(specialty.id)).map((row) => row.code),
    available: specialty.vehicleId !== null || rows.some((row) => !row.status && row.specialtyIds.includes(specialty.id)),
  }));
}

/**
 * Primero los sugeridos (disponibles, en el orden del backend) y después el resto de la flota con su estado,
 * para poder despachar igual un carro ocupado o fuera de servicio (con aviso).
 */
export function toVehicleRows(suggested: readonly SuggestedVehicle[], fleet: readonly FleetVehicle[], companies: readonly CompanyRef[]): VehicleRow[] {
  const company = (companyId: string | null) => {
    const found = companies.find((c) => c.id === companyId);
    return found ? `${companyLabel(found.number)} Cía` : 'Cuerpo';
  };
  const suggestedIds = new Set(suggested.map((vehicle) => vehicle.vehicleId));

  const rows: VehicleRow[] = suggested.map((vehicle) => ({
    vehicleId: vehicle.vehicleId,
    code: vehicle.code,
    description: `${VEHICLE_TYPE_LABELS[vehicle.type]} · ${company(vehicle.companyId)}`,
    // El estado de la dotación reemplaza el aviso de maquinistas habilitados: dice si hay uno para salir ahora.
    detail: detail(vehicle.etaMinutes, vehicle.distanceMeters, null),
    status: null,
    crew: crew(vehicle),
    suggested: true,
    preselected: vehicle.selected,
    specialtyReason: vehicle.reason === 'SPECIALTY' && vehicle.specialty ? `${vehicle.specialty.name} · más cercano` : null,
    contingencyReason: vehicle.reason === 'CONTINGENCY_LIMIT' ? 'Fuera del límite de la contingencia' : vehicle.reason === 'STATION_RESERVE' ? 'Reserva del cuartel' : null,
    specialtyIds: vehicle.specialties.map((specialty) => specialty.id),
  }));

  const others = fleet.filter((vehicle) => !suggestedIds.has(vehicle.id)).sort((a, b) => a.code.localeCompare(b.code));
  for (const vehicle of others) {
    rows.push({
      vehicleId: vehicle.id,
      code: vehicle.code,
      description: `${VEHICLE_TYPE_LABELS[vehicle.type]} · ${company(vehicle.companyId)}`,
      detail: detail(null, null, vehicle.qualifiedDriversCount),
      status:
        vehicle.status === 'OUT_OF_SERVICE'
          ? 'Fuera de servicio'
          : vehicle.currentDispatch
            ? `En la emergencia ${vehicle.currentDispatch.incidentNumber}`
            : vehicle.status === 'AVAILABLE'
              ? null
              : 'No disponible',
      crew: null,
      suggested: false,
      preselected: false,
      specialtyReason: null,
      contingencyReason: null,
      specialtyIds: vehicle.specialties.map((specialty) => specialty.id),
    });
  }
  return rows;
}

function crew(vehicle: SuggestedVehicle): VehicleRow['crew'] {
  switch (vehicle.crewStatus) {
    case 'READY': {
      const drivers = vehicle.driversAtStation > 1 ? `${vehicle.driversAtStation} maquinistas en el cuartel` : 'Maquinista en el cuartel';
      // Contrato 66: con quienes ya están (cuartel y guardia), si junta su dotación mínima.
      if (vehicle.minimumCrew <= 1 || vehicle.departureMinutes === 0) return { label: vehicle.minimumCrew > 1 ? `Sale de inmediato · ${vehicle.expectedCrew} de ${vehicle.minimumCrew}` : drivers, tone: 'success' };
      if (vehicle.departureMinutes !== null) return { label: `Sale en ${vehicle.departureMinutes} min · ${vehicle.expectedCrew} de ${vehicle.minimumCrew}`, tone: 'success' };
      return { label: `${drivers} · ${vehicle.missingCrew === 1 ? 'falta 1' : `faltan ${vehicle.missingCrew}`} de ${vehicle.minimumCrew}`, tone: 'warning' };
    }
    case 'DELAYED':
      return { label: 'Maquinista 0-9 fuera', tone: 'warning' };
    case 'NO_DRIVER':
      return { label: 'Sin maquinista 0-9', tone: 'critical' };
    default:
      return null;
  }
}

/** «4 min» o, sin cálculo de ruta, «1,9 km»; con un solo maquinista habilitado o ninguno, se avisa. */
function detail(etaMinutes: number | null, distanceMeters: number | null, drivers: number | null): string {
  const parts: string[] = [];
  if (etaMinutes !== null) parts.push(`${etaMinutes} min`);
  else if (distanceMeters !== null) parts.push(distanceLabel(distanceMeters));
  if (drivers === null) return parts.join(' · ');
  if (drivers === 0) parts.push('sin maquinista');
  else if (drivers === 1) parts.push('1 maquinista');
  return parts.join(' · ');
}
