import { HttpErrorResponse } from '@angular/common/http';
import { readApiError } from 'src/app/core/utils';
import {
  DonationCategory,
  DonationCenterResponseDto,
  DonationMovementResponseDto,
  FuelLoadResponseDto,
  FuelSource,
  FuelType,
  LogisticsAlertKind,
  LogisticsAlertResponseDto,
  LogisticsEventResultResponseDto,
  LogisticsEventType,
  LogisticsFieldsRequestDto,
  LogisticsManagedBy,
  LogisticsRequestKind,
  LogisticsRequestResponseDto,
  LogisticsRequestStatus,
  LogisticsResourceSettingsResponseDto,
  LogisticsResponseDto,
  LogisticsSettingsResponseDto,
  LogisticsTaskKind,
  LogisticsTaskResponseDto,
  LogisticsWarning,
  MaterialReportReason,
  MaterialReportResponseDto,
  MyLogisticsTasksResponseDto,
  StockKind,
  SupplyDeliveryResponseDto,
  SupplyKind,
  SupplySource,
  SupplyUnitResponseDto,
  TankerCycleStep,
  TankerResponseDto,
  TankerState,
  UnitLogisticsResponseDto,
  VehicleFuelLoadResponseDto,
  WaterPointResponseDto,
} from 'src/app/core/api/operations/models';

export type {
  DonationCategory,
  FuelSource,
  FuelType,
  LogisticsAlertKind,
  LogisticsEventType,
  LogisticsManagedBy,
  LogisticsRequestKind,
  LogisticsRequestStatus,
  LogisticsTaskKind,
  MaterialReportReason,
  StockKind,
  SupplyKind,
  SupplySource,
  TankerCycleStep,
  TankerState,
};
export type Logistics = Readonly<LogisticsResponseDto>;
export type LogisticsSettings = Readonly<LogisticsSettingsResponseDto>;
export type ResourceSettings = Readonly<LogisticsResourceSettingsResponseDto>;
export type Tanker = Readonly<TankerResponseDto>;
export type WaterPoint = Readonly<WaterPointResponseDto>;
export type SupplyUnit = Readonly<SupplyUnitResponseDto>;
export type SupplyDelivery = Readonly<SupplyDeliveryResponseDto>;
export type LogisticsRequest = Readonly<LogisticsRequestResponseDto>;
export type LogisticsTask = Readonly<LogisticsTaskResponseDto>;
export type LogisticsAlert = Readonly<LogisticsAlertResponseDto>;
export type FuelLoad = Readonly<FuelLoadResponseDto>;
export type VehicleFuelLoad = Readonly<VehicleFuelLoadResponseDto>;
export type MaterialReport = Readonly<MaterialReportResponseDto>;
export type DonationCenter = Readonly<DonationCenterResponseDto>;
export type DonationMovement = Readonly<DonationMovementResponseDto>;
export type MyLogisticsTasks = Readonly<MyLogisticsTasksResponseDto>;
export type UnitLogistics = Readonly<UnitLogisticsResponseDto>;
export type LogisticsFields = Readonly<LogisticsFieldsRequestDto>;
export type LogisticsEventResult = Readonly<LogisticsEventResultResponseDto>;
export type LogisticsResource = 'FOOD' | 'HYDRATION' | 'FUEL' | 'WATER';

/** Lo que manda una pantalla (contrato 54): el tipo y sus campos; la cola pone `id` y `occurredAt`. */
export type LogisticsEventInput = Readonly<{ type: LogisticsEventType; logistics: LogisticsFields }>;

