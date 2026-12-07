import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { OperationsApi } from 'src/app/core/api/operations';
import {
  autocompleteAddress,
  createCall,
  createIncident,
  findAddressPlace,
  findAllCompanies,
  findAllIncidents,
  findAllIncidentTypes,
  findAllStations,
  findAllVehicles,
  suggestIncident,
} from 'src/app/core/api/operations/functions';
import { IncidentTypeNodeResponseDto } from 'src/app/core/api/operations/models';
import {
  AddressCandidate,
  AutocompleteResult,
  CallCreated,
  CallInput,
  CompanyRef,
  CreateCallInput,
  CreatedIncident,
  CreateIncidentInput,
  FleetVehicle,
  GeoPoint,
  IncidentSummary,
  IncidentTypeOption,
  Suggestions,
  StationRef,
  SuggestionsInput,
} from './new-call.models';

/**
 * Lo que la recepción del llamado le pide al backend (contrato 06-new-call, rutas de `operations`; permiso
 * `dispatch-center:operate`). Errores (`readApiError`): ADDRESS_REQUIRED 422, INCIDENT_CLOSED 409, ID_CONFLICT 409,
 * GEOCODING_UNAVAILABLE 503 (solo `place`).
 */
@Injectable({ providedIn: 'root' })
export class NewCallApi {
  readonly #api = inject(OperationsApi);

  /** Hasta 6, desde 3 caracteres: primero lo del cuerpo y después el proveedor. `bias` acerca los resultados al cuerpo. */
  autocomplete(query: string, bias?: GeoPoint): Observable<AutocompleteResult> {
    return this.#api.invoke(autocompleteAddress, { q: query, lat: bias?.lat, lng: bias?.lng });
  }

  /** Punto de una dirección del proveedor que llegó sin `location`. */
  place(id: string): Observable<AddressCandidate> {
    return this.#api.invoke(findAddressPlace, { id });
  }

  suggestions(input: SuggestionsInput): Observable<Suggestions> {
    return this.#api.invoke(suggestIncident, {
      body: {
        facts: [...input.facts],
        location: input.location ?? undefined,
        communeId: input.communeId ?? undefined,
        incidentTypeId: input.incidentTypeId ?? undefined,
        ...(input.isDrill ? { isDrill: true } : {}),
      },
    });
  }

  /** 201 la primera vez y 200 con lo mismo en el reintento con el mismo `id`. */
  createIncident(input: CreateIncidentInput): Observable<CreatedIncident> {
    const { address } = input;
    return this.#api.invoke(createIncident, {
      body: {
        id: input.id,
        call: callBody(input.call),
        address: {
          label: address.label ?? undefined,
          communeId: address.communeId ?? undefined,
          location: address.location ?? undefined,
          reference: address.reference ?? undefined,
          placeId: address.placeId ?? undefined,
          corrected: address.corrected,
        },
        facts: [...input.facts],
        preliminaryTypeId: input.preliminaryTypeId ?? undefined,
        priority: input.priority ?? undefined,
        dispatchVehicleIds: [...input.dispatchVehicleIds],
        ...(input.missingPersons?.length ? { missingPersons: [...input.missingPersons] } : {}),
        ...(input.isDrill ? { isDrill: true } : {}),
        ...(input.practiceFullSci !== undefined ? { practiceFullSci: input.practiceFullSci } : {}),
        ...(input.hotspotAlertId ? { hotspotAlertId: input.hotspotAlertId } : {}),
      },
    });
  }

  createCall(input: CreateCallInput): Observable<CallCreated> {
    return this.#api.invoke(createCall, {
      body: {
        ...callBody(input),
        id: input.id,
        outcome: input.outcome,
        incidentId: input.incidentId ?? undefined,
        facts: [...input.facts],
        notes: input.notes,
      },
    });
  }

  /** Las abiertas (por defecto del backend). */
  openIncidents(): Observable<IncidentSummary[]> {
    return this.#api.invoke(findAllIncidents);
  }

  vehicles(): Observable<FleetVehicle[]> {
    return this.#api.invoke(findAllVehicles);
  }

  /** Cuarteles con su punto (mapa y cuartel más cercano). */
  stations(): Observable<StationRef[]> {
    return this.#api.invoke(findAllStations);
  }

  /** Para mostrar «3ª Cía» desde `companyId`. */
  companies(): Observable<CompanyRef[]> {
    return this.#api.invoke(findAllCompanies);
  }

  /** Árbol del cuerpo aplanado en orden, con su profundidad (para «Cambiar…»). */
  incidentTypes(): Observable<IncidentTypeOption[]> {
    return this.#api.invoke(findAllIncidentTypes).pipe(map((tree) => flatten(tree, 0)));
  }
}

function callBody(call: CallInput) {
  return {
    callerPhone: call.callerPhone ?? undefined,
    callerName: call.callerName ?? undefined,
    statement: call.statement ?? undefined,
    receivedAt: call.receivedAt,
  };
}

function flatten(nodes: readonly IncidentTypeNodeResponseDto[], depth: number): IncidentTypeOption[] {
  return nodes.flatMap(({ id, code, name, priority, effectiveFirstActions, isSearch, children }) => [
    { id, code, name, priority, depth, firstActions: effectiveFirstActions, isSearch },
    ...flatten(children, depth + 1),
  ]);
}
