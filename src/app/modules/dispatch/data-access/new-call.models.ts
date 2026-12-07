import {
  AddressCandidateResponseDto,
  AutocompleteAddressResponseDto,
  CallOutcome,
  CallResponseDto,
  CreatedIncidentResponseDto,
  DispatchWarningCode,
  DuplicateIncidentResponseDto,
  GeoPointDto,
  IncidentFact,
  IncidentPriority,
  IncidentStatus,
  IncidentSuggestionsResponseDto,
  IncidentSummaryResponseDto,
  IncidentTypeRefResponseDto,
  NewMissingPersonRequestDto,
  SuggestedVehicleResponseDto,
  VehicleListItemResponseDto,
  VehicleType,
} from 'src/app/core/api/operations/models';

/*
 * Contrato 06-new-call (gerab-chile-backend/docs/contracts/06-new-call.md): las respuestas son las del cliente generado.
 * Las entradas usan `null` para «sin dato»; NewCallHttpApi las convierte al formato del backend (campos omitidos).
 */

export type { CallOutcome, DispatchWarningCode, IncidentFact, IncidentPriority, IncidentStatus, VehicleType };

/** Orden en pantalla: primero los 8 del mockup. */
export const INCIDENT_FACTS: readonly IncidentFact[] = [
  'SMOKE_VISIBLE',
  'FLAMES_VISIBLE',
  'PEOPLE_TRAPPED',
  'DWELLING',
  'COMMERCIAL_OR_INDUSTRIAL',
  'VEHICLES_INVOLVED',
  'GAS_OR_CHEMICALS',
  'INJURED',
  'GAS_SMELL',
  'VEGETATION',
  'ELECTRICAL_HAZARD',
];

export type GeoPoint = Readonly<GeoPointDto>;
/** `id`: «t:…» caché del cuerpo · «p:…» proveedor. Sin `location`, se pide con `place(id)` al elegirla. */
export type AddressCandidate = Readonly<AddressCandidateResponseDto>;
/** Sin proveedor llega 200 con `providerAvailable: false` y solo lo que el cuerpo ya usó. */
export type AutocompleteResult = Readonly<AutocompleteAddressResponseDto>;
export type IncidentTypeRef = Readonly<IncidentTypeRefResponseDto>;
/** Tipo de emergencia elegible en «Cambiar…» (`GET /incident-types`, aplanado con su profundidad). */
/** `firstActions`: las primeras medidas ya resueltas con la herencia (contrato 18), para el detalle en la central. */
export type IncidentTypeOption = IncidentTypeRef & Readonly<{ priority: IncidentPriority; depth: number; firstActions: readonly string[]; isSearch: boolean }>;
export type Suggestions = Readonly<IncidentSuggestionsResponseDto>;
export type SuggestedVehicle = Readonly<SuggestedVehicleResponseDto>;
export type DuplicateIncident = Readonly<DuplicateIncidentResponseDto>;
export type CreatedIncident = Readonly<CreatedIncidentResponseDto>;
export type CallCreated = Readonly<CallResponseDto>;
export type IncidentSummary = Readonly<IncidentSummaryResponseDto>;
/** `GET /vehicles` con `currentDispatch`: ocupado si está despachado y no ha vuelto. */
export type FleetVehicle = Readonly<VehicleListItemResponseDto>;
export type CompanyRef = Readonly<{ id: string; number: number }>;
export type StationRef = Readonly<{ id: string; name: string; companyIds: string[]; location: GeoPoint | null }>;

export type SuggestionsInput = Readonly<{
  location: GeoPoint | null;
  communeId: number | null;
  facts: readonly IncidentFact[];
  incidentTypeId: string | null;
  /** Simulacro (contrato 28): las sugerencias no proponen avisos a instituciones. */
  isDrill?: boolean;
}>;

export type CallInput = Readonly<{
  callerPhone: string | null;
  callerName: string | null;
  statement: string | null;
  receivedAt: string;
}>;

export type IncidentAddressInput = Readonly<{
  label: string | null;
  communeId: number | null;
  location: GeoPoint | null;
  reference: string | null;
  placeId: string | null;
  /** La central escribió la dirección a mano (no la eligió de la lista): queda en la caché del cuerpo. */
  corrected: boolean;
}>;

/** «Dar la alarma» y «Guardar sin despachar». `id` lo genera el front, una vez por llamado, para reintentar sin duplicar. */
export type CreateIncidentInput = Readonly<{
  id: string;
  call: CallInput;
  address: IncidentAddressInput;
  facts: readonly IncidentFact[];
  preliminaryTypeId: string | null;
  priority: IncidentPriority | null;
  dispatchVehicleIds: readonly string[];
  /** Simulacro (contrato 28): se elige al crearla y no cambia después. */
  isDrill?: boolean;
  /** Contrato 33: practicar el SCI completo en este simulacro (cuerpo en capacitación). */
  practiceFullSci?: boolean;
  /** Búsqueda de personas (contrato 23): la ficha se crea con la emergencia, en el mismo viaje. */
  missingPersons?: readonly NewMissingPersonRequestDto[];
  /** Contrato 55: «Crear emergencia aquí» desde la prealerta de un foco de calor; la une a esta emergencia. */
  hotspotAlertId?: string | null;
}>;

/** «Llamado sin emergencia» y «Unir a la emergencia N» (`incidentId` solo con LINKED). */
export type CreateCallInput = CallInput &
  Readonly<{
    id: string;
    outcome: Exclude<CallOutcome, 'NEW_INCIDENT'>;
    incidentId: string | null;
    facts: readonly IncidentFact[];
    notes: string | null;
  }>;