export const LOGISTICS_EVENT_TYPES = new Set<string>([
  'LOGISTICS_CHIEF_SET',
  'WATER_POINT_SET',
  'WATER_POINT_CLOSED',
  'TANKER_SET',
  'WATER_NEED_SET',
  'TANKER_CYCLE_MARKED',
  'SUPPLY_DELIVERED',
  'SUPPLY_RECEIVED',
  'STOCK_THRESHOLD_SET',
  'LOGISTICS_REQUESTED',
  'LOGISTICS_REQUEST_STATUS_SET',
  'FUEL_LOADED',
  'MATERIAL_REPORTED',
  'DONATION_CENTER_ACTIVATED',
  'DONATION_RECEIVED',
  'DONATION_DELIVERED',
  'DONATION_REMAINDER',
  'LOGISTICS_TASK_SAVED',
  'LOGISTICS_TASK_CLOSED',
  'LOGISTICS_TASK_MEMBER_SET',
]);

/** Quien envía un evento de logística: devuelve el id del evento, o `null` si no se pudo encolar. */
export type LogisticsSender = (event: LogisticsEventInput) => Promise<string | null>;

// ---------- Textos ----------

export const RESOURCES: readonly Readonly<{ resource: LogisticsResource; label: string; icon: string }>[] = [
  { resource: 'FOOD', label: 'Alimentación', icon: 'utensils' },
  { resource: 'HYDRATION', label: 'Hidratación', icon: 'cup-soda' },
  { resource: 'FUEL', label: 'Combustible', icon: 'fuel' },
  { resource: 'WATER', label: 'Agua para el fuego', icon: 'droplets' },
];

export const MANAGED_BY_LABELS: Record<LogisticsManagedBy, string> = {
  FIRE_DEPARTMENT: 'El cuerpo',
  MUNICIPALITY: 'Otra institución',
  MIXED: 'Mixto',
};

export const TANKER_STATES: Record<TankerState, Readonly<{ label: string; icon: string; tone: 'neutral' | 'info' | 'warning' | 'success' }>> = {
  IDLE: { label: 'Vacía', icon: 'circle-dashed', tone: 'neutral' },
  AT_POINT: { label: 'En el punto de carga', icon: 'map-pin', tone: 'warning' },
  LOADED: { label: 'Cargada', icon: 'droplets', tone: 'info' },
  DELIVERING: { label: 'Entregando', icon: 'truck', tone: 'success' },
};

/** El paso que sigue en la vuelta de una cisterna, con el texto del botón grande. */
export const NEXT_STEP: Record<TankerState, Readonly<{ step: TankerCycleStep; label: string; icon: string }>> = {
  IDLE: { step: 'AT_POINT', label: 'En el punto de carga', icon: 'map-pin' },
  AT_POINT: { step: 'LOADED', label: 'Cargado', icon: 'droplets' },
  LOADED: { step: 'DELIVERING', label: 'Entregando', icon: 'truck' },
  DELIVERING: { step: 'EMPTY', label: 'Descargado', icon: 'circle-check' },
};

export const STEP_LABELS: Record<TankerCycleStep, string> = {
  AT_POINT: 'En el punto de carga',
  LOADED: 'Cargado',
  DELIVERING: 'Entregando',
  EMPTY: 'Descargado',
};

export const REQUEST_KINDS: readonly Readonly<{ kind: LogisticsRequestKind; label: string; icon: string }>[] = [
  { kind: 'HYDRATION', label: 'Agua para beber', icon: 'cup-soda' },
  { kind: 'FOOD', label: 'Comida', icon: 'utensils' },
  { kind: 'WATER', label: 'Agua para el fuego', icon: 'droplets' },
  { kind: 'FUEL', label: 'Combustible', icon: 'fuel' },
  { kind: 'MATERIAL', label: 'Material', icon: 'package' },
  { kind: 'OTHER', label: 'Otro', icon: 'pencil' },
];
export const REQUEST_KIND_LABELS = Object.fromEntries(REQUEST_KINDS.map((item) => [item.kind, item.label])) as Record<LogisticsRequestKind, string>;

