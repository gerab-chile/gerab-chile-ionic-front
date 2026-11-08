import { companyLabel, distanceLabel, VEHICLE_TYPE_LABELS } from './dispatch-labels';
import { CompanyRef, FleetVehicle, SuggestedVehicle } from './new-call.models';

/** Fila de «Recursos sugeridos», ya en palabras. `status` va solo si el carro no está disponible. */
export type VehicleRow = Readonly<{
  vehicleId: string;
  code: string;
  description: string;
  detail: string;
  status: string | null;
  suggested: boolean;
  /** Marcado por la sugerencia (material mínimo o bomba por defecto). */
  preselected: boolean;
}>;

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
    detail: detail(vehicle.etaMinutes, vehicle.distanceMeters, vehicle.qualifiedDriversCount),
    status: null,
    suggested: true,
    preselected: vehicle.selected,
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
      suggested: false,
      preselected: false,
    });
  }
  return rows;
}

/** «4 min» o, sin cálculo de ruta, «1,9 km»; con un solo maquinista o ninguno, se avisa. */
function detail(etaMinutes: number | null, distanceMeters: number | null, drivers: number): string {
  const parts: string[] = [];
  if (etaMinutes !== null) parts.push(`${etaMinutes} min`);
  else if (distanceMeters !== null) parts.push(distanceLabel(distanceMeters));
  if (drivers === 0) parts.push('sin maquinista');
  else if (drivers === 1) parts.push('1 maquinista');
  return parts.join(' · ');
}
