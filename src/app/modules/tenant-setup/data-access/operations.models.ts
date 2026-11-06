// Contrato 02-tenant-setup de gerab-chile-backend: app `operations`, prefijo /operations/api.

/** Paso 2 · GET /companies */
export type CompanyDto = Readonly<{ id: string; number: number; name: string; specialty: string | null; stationIds: string[] }>;
export type CompanyInput = Readonly<{ number: number; name: string; specialty?: string | null }>;

/** Paso 2 · GET /stations. `companyIds` con dos o más compañías = cuartel compartido. */
export type StationDto = Readonly<{
  id: string;
  name: string;
  address: string;
  communeId: number | null;
  location: Readonly<{ lat: number; lng: number }> | null;
  companyIds: string[];
}>;
export type StationInput = Readonly<{ name: string; address: string; communeId?: number | null; companyIds: string[] }>;

/** Lista fija del sistema. */
export type VehicleType = 'PUMP' | 'LADDER' | 'RESCUE' | 'TANKER' | 'COMMAND' | 'SPECIALTY';
export type VehicleStatusCode = 'AVAILABLE' | 'OUT_OF_SERVICE';

/** Paso 3 · GET /vehicles. `companyId: null` = carro del cuerpo (J-1). */
export type VehicleDto = Readonly<{
  id: string;
  code: string;
  /** Patente («BBCL12» o «AB1234»), en mayúsculas y sin separadores. */
  plate: string | null;
  type: VehicleType;
  companyId: string | null;
  stationId: string;
  capabilities: string[];
  status: VehicleStatusCode;
  outOfServiceReason: string | null;
  qualifiedDriversCount: number;
}>;
export type VehicleInput = Readonly<{ code: string; plate?: string | null; type: VehicleType; companyId: string | null; stationId: string; capabilities?: string[] }>;
export type SetupWarning = Readonly<{ code: 'STATION_WITHOUT_COMPANY' | 'LICENSE_EXPIRED' | 'LICENSE_MISSING' }>;
export type WithWarnings<T> = T & Readonly<{ warnings: SetupWarning[] }>;

export type MembershipType = 'ACTIVE' | 'HONORARY';

/** Paso 4 · habilitación de maquinista (`driver_qualifications`). `validTo: null` = sin vencimiento. */
export type DriverQualificationDto = Readonly<{ id: string; vehicleId: string; vehicleCode: string; validFrom: string; validTo: string | null }>;

/** Paso 4 · GET /firefighters. Sin `personnel:see-sensitive`: rut, phone y licencia en null y `sensitiveHidden: true`. */
export type FirefighterDto = Readonly<{
  id: string;
  userCode: string | null;
  name: string;
  fatherLastName: string;
  motherLastName: string | null;
  companyId: string;
  membershipType: MembershipType;
  active: boolean;
  rut: string | null;
  phone: string | null;
  licenseClass: string | null;
  licenseExpiresOn: string | null;
  sensitiveHidden: boolean;
  qualifications: DriverQualificationDto[];
}>;
export type FirefighterInput = Readonly<{
  name: string;
  fatherLastName: string;
  motherLastName?: string | null;
  rut: string;
  phone?: string | null;
  companyId: string;
  membershipType: MembershipType;
  licenseClass?: string | null;
  licenseExpiresOn?: string | null;
  /** Paso 7: enlaza la ficha con la cuenta creada en auth. */
  userCode?: string | null;
}>;
export type FirefightersQuery = Readonly<{
  page: number;
  perPage: number;
  search?: string;
  companyId?: string;
  driversOnly?: boolean;
  active?: boolean;
  withoutAccount?: boolean;
}>;

export type IncidentPriority = 'LIFE_THREAT' | 'HIGH' | 'MEDIUM' | 'LOW';

/** Paso 6 · GET /incident-types (árbol). Los códigos se guardan tal cual («10-0-1-2»). */
export type IncidentTypeDto = Readonly<{
  id: string;
  code: string;
  name: string;
  parentId: string | null;
  standardCode: string | null;
  priority: IncidentPriority;
  minimumResources: Readonly<{ vehicleType: VehicleType; count: number }>[];
  autoNotifications: string[];
  callerInstructions: string[];
  children: IncidentTypeDto[];
}>;
export type IncidentTypeInput = Readonly<{
  code?: string;
  name?: string;
  priority?: IncidentPriority;
  minimumResources?: IncidentTypeDto['minimumResources'];
  autoNotifications?: string[];
  callerInstructions?: string[];
}>;

/** Paso 6 · GET /radio-codes. `action` es fija del sistema y no se edita. */
export type RadioCodeDto = Readonly<{ id: string; code: string; name: string; standardCode: string | null; action: string | null }>;

/** Contrato 04 · GET /import-templates. `url`: URL firmada de S3 (1 h); se pide justo antes de descargar. */
export type ImportTemplateResource = 'VEHICLES' | 'FIREFIGHTERS';
export type ImportTemplateDto = Readonly<{ resource: ImportTemplateResource; format: 'CSV'; fileName: string; columns: string[]; url: string; expiresAt: string }>;

/** Importación: el front lee la planilla y manda las filas (máx. 500); todo o nada. */
export const IMPORT_MAX_ROWS = 500;
export type ImportErrorCode = 'REQUIRED' | 'INVALID_FORMAT' | 'INVALID_VALUE' | 'NOT_FOUND' | 'DUPLICATE_IN_FILE' | 'OUT_OF_SCOPE';
export type ImportRowError = Readonly<{ row: number; field: string; code: ImportErrorCode; message: string }>;
/** Aviso que no impide importar (la fila se guarda igual). */
export type ImportRowWarning = Readonly<{ row: number; code: 'STATION_WITHOUT_COMPANY' | 'LICENSE_EXPIRED' | 'LICENSE_MISSING' }>;
export type ImportReport = Readonly<{ dryRun: boolean; created: number; updated: number; errors: ImportRowError[]; warnings: ImportRowWarning[] }>;
export type VehicleImportRow = Readonly<{ row: number; code: string; plate?: string; type: string; company: string; station: string; capabilities?: string[] }>;
export type FirefighterImportRow = Readonly<{
  row: number;
  rut: string;
  name: string;
  fatherLastName: string;
  motherLastName?: string;
  phone?: string;
  company: string;
  membershipType: string;
  licenseClass?: string;
  licenseExpiresOn?: string;
}>;