export const REQUEST_STATUS: Record<LogisticsRequestStatus, Readonly<{ label: string; icon: string; tone: 'neutral' | 'info' | 'warning' | 'success' }>> = {
  PENDING: { label: 'Pedido', icon: 'clock', tone: 'warning' },
  IN_TRANSIT: { label: 'En camino', icon: 'truck', tone: 'info' },
  CALLED: { label: 'Llamado a la institución', icon: 'phone', tone: 'info' },
  DELIVERED: { label: 'Entregado', icon: 'circle-check', tone: 'success' },
  CANCELLED: { label: 'Anulado', icon: 'x', tone: 'neutral' },
};

export const TASK_KINDS: readonly Readonly<{ kind: LogisticsTaskKind; label: string; icon: string }>[] = [
  { kind: 'KITCHEN', label: 'Cocina', icon: 'utensils' },
  { kind: 'COLLECTION', label: 'Acopio', icon: 'package' },
  { kind: 'DELIVERIES', label: 'Registro de entregas', icon: 'clipboard-check' },
  { kind: 'TANKER_DRIVER', label: 'Conducir cisterna', icon: 'truck' },
  { kind: 'FUEL', label: 'Combustible', icon: 'fuel' },
  { kind: 'OTHER', label: 'Otra', icon: 'pencil' },
];
export const TASK_KIND_LABELS = Object.fromEntries(TASK_KINDS.map((item) => [item.kind, item.label])) as Record<LogisticsTaskKind, string>;

export const SUPPLY_SOURCES: readonly Readonly<{ source: SupplySource; label: string }>[] = [
  { source: 'FIRE_DEPARTMENT', label: 'El cuerpo' },
  { source: 'MUNICIPALITY', label: 'Municipio u otra institución' },
  { source: 'DONATION', label: 'Donación' },
  { source: 'OTHER', label: 'Otro' },
];
export const SUPPLY_SOURCE_LABELS = Object.fromEntries(SUPPLY_SOURCES.map((item) => [item.source, item.label])) as Record<SupplySource, string>;

export const FUEL_SOURCES: readonly Readonly<{ source: FuelSource; label: string }>[] = [
  { source: 'FIRE_DEPARTMENT', label: 'El cuerpo' },
  { source: 'MUNICIPALITY', label: 'Municipio u otra institución' },
  { source: 'AGREEMENT_STATION', label: 'Estación con convenio' },
  { source: 'DONATION', label: 'Donación' },
];
export const FUEL_SOURCE_LABELS = Object.fromEntries(FUEL_SOURCES.map((item) => [item.source, item.label])) as Record<FuelSource, string>;

export const FUEL_TYPES: readonly Readonly<{ type: FuelType; label: string }>[] = [
  { type: 'DIESEL', label: 'Diésel' },
  { type: 'GASOLINE', label: 'Gasolina' },
  { type: 'MIX_2T', label: 'Mezcla 2T' },
];
export const FUEL_TYPE_LABELS = Object.fromEntries(FUEL_TYPES.map((item) => [item.type, item.label])) as Record<FuelType, string>;

export const MATERIAL_REASONS: readonly Readonly<{ reason: MaterialReportReason; label: string }>[] = [
  { reason: 'LOST', label: 'Perdido' },
  { reason: 'DAMAGED', label: 'Dañado' },
  { reason: 'CONTAMINATED', label: 'Contaminado' },
];
export const MATERIAL_REASON_LABELS = Object.fromEntries(MATERIAL_REASONS.map((item) => [item.reason, item.label])) as Record<MaterialReportReason, string>;

export const DONATION_CATEGORIES: readonly Readonly<{ category: DonationCategory; label: string; unit: string }>[] = [
  { category: 'WATER', label: 'Agua', unit: 'botellas' },
  { category: 'NON_PERISHABLE_FOOD', label: 'Alimentos no perecibles', unit: 'unidades' },
  { category: 'ISOTONIC_DRINKS', label: 'Bebidas isotónicas', unit: 'botellas' },
  { category: 'SUNSCREEN', label: 'Bloqueador', unit: 'unidades' },
  { category: 'EYE_DROPS', label: 'Colirio', unit: 'unidades' },
  { category: 'MASKS', label: 'Mascarillas', unit: 'unidades' },
  { category: 'OTHER', label: 'Otro', unit: 'unidades' },
];
export const DONATION_CATEGORY_LABELS = Object.fromEntries(DONATION_CATEGORIES.map((item) => [item.category, item.label])) as Record<DonationCategory, string>;

