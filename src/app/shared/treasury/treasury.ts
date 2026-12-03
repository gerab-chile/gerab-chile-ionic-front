import { ChipVariant } from 'src/ui';
import {
  DuesMonthStatus as DuesMonthStatusEnum,
  DuesPaymentResponseDto,
  DuesPaymentStatus as DuesPaymentStatusEnum,
  DuesRowResponseDto,
  DuesTableResponseDto,
  FirefighterDuesResponseDto,
  FundDetailResponseDto,
  FundReportResponseDto,
  FundReportStatus as FundReportStatusEnum,
  FundResponseDto,
  FundSource as FundSourceEnum,
  TreasuryAccountKind as TreasuryAccountKindEnum,
  TreasuryAccountResponseDto,
  TreasuryCategoryResponseDto,
  TreasuryDocumentKind as TreasuryDocumentKindEnum,
  TreasuryMonthStateResponseDto,
  TreasuryMonthSummaryResponseDto,
  TreasuryMovementResponseDto,
  TreasuryOverviewRowResponseDto,
  TreasuryRefResponseDto,
  TreasurySettingsResponseDto,
  TreasurySummaryResponseDto,
} from 'src/app/core/api/operations/models';

export { dayText } from 'src/app/shared/courses/courses';
export { dateTimeText, todayIso } from 'src/app/shared/equipment/equipment';

/** Tesorería y rendiciones (contrato 51). Nombres del front sobre los tipos generados. */
export type Treasury = Readonly<TreasuryRefResponseDto>;
export type TreasurySummary = Readonly<TreasurySummaryResponseDto>;
export type TreasuryAccount = Readonly<TreasuryAccountResponseDto>;
export type TreasuryCategory = Readonly<TreasuryCategoryResponseDto>;
export type Movement = Readonly<TreasuryMovementResponseDto>;
export type PersonDues = Readonly<FirefighterDuesResponseDto>;
export type DuesPayment = Readonly<DuesPaymentResponseDto>;
export type DuesTable = Readonly<DuesTableResponseDto>;
export type DuesRow = Readonly<DuesRowResponseDto>;
export type Fund = Readonly<FundResponseDto>;
export type FundDetail = Readonly<FundDetailResponseDto>;
export type FundReport = Readonly<FundReportResponseDto>;
export type MonthState = Readonly<TreasuryMonthStateResponseDto>;
export type MonthSummary = Readonly<TreasuryMonthSummaryResponseDto>;
export type TreasuryOverviewRow = Readonly<TreasuryOverviewRowResponseDto>;
export type TreasurySettings = Readonly<TreasurySettingsResponseDto>;
export type DuesMonthStatus = `${DuesMonthStatusEnum}`;
export type DuesPaymentStatus = `${DuesPaymentStatusEnum}`;
export type FundSource = `${FundSourceEnum}`;
export type FundReportStatus = `${FundReportStatusEnum}`;
export type AccountKind = `${TreasuryAccountKindEnum}`;
export type DocumentKind = `${TreasuryDocumentKindEnum}`;

type Tag = Readonly<{ label: string; icon: string; tone: ChipVariant }>;

/** «$15.000», «−$3.500». Pesos enteros. */
export function money(amount: number | null | undefined): string {
  const value = Math.round(amount ?? 0);
  const text = `$${Math.abs(value).toLocaleString('es-CL', { maximumFractionDigits: 0 })}`;
  return value < 0 ? `−${text}` : text;
}

/** Lo que se escribe en un campo de monto («15.000», «$ 15000») a pesos enteros; `null` si no es un número válido. */
export function parseMoney(text: string): number | null {
  const digits = text.replace(/[^\d]/g, '');
  return digits ? Number(digits) : null;
}

/** «oct 2026». */
export function monthText(month: string): string {
  const [y, m] = month.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString('es-CL', { month: 'short', year: 'numeric' });
}

