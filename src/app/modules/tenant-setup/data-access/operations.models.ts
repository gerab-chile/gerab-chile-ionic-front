// Contrato 02-tenant-setup de gerab-chile-backend: app `operations`, prefijo /operations/api.
// Los tipos salen del cliente generado (src/app/core/api/operations, contrato 05): aquí solo se les da el nombre que usan las pantallas.
import type {
  CompanyResponseDto,
  CreateCompanyRequestDto,
  CreateStationRequestDto,
  CreateVehicleRequestDto,
  FirefighterImportErrorCode,
  FirefighterWarningCode,
  FirefighterRequestDto,
  FirefighterResponseDto,
  FindAllFirefighters$Params,
  ImportTemplateResponseDto,
  IncidentTypeNodeResponseDto,
  QualificationResponseDto,
  QualificationWarningCode,
  RadioCodeResponseDto,
  SpecialtyRefResponseDto,
  SpecialtyResponseDto,
  StationResponseDto,
  TenantSettingsResponseDto,
  UpdateIncidentTypeRequestDto,
  VehicleImportErrorCode,
  VehicleListItemResponseDto,
  VehicleWarningCode,
} from 'src/app/core/api/operations';

export type { ImportTemplateResource, IncidentPriority, LicenseClass, MembershipType, NoMinimumResourcesPolicy, VehicleType } from 'src/app/core/api/operations';
export type { VehicleStatus as VehicleStatusCode } from 'src/app/core/api/operations';

/** Contrato 16 · GET /specialties: el catálogo del cuerpo (solo las activas, salvo `includeArchived`). */
export type SpecialtyDto = Readonly<SpecialtyResponseDto>;
/** La especialidad asignada a una compañía o un carro: la principal primero; `archived` si ya no se ofrece. */
export type SpecialtyRef = Readonly<SpecialtyRefResponseDto>;
/** Lo que se manda al guardar una compañía o un carro (en el PATCH, `otherSpecialtyIds` reemplaza la lista). */
export type SpecialtySelection = Readonly<{ primarySpecialtyId: string | null; otherSpecialtyIds: string[] }>;

/** Paso 2 · GET /companies */
export type CompanyDto = Readonly<CompanyResponseDto>;
export type CompanyInput = Readonly<CreateCompanyRequestDto>;

/** Paso 2 · GET /stations. `companyIds` con dos o más compañías = cuartel compartido. */
export type StationDto = Readonly<StationResponseDto>;
export type StationInput = Readonly<CreateStationRequestDto>;

/** Paso 3 · GET /vehicles. `companyId: null` = carro del cuerpo (J-1). `plate`: «BBCL12» o «AB1234», en mayúsculas y sin separadores. */
export type VehicleDto = Readonly<VehicleListItemResponseDto>;
export type VehicleInput = Readonly<CreateVehicleRequestDto>;
export type SetupWarning = Readonly<{ code: VehicleWarningCode | QualificationWarningCode }>;
export type WithWarnings<T> = T & Readonly<{ warnings: SetupWarning[] }>;

/** Paso 4 · habilitación de maquinista (`driver_qualifications`). `validTo: null` = sin vencimiento. */
export type DriverQualificationDto = Readonly<QualificationResponseDto>;

/** Paso 4 · GET /firefighters. Sin `personnel:see-sensitive`: rut, phone y licencia en null y `sensitiveHidden: true`. */
export type FirefighterDto = Readonly<FirefighterResponseDto>;
/** `userCode` (paso 7) enlaza la ficha con la cuenta creada en auth. */
export type FirefighterInput = Readonly<FirefighterRequestDto>;
export type FirefightersQuery = Readonly<FindAllFirefighters$Params & { page: number; perPage: number }>;

/** Paso 6 · GET /incident-types (árbol). Los códigos se guardan tal cual («10-0-1-2»). */
export type IncidentTypeDto = Readonly<IncidentTypeNodeResponseDto>;
export type IncidentTypeInput = Readonly<UpdateIncidentTypeRequestDto>;

/** Contrato 06 (seguimiento) · GET y PATCH /tenant-settings. */
export type TenantSettingsDto = Readonly<TenantSettingsResponseDto>;

/** Paso 6 · GET /radio-codes. `action` es fija del sistema y no se edita. */
export type RadioCodeDto = Readonly<RadioCodeResponseDto>;

/** Contrato 04 · GET /import-templates. `url`: URL firmada de S3 (1 h); se pide justo antes de descargar. */
export type ImportTemplateDto = Readonly<ImportTemplateResponseDto>;

/** Importación: el front lee la planilla y manda las filas (máx. 500); todo o nada. */
export const IMPORT_MAX_ROWS = 500;
export type ImportErrorCode = VehicleImportErrorCode | FirefighterImportErrorCode;
export type ImportRowError = Readonly<{ row: number; field: string; code: ImportErrorCode; message: string }>;
/**
 * Aviso que no impide importar (la fila se guarda igual). `UNKNOWN_SPECIALTY` (contrato 16) trae el texto en `value`;
 * en carros llega aunque el enum del OpenAPI todavía no lo declare.
 */
export type ImportRowWarning = Readonly<{ row: number; code: VehicleWarningCode | QualificationWarningCode | FirefighterWarningCode; value?: string }>;
export type ImportReport = Readonly<{ dryRun: boolean; created: number; updated: number; errors: ImportRowError[]; warnings: ImportRowWarning[] }>;
// Las filas van como texto de la planilla: el OpenAPI las declara sin tipo (`object`), así que se mantienen aquí.
export type VehicleImportRow = Readonly<{ row: number; code: string; plate?: string; type: string; company: string; station: string; capabilities?: string[]; specialties?: string[] }>;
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
  joinedOn?: string;
  registryNumber?: string;
  /** Contrato 67: opcional (columna «Correo»), para el enlace de acceso por correo. */
  email?: string;
  specialties?: string[];
}>;