export const ALERT_ICONS: Record<LogisticsAlertKind, string> = {
  FOOD_OVERDUE: 'utensils',
  HYDRATION_OVERDUE: 'cup-soda',
  WATER_SHORTAGE: 'droplets',
  LOW_STOCK: 'package',
  LOW_FUEL_VEHICLE: 'fuel',
  TASK_UNFILLED: 'users',
};

/** «4 h 20 min», como el backend (`hoursText`). */
export function hoursText(minutes: number): string {
  const total = Math.max(0, Math.floor(minutes));
  const hours = Math.floor(total / 60);
  const rest = total % 60;
  if (hours === 0) return `${rest} min`;
  return rest ? `${hours} h ${rest} min` : `${hours} h`;
}

/** «12.000» */
export const litersText = (liters: number) => Math.round(liters).toLocaleString('es-CL');

export const pesosText = (amount: number) => `$${Math.round(amount).toLocaleString('es-CL')}`;

// ---------- Regla compartida (rules/logistics.ts del backend) ----------

/** Desde cuándo cuenta «sin comer» o «sin beber»: la última entrega, o la llegada si nunca recibió. */
export function supplySince(arrivedAt: string, lastAt: string | null): number {
  const arrived = Date.parse(arrivedAt);
  const last = lastAt ? Date.parse(lastAt) : NaN;
  return !Number.isNaN(last) && last > arrived ? last : arrived;
}

export function supplyMinutes(arrivedAt: string, lastAt: string | null, now: number): number {
  return Math.max(0, Math.floor((now - supplySince(arrivedAt, lastAt)) / 60_000));
}

export type LiveSupply = Readonly<{ foodMinutes: number; hydrationMinutes: number; foodOverdue: boolean; hydrationOverdue: boolean }>;

/** Las horas sin comer ni beber de un equipo con el reloj de la pantalla (la lectura trae las de su hora). */
export function liveSupply(unit: Pick<SupplyUnit, 'since' | 'lastFoodAt' | 'lastHydrationAt'>, settings: Pick<LogisticsSettings, 'foodAlertHours' | 'hydrationAlertHours'>, now: number): LiveSupply {
  const foodMinutes = supplyMinutes(unit.since, unit.lastFoodAt, now);
  const hydrationMinutes = supplyMinutes(unit.since, unit.lastHydrationAt, now);
  return { foodMinutes, hydrationMinutes, foodOverdue: foodMinutes >= settings.foodAlertHours * 60, hydrationOverdue: hydrationMinutes >= settings.hydrationAlertHours * 60 };
}

/** «Comió hace 3 h · bebió hace 40 min» (o «sin comer desde que llegó»). */
export function supplyText(unit: Pick<SupplyUnit, 'lastFoodAt' | 'lastHydrationAt'>, live: LiveSupply): string {
  const food = unit.lastFoodAt ? `Comió hace ${hoursText(live.foodMinutes)}` : `Sin comer desde que llegó (${hoursText(live.foodMinutes)})`;
  const drink = unit.lastHydrationAt ? `bebió hace ${hoursText(live.hydrationMinutes)}` : `sin beber desde que llegó (${hoursText(live.hydrationMinutes)})`;
  return `${food} · ${drink}`;
}

/** El recurso que gestiona otra institución: el panel solo registra lo que llega. */
export function managedExternally(settings: LogisticsSettings, resource: LogisticsResource): boolean {
  return settings.resources[resource].managedBy === 'MUNICIPALITY';
}

export function institutionText(settings: ResourceSettings): string {
  if (settings.managedBy === 'FIRE_DEPARTMENT') return 'El cuerpo';
  const name = settings.institutionName ?? 'Otra institución';
  return settings.managedBy === 'MIXED' ? `Mixto · el cuerpo y ${name}` : name;
}

