import { ChipVariant } from 'src/ui';
import {
  CompanyEquipmentResponseDto,
  EquipmentCellStatus as EquipmentCellStatusEnum,
  EquipmentInspectionResult as EquipmentInspectionResultEnum,
  EquipmentInspectionStatus as EquipmentInspectionStatusEnum,
  EquipmentItemResponseDto,
  EquipmentLocation as EquipmentLocationEnum,
  EquipmentMovementViewResponseDto,
  EquipmentPersonQuantityResponseDto,
  EquipmentReceiptKind as EquipmentReceiptKindEnum,
  EquipmentReceiptResponseDto,
  EquipmentReceiptSummaryResponseDto,
  EquipmentReportKind as EquipmentReportKindEnum,
  EquipmentReportResolution as EquipmentReportResolutionEnum,
  EquipmentReportResponseDto,
  EquipmentRetireReason as EquipmentRetireReasonEnum,
  EquipmentSettingsResponseDto,
  EquipmentSizeSetResponseDto,
  EquipmentStockPlaceResponseDto,
  EquipmentUnitDetailResponseDto,
  EquipmentUnitResponseDto,
  InventoryMovementKind as InventoryMovementKindEnum,
  PersonEquipmentResponseDto,
} from 'src/app/core/api/operations/models';

export { dayText } from 'src/app/shared/courses/courses';

/** Inventario y prendas de cargo (contrato 50). Nombres del front sobre los tipos generados. */
export type PersonEquipment = Readonly<PersonEquipmentResponseDto>;
export type EquipmentUnit = Readonly<EquipmentUnitResponseDto>;
export type EquipmentUnitDetail = Readonly<EquipmentUnitDetailResponseDto>;
export type EquipmentQuantity = Readonly<EquipmentPersonQuantityResponseDto>;
export type ReceiptSummary = Readonly<EquipmentReceiptSummaryResponseDto>;
export type Receipt = Readonly<EquipmentReceiptResponseDto>;
export type CompanyEquipment = Readonly<CompanyEquipmentResponseDto>;
export type StockPlace = Readonly<EquipmentStockPlaceResponseDto>;
export type EquipmentReport = Readonly<EquipmentReportResponseDto>;
export type EquipmentMovement = Readonly<EquipmentMovementViewResponseDto>;
export type CatalogItem = Readonly<EquipmentItemResponseDto>;
export type SizeSet = Readonly<EquipmentSizeSetResponseDto>;
export type EquipmentSettings = Readonly<EquipmentSettingsResponseDto>;
export type CellStatus = `${EquipmentCellStatusEnum}`;
export type InspectionStatus = `${EquipmentInspectionStatusEnum}`;
export type InspectionResult = `${EquipmentInspectionResultEnum}`;
export type UnitLocation = `${EquipmentLocationEnum}`;
export type ReceiptKind = `${EquipmentReceiptKindEnum}`;
export type ReportKind = `${EquipmentReportKindEnum}`;
export type ReportResolution = `${EquipmentReportResolutionEnum}`;
export type RetireReason = `${EquipmentRetireReasonEnum}`;
export type MovementKind = `${InventoryMovementKindEnum}`;

type Tag = Readonly<{ label: string; icon: string; tone: ChipVariant }>;

/** El estado de una pieza o de una celda de la tabla: siempre con texto e ícono. */
export const EQUIPMENT_STATUS_TAG: Record<CellStatus, Tag> = {
  VALID: { label: 'Vigente', icon: 'circle-check', tone: 'success' },
  EXPIRING: { label: 'Por vencer', icon: 'hourglass', tone: 'warning' },
  EXPIRED: { label: 'Vencida', icon: 'triangle-alert', tone: 'critical' },
  NO_EXPIRY: { label: 'Sin vencimiento', icon: 'circle-check', tone: 'success' },
  MISSING: { label: 'Falta', icon: 'circle-alert', tone: 'critical' },
  NOT_ASSIGNED: { label: '—', icon: 'minus', tone: 'neutral' },
};

export const INSPECTION_TAG: Record<InspectionStatus, Tag> = {
  OK: { label: 'Inspección al día', icon: 'clipboard-check', tone: 'success' },
  DUE_SOON: { label: 'Inspección pronto', icon: 'clock', tone: 'info' },
  OVERDUE: { label: 'Inspección atrasada', icon: 'triangle-alert', tone: 'warning' },
  NOT_REQUIRED: { label: 'Sin inspección', icon: 'minus', tone: 'neutral' },
};

