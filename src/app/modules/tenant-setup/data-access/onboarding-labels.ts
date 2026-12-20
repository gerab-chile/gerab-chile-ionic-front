import { ReadinessCode, TenantSetupStep } from 'src/app/core/api/operations/models';

/** «Listo para operar»: qué dice cada punto (contrato 67, `ReadinessCode`). */
export const READINESS_TEXT: Record<ReadinessCode, (count: number) => string> = {
  NO_COMPANIES: () => 'El cuerpo no tiene compañías.',
  STATION_WITHOUT_LOCATION: (n) => (n === 1 ? '1 cuartel sin ubicación.' : `${n} cuarteles sin ubicación.`),
  NO_INCIDENT_TYPES: () => 'El cuerpo no tiene claves activas.',
  NO_DISPATCHER: () => 'Nadie puede operar la central.',
  VEHICLE_WITHOUT_DRIVER: (n) => (n === 1 ? '1 carro sin maquinista habilitado.' : `${n} carros sin maquinista habilitado.`),
  COMPANY_WITHOUT_CAPTAIN: (n) => (n === 1 ? '1 compañía sin capitán.' : `${n} compañías sin capitán.`),
  COMPANY_WITHOUT_VEHICLES: (n) => (n === 1 ? '1 compañía sin carros.' : `${n} compañías sin carros.`),
  FIREFIGHTERS_WITHOUT_ACCOUNT: (n) => (n === 1 ? '1 voluntario sin cuenta: no le llegará la alarma.' : `${n} voluntarios sin cuenta: no les llegará la alarma.`),
  FIREFIGHTERS_WITHOUT_APP: (n) => (n === 1 ? '1 voluntario sin la app en su celular.' : `${n} voluntarios sin la app en su celular.`),
  VEHICLE_WITHOUT_TABLET: (n) => (n === 1 ? '1 carro sin tablet.' : `${n} carros sin tablet.`),
  STATION_WITHOUT_KIOSK: (n) => (n === 1 ? '1 cuartel sin marcador.' : `${n} cuarteles sin marcador.`),
  NO_TEST_ALARM: () => 'Falta la alarma de prueba.',
};

/** Nombre de cada código del avance (el informe y los avisos). */
export const SETUP_STEP_LABELS: Record<TenantSetupStep, string> = {
  TENANT: 'Datos del cuerpo',
  COMPANIES_AND_STATIONS: 'Compañías y cuarteles',
  FIREFIGHTERS: 'Voluntarios',
  VEHICLES: 'Carros',
  INVITATIONS: 'Acceso a la app',
  INCIDENT_TYPES: 'Claves radiales',
  ROLES: 'Cargos y permisos',
  DEVICES: 'Tablets y marcadores',
  TEST_ALARM: 'Emergencia de prueba',
};