/** El recurso de un pedido, para saber si lo gestiona el cuerpo. */
export function resourceOfRequest(kind: LogisticsRequestKind): LogisticsResource | null {
  return kind === 'FOOD' ? 'FOOD' : kind === 'HYDRATION' ? 'HYDRATION' : kind === 'FUEL' ? 'FUEL' : kind === 'WATER' ? 'WATER' : null;
}

export const isOpenRequest = (request: LogisticsRequest) => request.status !== 'DELIVERED' && request.status !== 'CANCELLED';

// ---------- Errores ----------

export const LOGISTICS_REJECTION_LABELS: Record<string, string> = {
  NOT_LOGISTICS: 'No tienes permiso para la logística de esta emergencia.',
  NOT_COMMANDER: 'Solo quien está a cargo puede hacerlo.',
  NOT_COMMAND_POST: 'Solo el puesto de mando puede hacerlo.',
  NOT_CONFIRMED: 'El mando todavía no confirma tu unidad.',
  LOGISTICS_MANAGED_EXTERNALLY: 'Este recurso lo gestiona otra institución. Aquí solo se registra lo que llega.',
  WATER_POINT_NOT_FOUND: 'Ese punto de carga ya no está activo.',
  NOT_A_TANKER: 'Ese carro no está marcado como cisterna.',
  NOT_ENOUGH_STOCK: 'No queda suficiente en el stock.',
  QR_NOT_IN_INCIDENT: 'Ese QR no es de una unidad de esta emergencia.',
  UNIT_NOT_IN_INCIDENT: 'Esa unidad ya no está en la emergencia.',
  EXTERNAL_UNIT_NOT_FOUND: 'Esa unidad externa ya no está.',
  SECTOR_NOT_FOUND: 'Ese sector ya no existe.',
  REQUEST_NOT_FOUND: 'Ese pedido ya no existe.',
  TASK_NOT_FOUND: 'Esa tarea ya no existe.',
  DONATION_CENTER_NOT_FOUND: 'Ese centro de acopio ya no está activo.',
  INVALID_LOGISTICS_FIELDS: 'Faltan datos o hay uno inválido.',
  INCIDENT_CLOSED: 'La emergencia está cerrada.',
  ID_CONFLICT: 'Se envió dos veces con datos distintos.',
  INVALID_OCCURRED_AT: 'La hora del equipo está mal.',
};

export const LOGISTICS_WARNING_LABELS: Record<LogisticsWarning, string> = {
  OUT_OF_ORDER: 'Llegó después de otro registro más nuevo: se ordenó por la hora.',
  TANKER_CYCLE_OUT_OF_ORDER: 'La vuelta de la cisterna se marcó fuera de orden. Se guardó igual.',
  TANKER_WITHOUT_CAPACITY: 'La cisterna no tiene capacidad: sus litros no se cuentan.',
  STOCK_BELOW_ZERO: 'El inventario quedó bajo cero. Revisa el stock.',
};

/** Las rutas con respuesta propia (tareas del voluntario, centros de acopio, tesorería). */
export function logisticsErrorText(error: unknown, fallback = 'No se pudo guardar. Intenta de nuevo.'): string {
  if (!(error instanceof HttpErrorResponse)) return fallback;
  if (error.status === 0) return 'No hay conexión. Intenta de nuevo cuando vuelva la señal.';
  const { code, details } = readApiError(error);
  switch (code) {
    case 'TASK_FULL':
      return 'La tarea ya está cubierta.';
    case 'ALREADY_IN_TASK':
      return 'Ya estás en otra tarea de logística.';
    case 'ALREADY_IN_FIELD':
      return 'Estás en terreno. Las tareas de logística son para quienes no van al fuego.';
    case 'TASK_REQUIREMENT_MISSING': {
      const requirement = (details as { requirement?: string } | undefined)?.requirement;
      return requirement ? `Esta tarea pide ${requirement}.` : 'No cumples el requisito de esta tarea.';
    }
    case 'EXPENSE_ALREADY_DECIDED':
      return 'Ese gasto ya se registró.';
    case 'STALE_UPDATE':
    case 'VERSION_CONFLICT':
      return 'Otra persona cambió esto. Se cargó la última versión.';
    case 'INCIDENT_CLOSED':
      return 'La emergencia está cerrada.';
    default:
      return (code && LOGISTICS_REJECTION_LABELS[code]) ?? fallback;
  }
}