export const LOCATION_LABEL: Record<UnitLocation, string> = {
  STATION: 'En bodega',
  VEHICLE: 'En un carro',
  FIREFIGHTER: 'Asignada',
  REPAIR: 'En reparación',
  RETIRED: 'De baja',
};

export const RECEIPT_KIND_LABEL: Record<ReceiptKind, string> = {
  DELIVERY: 'Entrega',
  RETURN: 'Devolución',
  EXCHANGE: 'Cambio',
};

export const REPORT_KINDS: readonly { value: ReportKind; label: string; hint: string }[] = [
  { value: 'DAMAGED', label: 'Está dañada', hint: 'Rota, gastada o no protege como debe.' },
  { value: 'CONTAMINATED', label: 'Está contaminada', hint: 'Humo, hollín, fluidos o químicos: necesita lavado especial.' },
  { value: 'DOES_NOT_FIT', label: 'No me queda', hint: 'Necesitas otra talla.' },
  { value: 'LOST', label: 'La perdí', hint: 'No la encuentras.' },
  { value: 'OTHER', label: 'Otro problema', hint: 'Cuéntalo en la nota.' },
];
export const REPORT_KIND_LABEL = Object.fromEntries(REPORT_KINDS.map((k) => [k.value, k.label])) as Record<ReportKind, string>;

export const RESOLUTIONS: readonly { value: ReportResolution; label: string }[] = [
  { value: 'EXCHANGED', label: 'Se cambió' },
  { value: 'REPAIRED', label: 'Se reparó' },
  { value: 'RETIRED', label: 'Se dio de baja' },
  { value: 'NO_ACTION', label: 'No hizo falta' },
];
export const RESOLUTION_LABEL = Object.fromEntries(RESOLUTIONS.map((r) => [r.value, r.label])) as Record<ReportResolution, string>;

export const RETIRE_REASONS: readonly { value: RetireReason; label: string }[] = [
  { value: 'EXPIRED', label: 'Vencida' },
  { value: 'DAMAGED', label: 'Dañada' },
  { value: 'CONTAMINATED', label: 'Contaminada' },
  { value: 'LOST', label: 'Perdida' },
  { value: 'OTHER', label: 'Otro motivo' },
];
export const RETIRE_REASON_LABEL = Object.fromEntries(RETIRE_REASONS.map((r) => [r.value, r.label])) as Record<RetireReason, string>;

export const INSPECTION_RESULT_LABEL: Record<InspectionResult, string> = {
  PASS: 'Apta',
  REPAIR: 'A reparación',
  RETIRE: 'De baja',
};

export const MOVEMENT_LABEL: Record<MovementKind, string> = {
  RECEIVE: 'Ingreso',
  DELIVER: 'Entrega',
  RETURN: 'Devolución',
  TRANSFER: 'Traspaso',
  REPAIR_OUT: 'A reparación',
  REPAIR_BACK: 'Vuelve de reparación',
  RETIRE: 'Baja',
  ADJUST: 'Ajuste',
};

/** «13 dic 2026» con hora: «13 dic 2026, 14:05». */
export function dateTimeText(iso: string | null | undefined): string {
  if (!iso) return '';
  return new Date(iso).toLocaleString('es-CL', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false });
}

/** «Vence en 40 días», «Vence hoy», «Vencida hace 3 meses», «Vence el 13 dic 2030» o «Sin vencimiento». */
export function unitExpiryText(u: Pick<EquipmentUnit, 'status' | 'daysToExpire' | 'expiresOn'>): string {
  if (u.status === 'NO_EXPIRY' || !u.expiresOn) return 'Sin vencimiento';
  const days = u.daysToExpire ?? 0;
  if (days > 0) return days > 90 ? `Vence el ${dayLong(u.expiresOn)}` : `Vence en ${days} ${days === 1 ? 'día' : 'días'}`;
  if (days === 0) return 'Vence hoy';
  const ago = -days;
  if (ago < 60) return `Vencida hace ${ago} ${ago === 1 ? 'día' : 'días'}`;
  const months = Math.round(ago / 30);
  return `Vencida hace ${months} ${months === 1 ? 'mes' : 'meses'}`;
}

/** «Próxima inspección: 13 dic 2026», o nada si no se inspecciona. */
export function inspectionText(u: Pick<EquipmentUnit, 'inspection' | 'nextInspectionOn'>): string {
  if (u.inspection === 'NOT_REQUIRED' || !u.nextInspectionOn) return '';
  return u.inspection === 'OVERDUE' ? `Inspección atrasada desde el ${dayLong(u.nextInspectionOn)}` : `Próxima inspección: ${dayLong(u.nextInspectionOn)}`;
}

