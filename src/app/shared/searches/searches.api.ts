import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { OperationsApi } from 'src/app/core/api/operations';
import {
  createIncidentSearchCheckIn,
  createIncidentSearchQr,
  createIncidentSearchSectorGrid,
  createIncidentSearchSectorStatusChange,
  createMySearchCheckIn,
  deleteIncidentSearchSector,
  findAllMySearches,
  findIncidentSearch,
  findIncidentSearchQr,
  findMySearch,
  updateIncidentSearchCommandPost,
  updateIncidentSearchSector,
  updateIncidentSearchTeam,
} from 'src/app/core/api/operations/functions';
import {
  CreateMySearchCheckInRequestDto,
  CreateSearchCheckInRequestDto,
  CreateSearchSectorGridRequestDto,
  CreateSearchSectorStatusChangeRequestDto,
  MyActiveSearchResponseDto,
  SearchCheckInResponseDto,
  SearchQrResponseDto,
  SearchSectorStatusChangeResponseDto,
  SetSearchCommandPostRequestDto,
  UpdateSearchSectorRequestDto,
  UpdateSearchTeamRequestDto,
} from 'src/app/core/api/operations/models';
import { withEtag } from 'src/app/core/interceptor';
import { MySearch, SearchBoard, SearchSector, SearchTeam } from './searches';

export type SearchCheckIn = Readonly<SearchCheckInResponseDto>;
export type SearchQr = Readonly<SearchQrResponseDto>;
export type MyActiveSearch = Readonly<MyActiveSearchResponseDto>;

/**
 * Puesto de mando, control de personal, sectores y equipos de una búsqueda (contrato 24). Toda escritura lleva un id
 * del front (reintentar no repite) y, lo que pasa en terreno, su hora real (`occurredAt`).
 */
@Injectable({ providedIn: 'root' })
export class SearchesApi {
  readonly #api = inject(OperationsApi);

  // ---------- Tablero (central, oficial, quien dirige) ----------
  board(incidentId: string): Observable<SearchBoard> {
    return this.#api.invoke(findIncidentSearch, { id: incidentId }, withEtag());
  }

  setCommandPost(incidentId: string, body: SetSearchCommandPostRequestDto): Observable<unknown> {
    return this.#api.invoke(updateIncidentSearchCommandPost, { id: incidentId, body });
  }

  qr(incidentId: string): Observable<SearchQr> {
    return this.#api.invoke(findIncidentSearchQr, { id: incidentId });
  }

  /** El QR anterior deja de servir para entrar. */
  regenerateQr(incidentId: string): Observable<SearchQr> {
    return this.#api.invoke(createIncidentSearchQr, { id: incidentId });
  }

  /** Entrada o salida que registra el puesto: un voluntario, un invitado, o la salida de alguien en terreno. */
  checkIn(incidentId: string, body: CreateSearchCheckInRequestDto): Observable<SearchCheckIn> {
    return this.#api.invoke(createIncidentSearchCheckIn, { id: incidentId, body });
  }

  saveSector(incidentId: string, sectorId: string, body: UpdateSearchSectorRequestDto): Observable<SearchSector> {
    return this.#api.invoke(updateIncidentSearchSector, { id: incidentId, sectorId, body });
  }

  grid(incidentId: string, body: CreateSearchSectorGridRequestDto): Observable<readonly SearchSector[]> {
    return this.#api.invoke(createIncidentSearchSectorGrid, { id: incidentId, body }).pipe(map((result) => result.sectors));
  }

  removeSector(incidentId: string, sectorId: string): Observable<void> {
    return this.#api.invoke(deleteIncidentSearchSector, { id: incidentId, sectorId }).pipe(map(() => undefined));
  }

  /** Quien dirige, o el jefe del equipo de ese sector. Un cambio atrasado no pisa uno más nuevo (`applied: false`). */
  sectorStatus(incidentId: string, sectorId: string, body: CreateSearchSectorStatusChangeRequestDto): Observable<SearchSectorStatusChangeResponseDto> {
    return this.#api.invoke(createIncidentSearchSectorStatusChange, { id: incidentId, sectorId, body });
  }

  saveTeam(incidentId: string, teamId: string, body: UpdateSearchTeamRequestDto): Observable<SearchTeam> {
    return this.#api.invoke(updateIncidentSearchTeam, { id: incidentId, teamId, body });
  }

  // ---------- Celular del voluntario ----------
  mySearches(): Observable<readonly MyActiveSearch[]> {
    return this.#api.invoke(findAllMySearches);
  }

  mySearch(incidentId: string): Observable<MySearch> {
    return this.#api.invoke(findMySearch, { incidentId }, withEtag());
  }

  myCheckIn(body: CreateMySearchCheckInRequestDto): Observable<SearchCheckIn> {
    return this.#api.invoke(createMySearchCheckIn, { body });
  }
}
