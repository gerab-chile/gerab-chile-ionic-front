import type { TabletDamageRequestDto } from 'src/app/core/api/operations/models';
import type { BoardEventInput } from 'src/app/shared/command-board/command-board';
import type { MaydayEventInput } from 'src/app/shared/mayday/mayday';
import type { PersonnelEventInput } from 'src/app/shared/personnel/personnel';
import type { LogisticsEventInput } from 'src/app/shared/logistics/logistics';
import type { TaskForceEventInput } from 'src/app/shared/task-force/task-force';
import { AedStatus } from 'src/app/shared/aeds';
import { HydrantStatus } from 'src/app/shared/hydrants';
import {
  BatchEventResult as BatchEventResultEnum,
  CannotDepartReason as CannotDepartReasonEnum,
  CloseEquipmentRequestDto,
  CloseSignerResponseDto,
  CreateTacticalMarkRequestDto,
  TabletWildfireAlertRequestDto,
  CreateVehicleLogCloseRequestDto,
  CrewCandidateResponseDto,
  CrewMemberResponseDto,
  CrewRole as CrewRoleEnum,
  DeviceCheckItemRequestDto,
  DeviceCheckKey as DeviceCheckKeyEnum,
  DispatchMode as DispatchModeEnum,
  DispatchVehicleStatus,
  EquipmentMovementResponseDto,
  EquipmentUnavailableReason as EquipmentUnavailableReasonEnum,
  FuelLevel as FuelLevelEnum,
  IncidentFact as IncidentFactEnum,
  IncidentPriority as IncidentPriorityEnum,
  IncidentStatus as IncidentStatusEnum,
  KioskPairingRequestResponseDto,
  KioskPairingStatusResponseDto,
  PendingCloseResponseDto,
  PersonTag,
  PresenceState as PresenceStateEnum,
  QualifiedDriverResponseDto,
  SelfDispatchIncidentResponseDto,
  TabletDispatchResponseDto,
  TabletFieldNoteRequestDto,
  TabletIncidentResponseDto,
  VehicleDriverResponseDto,
  VehicleEquipmentItemResponseDto,
  VehicleLogCloseDraftResponseDto,
  VehicleLogEntryResponseDto,
  VehicleLogResponseDto,
  VehicleLogSignerPolicy as VehicleLogSignerPolicyEnum,
  VehicleLogStatus as VehicleLogStatusEnum,
  VehicleLogWarningCode as VehicleLogWarningCodeEnum,
  VehiclePositionRequestDto,
  VehicleTabletEventResultResponseDto,
  VehicleTabletEventType as VehicleTabletEventTypeEnum,
  VehicleTabletStateResponseDto,
  VehicleType as VehicleTypeEnum,
} from 'src/app/core/api/operations/models';

/**
 * Tablet del carro (contrato 10, IMPLEMENTADO 2026-11-09). Nombres del front sobre los tipos generados desde el
 * OpenAPI. Los eventos del lote se escriben como unión discriminada porque el DTO generado los junta en uno solo, y los
 * `facts` de la emergencia llegan como `string[]`: la API los filtra a `IncidentFact`.
 */

export type VehicleType = `${VehicleTypeEnum}`;
export type DispatchMode = `${DispatchModeEnum}`;
export type DispatchStatus = `${DispatchVehicleStatus}`;
export type IncidentStatus = `${IncidentStatusEnum}`;
export type IncidentPriority = `${IncidentPriorityEnum}`;
export type IncidentFact = `${IncidentFactEnum}`;
export type PresenceState = `${PresenceStateEnum}`;

export type DeviceCheckKey = `${DeviceCheckKeyEnum}`;
export type VehicleTabletEventType = `${VehicleTabletEventTypeEnum}`;
export type CannotDepartReason = `${CannotDepartReasonEnum}`;
/** Las 5 claves que marca la tablet (de `RadioCodeAction`). */
export type TabletRadioAction = 'MARK_ON_SCENE' | 'MARK_LEAVING_SCENE' | 'MARK_IN_STATION' | 'MARK_BREAKDOWN' | 'MARK_COLLISION';
export type CrewRole = `${CrewRoleEnum}`;
export type CrewTag = `${PersonTag}`;
export type BatchEventResult = `${BatchEventResultEnum}`;
export type FuelLevel = `${FuelLevelEnum}`;
export type VehicleLogSignerPolicy = `${VehicleLogSignerPolicyEnum}`;
export type VehicleLogStatus = `${VehicleLogStatusEnum}`;
export type VehicleLogWarningCode = `${VehicleLogWarningCodeEnum}`;
export type EquipmentUnavailableReason = `${EquipmentUnavailableReasonEnum}`;

