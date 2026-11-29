import {
  AttendanceReportResponseDto,
  AvailabilityBoardResponseDto,
  AvailabilitySource,
  CheckInResultResponseDto,
  CompanyAvailabilityResponseDto,
  CompanySummary as CompanySummaryEnum,
  CreateAvailabilityReportRequestDto,
  KioskBoardResponseDto,
  KioskCodeResponseDto,
  KioskPairingRequestResponseDto,
  KioskPairingStatusResponseDto,
  KioskPersonResponseDto,
  NightGuardSummaryResponseDto,
  PersonTag as PersonTagEnum,
  PresenceState as PresenceStateEnum,
  StationPersonResponseDto,
  StationRefResponseDto,
  VehicleCapacityResponseDto,
  VehicleReadiness as VehicleReadinessEnum,
} from 'src/app/core/api/operations/models';

/**
 * Presencia en los cuarteles y capacidad de salida (contrato 09-station-kiosk, IMPLEMENTADO). Nombres del front sobre
 * los tipos generados desde el OpenAPI.
 */

/** En el cuartel (0-9), 0-9 fuera del cuartel, 0-8 o sin reporte desde el último cambio de guardia. */
export type PresenceState = `${PresenceStateEnum}`;
export type PresenceSource = `${AvailabilitySource}`;
export type PersonTag = `${PersonTagEnum}`;
/** En el marcador, cada persona trae además si está de guardia esta noche (contrato 42). */
export type StationPerson = Readonly<StationPersonResponseDto & Partial<Pick<KioskPersonResponseDto, 'onGuardTonight' | 'guardStatus'>>>;
/** «Guardia nocturna del cuartel · 3 de 5» (contrato 42). */
export type NightGuardSummary = Readonly<NightGuardSummaryResponseDto>;
/** READY sale de inmediato; DELAYED, el maquinista está 0-9 fuera. */
export type VehicleReadiness = `${VehicleReadinessEnum}`;
export type VehicleCapacity = Readonly<VehicleCapacityResponseDto>;
/** Cuartel y las compañías que lo comparten (1 si es cuartel propio). */
export type StationInfo = Readonly<StationRefResponseDto>;
/** Todo lo que muestra el marcador (`GET /kiosk/board`). */
export type KioskBoard = Readonly<KioskBoardResponseDto>;

/** Lo que guarda la tablet al quedar vinculada. El token llega una sola vez. */
export type KioskPairing = Readonly<{ kioskToken: string; station: StationInfo; tenantName: string }>;
/** Código que muestra la tablet sin vincular; la administración lo escribe y elige el cuartel. */
export type KioskPairingRequest = Readonly<KioskPairingRequestResponseDto>;
export type KioskPairingStatus = Readonly<KioskPairingStatusResponseDto>;
/** `code` va en el QR; `shortCode` se muestra «4F-K4» para escribirlo a mano. */
export type KioskCode = Readonly<KioskCodeResponseDto>;
export type CheckInResult = Readonly<CheckInResultResponseDto>;

/** Resumen de una compañía en la pantalla de disponibilidad y en la central en reposo. */
export type CompanySummary = `${CompanySummaryEnum}`;
export type CompanyAvailability = Readonly<CompanyAvailabilityResponseDto>;
export type AvailabilityReport = Readonly<AttendanceReportResponseDto>;
/** `GET /availability-board`. */
export type AvailabilityBoard = Readonly<AvailabilityBoardResponseDto>;
export type ReceivedReportInput = Readonly<CreateAvailabilityReportRequestDto>;
