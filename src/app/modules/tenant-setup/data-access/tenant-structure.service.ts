import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { OperationsApi } from 'src/app/core/api/operations';
import {
  createCompany,
  autocompleteAddress,
  createStation,
  findAddressPlace,
  deleteCompany,
  deleteStation,
  findAllCompanies,
  findAllStations,
  updateCompany,
  updateStation,
} from 'src/app/core/api/operations/functions';
import type { AddressCandidateResponseDto, AutocompleteAddressResponseDto } from 'src/app/core/api/operations';
import { CompanyDto, CompanyInput, StationDto, StationInput } from './operations.models';

/** Paso 2 · compañías y cuarteles (gerab-chile-backend: docs/contracts/02-tenant-setup.md, etapa A). */
@Injectable({ providedIn: 'root' })
export class TenantStructureService {
  readonly #api = inject(OperationsApi);

  /** Ordenadas por número, sin paginar. */
  companies(): Observable<CompanyDto[]> {
    return this.#api.invoke(findAllCompanies);
  }
  createCompany(input: CompanyInput): Observable<CompanyDto> {
    return this.#api.invoke(createCompany, { body: input });
  }
  /** `specialty: null` la quita. */
  updateCompany(companyId: string, input: Partial<CompanyInput>): Observable<CompanyDto> {
    return this.#api.invoke(updateCompany, { id: companyId, body: input });
  }
  /** Borrado lógico: el número queda libre. `409 RECORD_IN_USE` si tiene cuarteles, carros o voluntarios. */
  deleteCompany(companyId: string): Observable<void> {
    return this.#api.invoke(deleteCompany, { id: companyId });
  }

  /** Ordenados por nombre. */
  stations(): Observable<StationDto[]> {
    return this.#api.invoke(findAllStations);
  }
  /** Contrato 06 · `/geocoding/*` (permiso dispatch-center:operate). Sin proveedor: `providerAvailable: false`. */
  searchAddress(query: string): Observable<AutocompleteAddressResponseDto> {
    return this.#api.invoke(autocompleteAddress, { q: query });
  }
  /** Punto de una dirección que llegó sin `location`. */
  addressPlace(id: string): Observable<AddressCandidateResponseDto> {
    return this.#api.invoke(findAddressPlace, { id });
  }

  createStation(input: StationInput): Observable<StationDto> {
    return this.#api.invoke(createStation, { body: input });
  }
  /** `companyIds` reemplaza la lista: asignar o quitar una compañía es mandar la lista nueva. */
  updateStation(stationId: string, input: Partial<StationInput>): Observable<StationDto> {
    return this.#api.invoke(updateStation, { id: stationId, body: input });
  }
  /** `409 RECORD_IN_USE` si tiene carros. */
  deleteStation(stationId: string): Observable<void> {
    return this.#api.invoke(deleteStation, { id: stationId });
  }
}