export type GeoPoint = Readonly<{ lat: number; lng: number }>;

/** Vínculo de la tablet con su carro (`GET /kiosk-pairings/{id}` con `kind: VEHICLE`). */
export type UnitPairing = Readonly<{
  kioskToken: string;
  tenantName: string;
  vehicle: Readonly<{ id: string; code: string; type: VehicleType; companyNumber: number | null }>;
  station: Readonly<{ id: string; name: string; companyNumbers: readonly number[] }>;
  pairedAt: string;
}>;

export type UnitPairingRequest = Readonly<KioskPairingRequestResponseDto>;
export type UnitPairingStatus = Readonly<KioskPairingStatusResponseDto>;

export type DeviceCheckItem = Readonly<DeviceCheckItemRequestDto>;

export type VehicleDriver = Readonly<VehicleDriverResponseDto>;
export type QualifiedDriver = Readonly<QualifiedDriverResponseDto>;
export type CrewCandidate = Readonly<CrewCandidateResponseDto>;
export type CrewMember = Readonly<CrewMemberResponseDto>;
export type VehicleEquipmentItem = Readonly<VehicleEquipmentItemResponseDto>;

export type TabletIncident = Readonly<Omit<TabletIncidentResponseDto, 'facts'> & { facts: readonly IncidentFact[] }>;

/** `GET /vehicle-tablet/incidents` (solo con salida libre). */
export type SelfDispatchIncident = Readonly<Omit<SelfDispatchIncidentResponseDto, 'facts'> & { facts: readonly IncidentFact[] }>;

export type TabletDispatch = Readonly<Omit<TabletDispatchResponseDto, 'incident'> & { incident: TabletIncident }>;
export type CriticalEvent = TabletDispatch['criticalEvents'][number];

export type PendingClose = Readonly<PendingCloseResponseDto>;

/** `GET /vehicle-tablet/state` (ETag, cada 3 s). */
export type VehicleTabletState = Readonly<Omit<VehicleTabletStateResponseDto, 'dispatch'> & { dispatch: TabletDispatch | null }>;

export type CrewSelection = Readonly<{ firefighterId: string; role: CrewRole }>;

/** Contrato 30: nota del lugar desde la tablet; el `id` del evento es el de la nota. Sin `location`, el punto de la emergencia. */
export type TabletFieldNote = Readonly<TabletFieldNoteRequestDto>;

/** Contrato 32: una marca del mapa táctico desde la tablet; gana el último cambio por `occurredAt`. */
export type TabletTacticalMark = Readonly<CreateTacticalMarkRequestDto>;
export type TabletWildfireAlertInput = Readonly<TabletWildfireAlertRequestDto>;

/** Lo común de cada evento: lo crea la tablet con su id y su hora real, y sale en lote. */
type EventBase = Readonly<{ id: string; occurredAt: string; dispatchId: string; reportedBy?: string }>;
/**
 * Contrato 20: el estado de un grifo visto desde el carro. Es el único evento que puede ir sin despacho (en reposo):
 * así no queda línea en ninguna bitácora.
 */
export type HydrantStatusEvent = Omit<EventBase, 'dispatchId'> &
  Readonly<{ dispatchId?: string; type: 'HYDRANT_STATUS_REPORTED'; hydrantId: string; hydrantStatus: HydrantStatus; note?: string }>;
/** Contrato 31: el estado de un desfibrilador visto desde el carro; como el del grifo, también en reposo. */
export type AedStatusEvent = Omit<EventBase, 'dispatchId'> &
  Readonly<{ dispatchId?: string; type: 'AED_STATUS_REPORTED'; aedId: string; aedStatus: AedStatus; note?: string }>;
