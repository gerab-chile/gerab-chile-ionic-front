import {
  CreateMaintenanceOrderRequestDto,
  CreateMaintenanceOrderStatusChangeRequestDto,
  CreateVehicleDocumentRequestDto,
  FleetAlertKind,
  FleetResponseDto,
  FleetVehicleResponseDto,
  FleetVehicleStatus,
  MaintenanceOrderPriority,
  MaintenanceOrderResponseDto,
  MaintenanceOrderStatus,
  MaintenanceOrderWarningCode,
  NextDocumentResponseDto,
  PaginationMetaDto,
  VehicleAttentionKind,
  VehicleAttentionResponseDto,
  VehicleDocumentResponseDto,
  VehicleDocumentState,
  VehicleDocumentType,
  VehicleHistoryLogResponseDto,
  VehicleHistoryResponseDto,
} from 'src/app/core/api/operations/models';

/* Contrato 12 · fleet-and-reports (gerab-chile-backend/docs/contracts/12-fleet-and-reports.md): tipos del cliente generado. */
export type { FleetAlertKind, FleetVehicleStatus, MaintenanceOrderWarningCode, VehicleAttentionKind };
export type DocumentType = VehicleDocumentType;
export type DocumentState = VehicleDocumentState;
export type MaintenancePriority = MaintenanceOrderPriority;
export type MaintenanceStatus = MaintenanceOrderStatus;
export type FleetFilter = 'ALL' | FleetVehicleStatus | 'ALERTS';

export type Fleet = Readonly<FleetResponseDto>;
export type FleetRow = Readonly<FleetVehicleResponseDto>;
export type NextDocument = Readonly<NextDocumentResponseDto>;
export type VehicleHistory = Readonly<VehicleHistoryResponseDto>;
export type VehicleAttention = Readonly<VehicleAttentionResponseDto>;
export type MaintenanceOrder = Readonly<MaintenanceOrderResponseDto>;
export type VehicleDocument = Readonly<VehicleDocumentResponseDto>;
export type HistoryLog = Readonly<VehicleHistoryLogResponseDto>;
export type HistoryLogsPage = Readonly<{ data: readonly HistoryLog[]; pagination: PaginationMetaDto | null }>;

export type MaintenanceOrderInput = Readonly<Omit<CreateMaintenanceOrderRequestDto, 'id'>>;
export type MaintenanceStatusInput = Readonly<CreateMaintenanceOrderStatusChangeRequestDto & { status: Exclude<MaintenanceStatus, 'NEW'> }>;
export type MaintenanceOrderResult = Readonly<{ order: MaintenanceOrder; warnings: readonly MaintenanceOrderWarningCode[] }>;
export type VehicleDocumentInput = Readonly<Omit<CreateVehicleDocumentRequestDto, 'id'>>;
/** Una planilla para descargar (CSV con BOM: se guarda tal cual para que Excel lea las tildes). */
export type CsvFile = Readonly<{ blob: Blob; filename: string }>;