// ---------- Lo pendiente encima de la lectura ----------

export type PendingLogisticsEvent = Readonly<{ id: string; occurredAt: string; event: LogisticsEventInput }>;

const STATE_AFTER: Record<TankerCycleStep, TankerState> = { AT_POINT: 'AT_POINT', LOADED: 'LOADED', DELIVERING: 'DELIVERING', EMPTY: 'IDLE' };

/** La cisterna de un evento de vuelta (por su carro o su unidad externa). */
const sameTanker = (tanker: Pick<Tanker, 'dispatchId' | 'externalUnitId'>, fields: LogisticsFields) =>
  (!!fields.dispatchId && tanker.dispatchId === fields.dispatchId) || (!!fields.externalUnitId && tanker.externalUnitId === fields.externalUnitId);

/**
 * Lo marcado en este equipo que la lectura todavía no trae: la vuelta de la cisterna, los pedidos y su estado, y las
 * entregas (que reinician «sin comer» y «sin beber»). El resto aparece con la lectura siguiente (llega en segundos).
 */
export function applyPendingLogistics(logistics: Logistics, pending: readonly PendingLogisticsEvent[], author: string | null): Logistics {
  if (!pending.length) return logistics;
  let water = logistics.water;
  let requests = [...logistics.requests];
  let units = [...logistics.supply.units];
  let deliveries = [...logistics.supply.deliveries];
  for (const { id, occurredAt: at, event } of [...pending].sort((a, b) => a.occurredAt.localeCompare(b.occurredAt))) {
    const fields = event.logistics;
    switch (event.type) {
      case 'TANKER_CYCLE_MARKED': {
        const step = fields.step;
        if (!step) break;
        water = {
          ...water,
          tankers: water.tankers.map((tanker) =>
            sameTanker(tanker, fields) ? { ...tanker, state: STATE_AFTER[step], since: at, pointId: step === 'AT_POINT' ? (fields.pointId ?? tanker.pointId) : tanker.pointId, sectorId: fields.sectorId ?? tanker.sectorId, cycles: tanker.cycles + (step === 'EMPTY' ? 1 : 0) } : tanker,
          ),
        };
        break;
      }
      case 'LOGISTICS_REQUESTED': {
        if (requests.some((request) => request.id === id)) break;
        const target = fields.target ?? {};
        const unit = units.find((item) => (target.dispatchId && item.dispatchId === target.dispatchId) || (target.externalUnitId && item.externalUnitId === target.externalUnitId));
        requests = [
          {
            id,
            kind: (fields.kind ?? 'OTHER') as LogisticsRequestKind,
            quantity: fields.quantity ?? null,
            note: fields.note ?? null,
            status: 'PENDING',
            requestedAt: at,
            updatedAt: at,
            requestedBy: 'OFFICER',
            requestedByName: author,
            label: unit?.label ?? (target.sectorId ? 'Sector' : (target.people ?? 'Puesto de mando')),
            targetKind: target.externalUnitId ? 'EXTERNAL_UNIT' : target.dispatchId ? 'DISPATCH' : target.sectorId ? 'SECTOR' : 'PEOPLE',
            dispatchId: target.dispatchId ?? null,
            externalUnitId: target.externalUnitId ?? null,
            sectorId: target.sectorId ?? null,
            people: target.people ?? null,
            institution: null,
          },
          ...requests,
        ];
        break;
      }
      case 'LOGISTICS_REQUEST_STATUS_SET':
        requests = requests.map((request) => (request.id === fields.requestId && fields.status ? { ...request, status: fields.status, updatedAt: at } : request));
        break;
      case 'SUPPLY_DELIVERED': {
        if (deliveries.some((delivery) => delivery.id === id)) break;
        const target = fields.target ?? {};
        const kinds = fields.kinds ?? [];
        const hits = (unit: SupplyUnit) =>
          (!!target.dispatchId && unit.dispatchId === target.dispatchId) || (!!target.externalUnitId && unit.externalUnitId === target.externalUnitId) || (!!target.sectorId && unit.sectorId === target.sectorId);
        units = units.map((unit) => (hits(unit) ? { ...unit, lastFoodAt: kinds.includes('FOOD') ? at : unit.lastFoodAt, lastHydrationAt: kinds.includes('HYDRATION') ? at : unit.lastHydrationAt } : unit));
        const label = units.find(hits)?.label ?? (target.qr ? 'Leído con QR' : (target.people ?? 'Personas'));
        deliveries = [
          { id, kinds, portions: fields.portions ?? 0, occurredAt: at, label, source: (fields.source ?? 'FIRE_DEPARTMENT') as SupplySource, sourceName: fields.sourceName ?? null, fromStock: !!fields.fromStock, requestId: fields.requestId ?? null, recordedBy: author, targetKind: 'PEOPLE', dispatchId: target.dispatchId ?? null, externalUnitId: target.externalUnitId ?? null, sectorId: target.sectorId ?? null, people: target.people ?? null },
          ...deliveries,
        ];
        break;
      }
      default:
        break;
    }
  }
  return { ...logistics, water, requests, supply: { ...logistics.supply, units, deliveries } };
}

