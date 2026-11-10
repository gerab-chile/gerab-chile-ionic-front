import { DocumentType, MaintenanceOrderWarningCode } from './fleet.models';

const DOCUMENT_LABELS: Record<DocumentType, string> = {
  TECHNICAL_INSPECTION: 'Revisión técnica',
  CIRCULATION_PERMIT: 'Permiso de circulación',
  INSURANCE: 'SOAP',
  OTHER: 'Documento',
};

export const DOCUMENT_TYPES: readonly Readonly<{ value: DocumentType; label: string }>[] = [
  { value: 'TECHNICAL_INSPECTION', label: 'Revisión técnica' },
  { value: 'CIRCULATION_PERMIT', label: 'Permiso de circulación' },
  { value: 'INSURANCE', label: 'SOAP' },
  { value: 'OTHER', label: 'Otro' },
];

/** `OTHER` lleva su propio nombre. */
export function documentLabel(document: Readonly<{ type: DocumentType; label: string | null }>): string {
  return document.type === 'OTHER' && document.label ? document.label : DOCUMENT_LABELS[document.type];
}

export const ORDER_WARNING_LABELS: Record<MaintenanceOrderWarningCode, string> = {
  VEHICLE_ON_INCIDENT: 'El carro estaba en una emergencia: quedó fuera de servicio y su salida sigue hasta el 6-10.',
  VEHICLE_ALREADY_OUT_OF_SERVICE: 'El carro ya estaba fuera de servicio.',
  VEHICLE_RETURNED_TO_SERVICE: 'El carro volvió al servicio.',
};

/** «14/11» de una fecha `YYYY-MM-DD` o ISO. */
export function shortDate(isoDate: string): string {
  const [, month, day] = isoDate.slice(0, 10).split('-');
  return `${day}/${month}`;
}

/** «14/11/2026». */
export function longDate(isoDate: string): string {
  return `${shortDate(isoDate)}/${isoDate.slice(0, 4)}`;
}
