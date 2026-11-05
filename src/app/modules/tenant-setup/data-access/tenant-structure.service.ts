import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiPathEnum } from 'src/environments';
import { CompanyDto, CompanyInput, StationDto, StationInput } from './operations.models';

const COMPANIES = `${ApiPathEnum.OPERATIONS}/companies`;
const STATIONS = `${ApiPathEnum.OPERATIONS}/stations`;

/** Paso 2 · compañías y cuarteles (gerab-chile-backend: docs/contracts/02-tenant-setup.md, etapa A). */
@Injectable({ providedIn: 'root' })
export class TenantStructureService {
  readonly #http = inject(HttpClient);

  /** Ordenadas por número, sin paginar. */
  companies(): Observable<CompanyDto[]> {
    return this.#http.get<CompanyDto[]>(COMPANIES);
  }
  createCompany(input: CompanyInput): Observable<CompanyDto> {
    return this.#http.post<CompanyDto>(COMPANIES, input);
  }
  /** `specialty: null` la quita. */
  updateCompany(companyId: string, input: Partial<CompanyInput>): Observable<CompanyDto> {
    return this.#http.patch<CompanyDto>(`${COMPANIES}/${companyId}`, input);
  }
  /** Borrado lógico: el número queda libre. `409 RECORD_IN_USE` si tiene cuarteles, carros o voluntarios. */
  deleteCompany(companyId: string): Observable<void> {
    return this.#http.delete<void>(`${COMPANIES}/${companyId}`);
  }

  /** Ordenados por nombre. */
  stations(): Observable<StationDto[]> {
    return this.#http.get<StationDto[]>(STATIONS);
  }
  createStation(input: StationInput): Observable<StationDto> {
    return this.#http.post<StationDto>(STATIONS, input);
  }
  /** `companyIds` reemplaza la lista: asignar o quitar una compañía es mandar la lista nueva. */
  updateStation(stationId: string, input: Partial<StationInput>): Observable<StationDto> {
    return this.#http.patch<StationDto>(`${STATIONS}/${stationId}`, input);
  }
  /** `409 RECORD_IN_USE` si tiene carros. */
  deleteStation(stationId: string): Observable<void> {
    return this.#http.delete<void>(`${STATIONS}/${stationId}`);
  }
}