/** «octubre de 2026». */
export function monthLong(month: string): string {
  const [y, m] = month.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString('es-CL', { month: 'long', year: 'numeric' });
}

/** Este mes, `YYYY-MM`. */
export function thisMonth(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

export const DUES_MONTH_TAG: Record<DuesMonthStatus, Tag> = {
  PAID: { label: 'Pagado', icon: 'circle-check', tone: 'success' },
  PENDING: { label: 'Pendiente', icon: 'circle-alert', tone: 'critical' },
  TO_CONFIRM: { label: 'Por confirmar', icon: 'hourglass', tone: 'info' },
  EXEMPT: { label: 'Eximido', icon: 'minus', tone: 'neutral' },
};

export const PAYMENT_TAG: Record<DuesPaymentStatus, Tag> = {
  TO_CONFIRM: { label: 'Por confirmar', icon: 'hourglass', tone: 'info' },
  CONFIRMED: { label: 'Confirmado', icon: 'circle-check', tone: 'success' },
  REJECTED: { label: 'Rechazado', icon: 'x', tone: 'critical' },
  VOIDED: { label: 'Anulado', icon: 'ban', tone: 'neutral' },
  WITHDRAWN: { label: 'Retirado', icon: 'undo-2', tone: 'neutral' },
};

export const REPORT_STATUS_TAG: Record<FundReportStatus, Tag> = {
  DRAFT: { label: 'Borrador', icon: 'pencil', tone: 'neutral' },
  SUBMITTED: { label: 'Presentada', icon: 'send', tone: 'info' },
  APPROVED: { label: 'Aprobada', icon: 'circle-check', tone: 'success' },
  OBSERVED: { label: 'Observada', icon: 'triangle-alert', tone: 'warning' },
  VOIDED: { label: 'Anulada', icon: 'ban', tone: 'neutral' },
};

export const FUND_SOURCES: readonly { value: FundSource; label: string }[] = [
  { value: 'MUNICIPALITY', label: 'Municipalidad' },
  { value: 'NATIONAL_BOARD', label: 'Junta Nacional' },
  { value: 'REGIONAL_GOVERNMENT', label: 'Gobierno regional' },
  { value: 'DONATION', label: 'Donación' },
  { value: 'OTHER', label: 'Otro' },
];
export const FUND_SOURCE_LABEL = Object.fromEntries(FUND_SOURCES.map((s) => [s.value, s.label])) as Record<FundSource, string>;

export const ACCOUNT_KINDS: readonly { value: AccountKind; label: string }[] = [
  { value: 'BANK', label: 'Cuenta de banco' },
  { value: 'CASH', label: 'Caja chica' },
  { value: 'OTHER', label: 'Otra' },
];
export const ACCOUNT_KIND_LABEL = Object.fromEntries(ACCOUNT_KINDS.map((k) => [k.value, k.label])) as Record<AccountKind, string>;

export const DOCUMENT_KINDS: readonly { value: DocumentKind; label: string }[] = [
  { value: 'RECEIPT', label: 'Boleta' },
  { value: 'INVOICE', label: 'Factura' },
  { value: 'TRANSFER', label: 'Transferencia' },
  { value: 'OTHER', label: 'Otro' },
];
export const DOCUMENT_KIND_LABEL = Object.fromEntries(DOCUMENT_KINDS.map((k) => [k.value, k.label])) as Record<DocumentKind, string>;

export const MEMBERSHIP_LABEL: Record<string, string> = { ACTIVE: 'Activos', HONORARY: 'Honorarios' };

/** «Boleta 1234», «Transferencia», o vacío. */
export function documentText(m: Pick<Movement, 'documentKind' | 'documentNumber'>): string {
  return [m.documentKind ? DOCUMENT_KIND_LABEL[m.documentKind] : null, m.documentNumber].filter(Boolean).join(' ');
}

export const TREASURY_FILE_TYPES: readonly string[] = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
export const TREASURY_FILE_MAX = 10 * 1024 * 1024;

/** Errores del contrato 51 en lenguaje humano. */
export function treasuryErrorText(code: string | null | undefined, status: number, details?: Readonly<Record<string, unknown>> | null): string {
  const amount = (key: string) => (typeof details?.[key] === 'number' ? money(details[key] as number) : null);
  switch (code) {
    case 'PERIOD_CLOSED':
      return typeof details?.['month'] === 'string' ? `${capitalize(monthLong(details['month']))} está cerrado.` : 'Ese mes está cerrado.';
    case 'INSUFFICIENT_FUNDS':
      return `La caja chica quedaría en negativo${typeof details?.['date'] === 'string' ? ` el ${details['date']}` : ''}.`;
    case 'FUND_OVERSPENT':
      return amount('available') ? `Supera lo recibido del fondo (quedan ${amount('available')}).` : 'Supera lo recibido del fondo.';
    case 'MOVEMENT_IN_OTHER_FUND':
      return 'Uno de esos gastos ya está imputado a otro fondo.';
    case 'MOVEMENT_ALREADY_VOIDED':
      return 'Ese movimiento ya está anulado.';
    case 'MOVEMENT_OWNED_BY_PAYMENT':
      return 'Ese ingreso es de un pago de cuotas: anula el pago en «Cuotas».';
    case 'PAYMENT_ALREADY_DECIDED':
      return 'Ese pago ya se revisó.';
    case 'PAYMENT_EXCEEDS_DEBT':
      return amount('maxAmount') ? `Es más de lo que debes este año (hasta ${amount('maxAmount')}).` : 'Es más de lo que debes este año.';
    case 'MONTH_ALREADY_PAID':
      return 'Uno de esos meses ya está pagado.';
    case 'MONTH_HAS_PENDING_PAYMENT':
      return 'Uno de esos meses tiene un pago por confirmar.';
    case 'MONTH_NOT_ENDED':
      return 'Solo se cierra un mes que ya terminó.';
    case 'MISSING_RECEIPTS':
      return 'Faltan comprobantes en algunos gastos. Complétalos y vuelve a generar.';
    case 'NOTHING_TO_REPORT':
      return 'No hay gastos nuevos para rendir en ese período.';
    case 'FUND_REPORT_STATUS':
      return 'La rendición ya cambió de estado. Se cargó lo último.';
    case 'FUND_REPORT_LOCKED':
      return 'Ese gasto está en una rendición presentada.';
    case 'ATTACHMENTS_TOO_LARGE':
      return 'Los comprobantes pesan más de 200 MB juntos.';
    case 'COMPANY_TREASURY_READ_ONLY':
      return 'Desde el cuerpo puedes ver esta tesorería, pero no cambiarla.';
    case 'FILE_TOO_LARGE':
      return 'El archivo pesa más de 10 MB.';
    case 'FILE_TYPE_NOT_ALLOWED':
      return 'Solo PDF, JPEG, PNG o WEBP.';
    case 'STALE_UPDATE':
      return 'Otra persona hizo cambios. Se cargó lo último.';
    case 'IMPORT_HAS_ERRORS':
      return 'La planilla tiene errores. No se guardó nada.';
    case 'FIREFIGHTER_NOT_LINKED':
      return 'Tu cuenta no está ligada a un voluntario. Pídelo a tu compañía.';
    case 'PERMISSION_DENIED':
    case 'FORBIDDEN':
      return 'No tienes permiso para esa tesorería.';
    case 'VALIDATION_ERROR':
      return 'Revisa los datos: el monto debe ser mayor que cero y la fecha no puede ser futura.';
  }
  if (status === 0) return 'No hay conexión. Vuelve a intentarlo al recuperarla.';
  if (status === 403) return 'No tienes permiso para hacer esto.';
  if (status === 404) return 'No encontramos ese registro.';
  return 'No se pudo guardar. Vuelve a intentarlo.';
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
