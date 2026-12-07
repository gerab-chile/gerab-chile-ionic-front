import type { BoardEventInput } from 'src/app/shared/command-board/command-board';
import type { MaydayEventInput } from 'src/app/shared/mayday/mayday';
import type { PersonnelEventInput } from 'src/app/shared/personnel/personnel';
import type { LogisticsEventInput } from 'src/app/shared/logistics/logistics';
import type { TaskForceEventInput } from 'src/app/shared/task-force/task-force';
import {
  CloseBlockerCode,
  CloseBlockerResponseDto,
  CommandEventRejection,
  CommandEventRequestDto,
  CommandEventResultResponseDto,
  CommandEventWarningCode,
  CommandIncidentResponseDto,
  CommandPanelResponseDto,
  FieldReportFieldResponseDto,
  FieldReportFieldType,
  FieldReportResponseDto,
  FieldReportSaveResponseDto,
  FieldReportValueResponseDto,
  IncidentCommanderResponseDto,
  IncidentMilestoneType,
  IncidentPhotoResponseDto,
  IncidentReportContentResponseDto,
  IncidentReportPdfResponseDto,
  IncidentReportPreviewResponseDto,
  IncidentReportResponseDto,
  MilestoneResponseDto,
  PanelVehicleLogResponseDto,
  PhotoUploadResponseDto,
  TypeOptionResponseDto,
} from 'src/app/core/api/operations/models';

/* Contrato 11 · officer-app (gerab-chile-backend/docs/contracts/11-officer-app.md): tipos del cliente generado. */
export type { CloseBlockerCode, CommandEventRejection, CommandEventWarningCode, FieldReportFieldType, IncidentMilestoneType };
/** Emergencia activa donde puedo mandar (inicio del celular). */
export type CommandIncident = Readonly<CommandIncidentResponseDto>;
export type CommandPanel = Readonly<CommandPanelResponseDto>;
export type Commander = Readonly<IncidentCommanderResponseDto>;
export type Milestone = Readonly<MilestoneResponseDto>;
export type PanelVehicleLog = Readonly<PanelVehicleLogResponseDto>;
export type TypeOption = Readonly<TypeOptionResponseDto>;
export type CloseBlocker = Readonly<CloseBlockerResponseDto>;
export type CommandEvent = Readonly<CommandEventRequestDto>;
export type CommandEventResult = Readonly<CommandEventResultResponseDto>;
export type FieldReport = Readonly<FieldReportResponseDto>;
export type FieldReportSave = Readonly<FieldReportSaveResponseDto>;
export type FieldReportField = Readonly<FieldReportFieldResponseDto>;
export type FieldReportValue = Readonly<FieldReportValueResponseDto>;
export type FieldValue = FieldReportValue['value'];
export type IncidentPhoto = Readonly<IncidentPhotoResponseDto>;
export type PhotoUpload = Readonly<PhotoUploadResponseDto>;
export type ReportPreview = Readonly<IncidentReportPreviewResponseDto>;
export type ReportContent = Readonly<IncidentReportContentResponseDto>;
export type IncidentReport = Readonly<IncidentReportResponseDto>;
export type ReportPdf = Readonly<IncidentReportPdfResponseDto>;

/** Una persona de un campo `PEOPLE` (afectados, lesionados). */
export interface FieldPerson { name: string; rut?: string; phone?: string; age?: number; injury?: string; destination?: string }

/** Lo que el oficial marca sin señal: sale en el lote `command-events` con su id y hora real. */
export type CommandEventInput =
  | { type: 'TAKE_COMMAND' }
  | { type: 'MILESTONE'; milestone: IncidentMilestoneType; note?: string }
  | { type: 'VOID_MILESTONE'; voidsEventId: string; note?: string }
  | { type: 'NOTE'; text: string; dictated?: boolean; critical?: boolean }
  /** Contrato 34: el tablero de mando (los hitos ya están arriba). */
  | Exclude<BoardEventInput, { type: 'MILESTONE' | 'VOID_MILESTONE' }>
  /** Contrato 35: control de personal y ERA. */
  | PersonnelEventInput
  | MaydayEventInput
  /** Contrato 53: la fuerza de tarea (sectores, unidades externas y relevos). */
  | TaskForceEventInput
  /** Contrato 54: la logística; sale por su propio lote (`logistics/events/batch`). */
  | LogisticsEventInput;

/** Una foto tomada en el lugar, guardada en el equipo hasta que se sube (3 pasos con el mismo id). */
export type PendingPhoto = Readonly<{ id: string; incidentId: string; file: Blob; contentType: string; takenAt: string; lat?: number; lng?: number; caption?: string }>;