/** «Talla L · N° CH-0042 · MSA» */
export function unitDetailText(u: Pick<EquipmentUnit, 'size' | 'serial' | 'brand' | 'model'>): string {
  return [u.size ? `Talla ${u.size}` : null, `N° ${u.serial}`, [u.brand, u.model].filter(Boolean).join(' ') || null].filter(Boolean).join(' · ');
}

/** Dónde está una pieza: «En bodega · Cuartel 1ª», «Asignada · Juan Pérez», «De baja (dañada)». */
export function placeText(u: Pick<EquipmentUnit, 'location' | 'place' | 'retireReason'>): string {
  if (u.location === 'RETIRED') return `De baja${u.retireReason ? ` (${RETIRE_REASON_LABEL[u.retireReason].toLowerCase()})` : ''}`;
  return [LOCATION_LABEL[u.location], u.place?.name].filter(Boolean).join(' · ');
}

function dayLong(date: string): string {
  const [y, m, d] = date.slice(0, 10).split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('es-CL', { day: 'numeric', month: 'short', year: 'numeric' });
}

/** «1 par», «2 pares», «3 unidades», «2 juegos». */
export function quantityText(quantity: number, unit: string): string {
  if (quantity === 1 || !unit) return `${quantity} ${unit}`.trim();
  const plural = /[aeiouáéó]$/i.test(unit) ? `${unit}s` : /s$/i.test(unit) ? unit : `${unit}es`;
  return `${quantity} ${plural}`;
}

/** Hoy en la hora local del equipo (`YYYY-MM-DD`). */
export function todayIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

export const EQUIPMENT_PHOTO_TYPES: readonly string[] = ['image/jpeg', 'image/png', 'image/webp'];
export const EQUIPMENT_PHOTO_MAX = 10 * 1024 * 1024;

/** Errores del contrato 50 en lenguaje humano. */
export function equipmentErrorText(code: string | null | undefined, status: number, details?: Readonly<Record<string, unknown>> | null): string {
  switch (code) {
    case 'UNIT_NOT_AVAILABLE':
      return 'Esa pieza ya no está en la bodega. Recarga y elige otra.';
    case 'NOT_ENOUGH_STOCK':
      return typeof details?.['available'] === 'number' ? `No alcanza: quedan ${details['available']}.` : 'No hay suficiente en ese lugar.';
    case 'ITEM_ARCHIVED':
      return 'Ese elemento está archivado en el catálogo.';
    case 'SERIAL_DUPLICATE':
      return 'Ese N° de serie ya está registrado en ese elemento.';
    case 'ITEM_TRACKED_BY_UNIT':
      return 'Ese elemento va por pieza: muévelo con un traspaso.';
    case 'ITEM_IN_USE':
      return 'No se puede cambiar el control: hay piezas o stock de ese elemento.';
    case 'RECEIPT_ALREADY_SIGNED':
      return 'Esa acta ya está firmada.';
    case 'INVALID_PIN':
      return typeof details?.['remainingAttempts'] === 'number' ? `PIN incorrecto. Quedan ${details['remainingAttempts']} intentos.` : 'PIN incorrecto.';
    case 'PIN_LOCKED':
      return 'PIN bloqueado por intentos fallidos. Espera unos minutos.';
    case 'PIN_NOT_SET':
      return 'No tiene PIN de marcaje. Queda por firmar: puede firmar después desde «Mi equipo».';
    case 'FILE_TOO_LARGE':
      return 'La foto pesa más de 10 MB.';
    case 'FILE_TYPE_NOT_ALLOWED':
      return 'Solo fotos JPEG, PNG o WEBP.';
    case 'STALE_UPDATE':
      return 'Otra persona hizo cambios. Se cargó lo último.';
    case 'IMPORT_HAS_ERRORS':
      return 'La planilla tiene errores. No se guardó nada.';
    case 'FIREFIGHTER_NOT_LINKED':
      return 'Tu cuenta no está ligada a un voluntario. Pídelo a tu compañía.';
    case 'DUPLICATE_VALUE':
      return 'Ya hay uno con ese nombre.';
    case 'PERMISSION_DENIED':
    case 'FORBIDDEN':
      return 'No tienes permiso para el equipo de esa compañía.';
    case 'VALIDATION_ERROR':
      return 'Revisa los datos: falta un campo, la talla no es del juego o las fechas están al revés.';
  }
  if (status === 0) return 'No hay conexión. Vuelve a intentarlo al recuperarla.';
  if (status === 403) return 'No tienes permiso para hacer esto.';
  if (status === 404) return 'No encontramos esa pieza o acta.';
  return 'No se pudo guardar. Vuelve a intentarlo.';
}
