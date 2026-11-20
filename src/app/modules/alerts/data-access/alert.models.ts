import { MissingPersonPublic } from 'src/app/shared/missing-persons';
import type {
  AlertResponseType,
  AtStationResponseDto,
  AvailabilityReason,
  AvailabilityResponseDto,
  AvailabilityStatus,
  GeoPointDto,
  MyAlertAnswerResponseDto,
  MyAlertResponseDto,
  MyAlertVehicleResponseDto,
} from 'src/app/core/api/operations/models';

/* Contrato 08-firefighter-alert (gerab-chile-backend/docs/contracts/08-firefighter-alert.md): tipos del cliente generado. */

export type { AvailabilityReason, AvailabilityStatus };
export type AlertResponse = AlertResponseType;
export type GeoPoint = Readonly<GeoPointDto>;
/** ALERT = alarma (con `incident`) · PRE_ALERT = preaviso «Posible salida» (con `preAlert`, sin respuestas). */
export type MyAlert = Readonly<MyAlertResponseDto>;
export type AlertVehicle = Readonly<MyAlertVehicleResponseDto>;
export type AlertAnswer = Readonly<MyAlertAnswerResponseDto>;
/**
 * `status` null = sin reporte vigente. Vence sola en el cambio de guardia (`validUntil`).
 * `atStation`: marcó entrada en un cuartel (contrato 09); solo viene en `GET /me/availability`.
 */
export type Availability = Readonly<AvailabilityResponseDto & { atStation?: AtStationResponseDto | null }>;
export type AvailabilityInput = Readonly<{ id: string; status: AvailabilityStatus; reason: AvailabilityReason | null; note: string | null }>;

/** Lo que muestran la alarma, el preaviso y el inicio, venga de la emergencia o del preaviso. */
export type AlertView = Readonly<{
  number: number | null;
  code: string | null;
  name: string | null;
  address: string | null;
  reference: string | null;
  location: GeoPoint | null;
  facts: readonly string[];
  /** Búsqueda de personas (contrato 23): la ficha sin datos sensibles. */
  missingPersons: readonly MissingPersonPublic[];
  /** Simulacro (contrato 28): la franja «SIMULACRO» y el número «S-3». */
  isDrill: boolean;
}>;

export function alertView(alert: MyAlert): AlertView {
  const incident = alert.incident;
  if (incident) {
    return {
      number: incident.number,
      code: incident.type?.code ?? null,
      name: incident.type?.name ?? null,
      address: incident.address.label,
      reference: incident.address.reference,
      location: incident.location,
      facts: incident.facts,
      missingPersons: incident.missingPersons ?? [],
      isDrill: !!incident.isDrill,
    };
  }
  const pre = alert.preAlert;
  return {
    number: null,
    code: pre?.type?.code ?? null,
    name: pre?.type?.name ?? null,
    address: pre?.addressLabel ?? null,
    reference: null,
    location: pre?.location ?? null,
    facts: [],
    missingPersons: [],
    isDrill: !!pre?.isDrill,
  };
}