export type VehicleTabletEvent =
  | HydrantStatusEvent
  | AedStatusEvent
  /** Contrato 34: el tablero de mando, solo desde la tablet puesto de mando. */
  | (EventBase & BoardEventInput)
  /** Contrato 35: ERA (puesto de mando, o el carro para su gente) y control de personal (solo el puesto de mando). */
  | (EventBase & PersonnelEventInput)
  | (EventBase & MaydayEventInput)
  /** Contrato 53: la fuerza de tarea, solo desde la tablet puesto de mando. */
  | (EventBase & TaskForceEventInput)
  /**
   * Contrato 54: la logística. Cualquier tablet marca la vuelta de su cisterna, pide para su carro, carga combustible y
   * reporta material; el puesto de mando, todo. La carga de combustible también va en reposo (sin despacho).
   */
  | (Omit<EventBase, 'dispatchId'> & Readonly<{ dispatchId?: string }> & LogisticsEventInput)
  | (EventBase &
  (
    | Readonly<{ type: 'DEPART'; crew: readonly CrewSelection[]; odometerKm?: number }>
    | Readonly<{ type: 'SELF_DEPART'; incidentId: string; crew: readonly CrewSelection[]; odometerKm?: number }>
    | Readonly<{ type: 'CANNOT_DEPART'; reason: CannotDepartReason; note?: string }>
    | Readonly<{ type: 'RADIO_CODE'; action: TabletRadioAction }>
    | Readonly<{ type: 'PUMP_STARTED' | 'PUMP_STOPPED' }>
    | Readonly<{ type: 'HYDRANT_CONNECTED'; hydrant: string; hydrantId?: string }>
    | Readonly<{ type: 'HYDRANT_DISCONNECTED' }>
    | Readonly<{ type: 'WATER_LEVEL'; percent: number }>
    | Readonly<{ type: 'SUPPLY_REQUESTED' | 'SUPPORT_REQUESTED'; note?: string }>
    | Readonly<{ type: 'CREW_TO_ZONE'; count: number }>
    | Readonly<{ type: 'NOTE'; text: string; dictated?: boolean; critical?: boolean }>
    | Readonly<{ type: 'CREW_CONFIRMED'; firefighterId: string }>
    | Readonly<{ type: 'FIELD_NOTE'; fieldNote: TabletFieldNote }>
    | Readonly<{ type: 'TACTICAL_MARK_SAVED'; mark: TabletTacticalMark }>
    | Readonly<{ type: 'TACTICAL_MARK_REMOVED'; markId: string }>
    | Readonly<{ type: 'WIND_REPORTED'; fromDegrees: number; speedKmh: number; gustKmh?: number | null; temperatureC?: number | null; humidityPct?: number | null }>
    /** Contrato 52: «Visto» a una alerta forestal y la alerta calculada en la tablet sin señal (el id del evento es el de la alerta). */
    | Readonly<{ type: 'WILDFIRE_ALERT_ACKNOWLEDGED'; alertId: string }>
    | Readonly<{ type: 'WILDFIRE_ALERT_RAISED'; alert: TabletWildfireAlertInput }>
    | Readonly<{ type: 'TAKE_COMMAND'; firefighterId: string }>
    /** Contrato 56: el catastro de daños sin señal (alta o corrección; gana el `occurredAt` más nuevo) y su anulación. */
    | Readonly<{ type: 'DAMAGE_RECORDED'; damage: TabletDamageRequestDto }>
    | Readonly<{ type: 'DAMAGE_VOIDED'; damage: Readonly<{ id: string; reason: string }> }>
  ));

/**
 * `details` llega como objeto libre: con `VEHICLE_ALREADY_DISPATCHED` trae `dispatchId`. `code` suma `INVALID_EVENT`, que
 * pone la cola cuando el backend no acepta un evento mal formado.
 */
export type VehicleTabletEventResult = Readonly<
  Omit<VehicleTabletEventResultResponseDto, 'details' | 'code'> & { code: VehicleTabletEventResultResponseDto['code'] | 'INVALID_EVENT'; details: Readonly<Record<string, unknown>> | null }
>;

export type VehiclePosition = Readonly<VehiclePositionRequestDto>;

export type VehicleLogEntry = Readonly<VehicleLogEntryResponseDto>;

export type LogSigner = Readonly<CloseSignerResponseDto>;

/** `GET /vehicle-tablet/dispatches/{id}/close-draft`; `vehicleLog` viene si ya se cerró. */
export type VehicleLogCloseDraft = Readonly<VehicleLogCloseDraftResponseDto>;

export type CloseEquipmentInput = Readonly<CloseEquipmentRequestDto>;
export type VehicleLogCloseInput = Readonly<CreateVehicleLogCloseRequestDto>;

export type VehicleLog = Readonly<VehicleLogResponseDto>;
export type EquipmentMovement = Readonly<EquipmentMovementResponseDto>;
/** `POST /vehicle-tablet/equipment-movements`: la tablet solo marca no disponible o disponible (no cambia lo asignado). */
export type EquipmentMovementInput = Readonly<{
  id: string;
  itemId: string;
  kind: 'MARK_UNAVAILABLE' | 'MARK_AVAILABLE';
  quantity: number;
  reason?: EquipmentUnavailableReason;
  note?: string;
  occurredAt: string;
  reportedBy?: string;
}>;
