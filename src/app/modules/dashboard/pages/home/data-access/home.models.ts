import { StatusDotState } from 'src/ui';

export type Availability = '0-9' | '0-8';

/** Unidad o carro y su estado («B-2 en ruta»). */
export type UnitStatus = Readonly<{ code: string; label: string; state: StatusDotState }>;

export type ActiveEmergency = Readonly<{
  /** Clave radial: «10-0». */
  code: string;
  title: string;
  address: string;
  distance: string;
  startedAt: Date;
  units: UnitStatus[];
  volunteersEnRoute: number;
}>;

export type CompanyNow = Readonly<{
  atStation: number;
  availableOutside: number;
  drivers: number;
  vehicles: Readonly<{ code: string; type: string; detail: string; state: StatusDotState }>[];
}>;

export type Citation = Readonly<{ weekday: string; day: number; title: string; detail: string }>;