// ---------- Entradas del panel desde lo que ya tiene cada pantalla ----------

type DispatchLike = Readonly<{ id: string; vehicleId: string; vehicleCode: string; vehicleStatus?: string | null }>;

/**
 * Los carros de la emergencia (para cargas de combustible, cisternas y material): también los que ya volvieron, porque
 * la carga o la pérdida se registra después. Primero los que siguen en la emergencia; uno por carro.
 */
export function logisticsVehicles(dispatches: readonly DispatchLike[] | null | undefined): readonly Readonly<{ dispatchId: string; vehicleId: string; label: string }>[] {
  const seen = new Set<string>();
  return [...(dispatches ?? [])]
    .sort((a, b) => Number(a.vehicleStatus === 'IN_STATION') - Number(b.vehicleStatus === 'IN_STATION'))
    .filter((dispatch) => !seen.has(dispatch.vehicleId) && !!seen.add(dispatch.vehicleId))
    .map((dispatch) => ({ dispatchId: dispatch.id, vehicleId: dispatch.vehicleId, label: dispatch.vehicleStatus === 'IN_STATION' ? `${dispatch.vehicleCode} (volvió)` : dispatch.vehicleCode }));
}

/** Los sectores abiertos de la fuerza de tarea (contrato 53), con su código. */
export function logisticsSectors(sectors: readonly Readonly<{ id: string; code: string | null; name: string; status: string }>[] | null | undefined): readonly Readonly<{ id: string; label: string }>[] {
  return (sectors ?? []).filter((sector) => sector.status !== 'CLOSED').map((sector) => ({ id: sector.id, label: sector.code ? `Sector ${sector.code} · ${sector.name}` : sector.name }));
}

/** Los voluntarios en terreno que se pueden nombrar jefe de logística. */
export function logisticsPeople(people: readonly Readonly<{ firefighterId: string | null; name: string }>[] | null | undefined): readonly Readonly<{ firefighterId: string; name: string }>[] {
  return (people ?? []).filter((person): person is Readonly<{ firefighterId: string; name: string }> => !!person.firefighterId).map(({ firefighterId, name }) => ({ firefighterId, name }));
}
