import { StatusDotState } from 'src/ui';

/** Disponibilidad del voluntario (glosario: `ON_DUTY` = 0-9, `OFF_DUTY` = 0-8). */
export type AvailabilityStatus = 'ON_DUTY' | 'OFF_DUTY';

/** Clave radial que se muestra en pantalla: «0-9» o «0-8». */
export function availabilityLabel(status: AvailabilityStatus): string {
  return status === 'ON_DUTY' ? '0-9' : '0-8';
}

/** Unidad o carro y su estado («B-2 en ruta»). */
export type VehicleStatus = Readonly<{ code: string; label: string; state: StatusDotState }>;

export type ActiveIncident = Readonly<{
  /** Clave radial: «10-0». */
  code: string;
  title: string;
  address: string;
  distance: string;
  startedAt: Date;
  vehicles: VehicleStatus[];
  firefightersEnRoute: number;
}>;

export type CompanyNow = Readonly<{
  atStation: number;
  availableOutside: number;
  drivers: number;
  vehicles: Readonly<{ code: string; type: string; detail: string; state: StatusDotState }>[];
}>;

export type MeetingNotice = Readonly<{ weekday: string; day: number; title: string; detail: string }>;
