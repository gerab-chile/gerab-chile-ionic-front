import { inject, Injectable } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { catchError, from, map, Observable, switchMap, throwError } from 'rxjs';
import { OperationsApi } from 'src/app/core/api/operations';
import {
  createIncidentSearchCaseReport,
  findAllIncidentSearchCaseReports,
  findIncidentSearchCaseReportPdf,
  createIncidentMissingPersonFindingReview,
  createIncidentSearchDemobilization,
  createIncidentSearchResumption,
  updateIncidentMissingPersonFinding,
  createIncidentSearchClueCustody,
  createIncidentSearchClueFile,
  createIncidentSearchClueFileConfirmation,
  createIncidentSearchClueReview,
  createIncidentSearchTeamReportRequest,
  createMySearchPositions,
  createMySearchReport,
  findIncidentSearchTeamPositions,
  findIncidentSearchCoverage,
  findIncidentSearchSuggestions,
  updateIncidentSearchSuggestionStart,
  createIncidentSearchSuggestionDecision,
  findIncidentSearchCoverageGrid,
  findMySearchCoverage,
  findTenantSearchCoverageSettings,
  updateTenantSearchCoverageSettings,
  findIncidentSearchTracks,
  createIncidentSearchPersonRest,
  updateIncidentSearchClue,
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
  confirmIncidentSearchFlightLog,
  confirmIncidentSearchFlightMedia,
  createIncidentSearchAerialReview,
  createIncidentSearchAerialReviewClaim,
  createIncidentSearchAirspaceHold,
  createIncidentSearchAirspaceRelease,
  createIncidentSearchFlight,
  createIncidentSearchFlightLog,
  createIncidentSearchFlightMedia,
  createIncidentSearchFlightMediaParts,
  deleteIncidentSearchAerialReviewClaim,
  findIncidentSearchAerial,
  findIncidentSearchAerialMedia,
  findIncidentSearchAerialMediaItem,
  updateIncidentSearchAerialReviewers,
  updateIncidentSearchFlightAbort,
  updateIncidentSearchFlightCoverageReport,
  updateIncidentSearchFlightLanding,
  updateIncidentSearchTeamDrone,
} from 'src/app/core/api/operations/functions';
import {
  AerialMediaKind,
  AerialMediaPartsResponseDto,
  AerialMediaUploadResponseDto,
  AerialReviewClaimResponseDto,
  AerialReviewersResponseDto,
  AerialReviewStatus,
  CreateAerialMediaRequestDto,
  CreateAerialReviewClaimRequestDto,
  CreateAerialReviewRequestDto,
  CreateFlightLogRequestDto,
  CreateSearchFlightRequestDto,
  FlightCoverageReportRequestDto,
  FlightLogUploadResponseDto,
  LandSearchFlightRequestDto,
  SearchDroneRequestDto,
} from 'src/app/core/api/operations/models';
import { AerialMedia, AerialMediaPage, AerialReview, SearchAerial, SearchAirspace, SearchDrone, SearchFlight } from './search-aerial';
import { SearchCoverageSettingsRequestDto, SuggestionDecisionRequestDto, SuggestionDecisionResponseDto, SuggestionStartRequestDto } from 'src/app/core/api/operations/models';
import { SearchSuggestions } from './search-suggestion';
import { MySearchCoverage, SearchCoverage, SearchCoverageGrid, SearchCoverageSettings, SearchCoverageWindow } from './search-coverage';
import {
  CreateSearchCaseReportRequestDto,
  SearchCaseReportPdfResponseDto,
  SearchCaseReportResponseDto,
  CreateMissingPersonFindingReviewRequestDto,
  MissingPersonFindingResponseDto,
  SearchDemobilizationReason,
  UpdateMissingPersonFindingRequestDto,
  CreateMySearchReportRequestDto,
  CreateSearchClueCustodyRequestDto,
  CreateSearchClueFileRequestDto,
  CreateSearchClueReviewRequestDto,
  SearchClueFileUploadResponseDto,
  SearchClueResponseDto,
  SearchPositionPointRequestDto,
  SearchReportRequestResponseDto,
  SearchReportResponseDto,
  SearchTeamPositionsResponseDto,
  UpdateSearchClueRequestDto,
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
import { MySearch, SearchBoard, SearchSector } from './searches';

export type SearchCheckIn = Readonly<SearchCheckInResponseDto>;
export type SearchQr = Readonly<SearchQrResponseDto>;
export type MyActiveSearch = Readonly<MyActiveSearchResponseDto>;
export type SearchClue = Readonly<SearchClueResponseDto>;
export type SearchTeamPositions = Readonly<SearchTeamPositionsResponseDto>;
export type SearchReportInput = CreateMySearchReportRequestDto;
export type SearchClueInput = UpdateSearchClueRequestDto;
export type SearchPositionPoint = SearchPositionPointRequestDto;
export type MissingPersonFinding = Readonly<MissingPersonFindingResponseDto>;
export type SearchCaseReport = Readonly<SearchCaseReportResponseDto>;
export type SearchCaseReportPdf = Readonly<SearchCaseReportPdfResponseDto>;
export type SearchCaseReportInput = CreateSearchCaseReportRequestDto;
export type FindingInput = UpdateMissingPersonFindingRequestDto;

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

  /** «Pedir reporte» al jefe de un equipo: le llega como push (`pushed` dice si tenía celular registrado). */
  requestReport(incidentId: string, teamId: string): Observable<SearchReportRequestResponseDto> {
    return this.#api.invoke(createIncidentSearchTeamReportRequest, { id: incidentId, teamId, body: { id: crypto.randomUUID() } });
  }

  /** Posición y recorrido (6 h) de cada equipo, con ETag: se pide con cada `search.positions.updated`. */
  teamPositions(incidentId: string): Observable<readonly SearchTeamPositions[]> {
    return this.#api.invoke(findIncidentSearchTeamPositions, { id: incidentId }, withEtag());
  }

  // ---------- Cobertura (contrato 59) ----------
  coverage(incidentId: string, window: SearchCoverageWindow = 'ALL'): Observable<SearchCoverage> {
    return this.#api.invoke(findIncidentSearchCoverage, { id: incidentId, window }, withEtag());
  }

  coverageGrid(incidentId: string, window: SearchCoverageWindow = 'ALL', sectorId?: string): Observable<SearchCoverageGrid> {
    return this.#api.invoke(findIncidentSearchCoverageGrid, { id: incidentId, window, ...(sectorId ? { sectorId } : {}) }, withEtag());
  }

  /** El jefe de equipo: solo su sector. */
  myCoverage(incidentId: string, window: SearchCoverageWindow = 'ALL'): Observable<MySearchCoverage> {
    return this.#api.invoke(findMySearchCoverage, { incidentId, window }, withEtag());
  }

  coverageSettings(): Observable<SearchCoverageSettings> {
    return this.#api.invoke(findTenantSearchCoverageSettings, undefined);
  }

  saveCoverageSettings(body: SearchCoverageSettingsRequestDto): Observable<SearchCoverageSettings> {
    return this.#api.invoke(updateTenantSearchCoverageSettings, { body });
  }

  // ---------- Dónde buscar (contrato 64) ----------
  /** La sugerencia de cada grupo de personas buscadas, con ETag (casi siempre 304). */
  suggestions(incidentId: string): Observable<SearchSuggestions> {
    return this.#api.invoke(findIncidentSearchSuggestions, { id: incidentId }, withEtag());
  }

  /** El punto de partida y el tipo de terreno (`terrain: null` lo deja automático). Responde ya recalculado. */
  setSuggestionStart(incidentId: string, body: SuggestionStartRequestDto): Observable<SearchSuggestions> {
    return this.#api.invoke(updateIncidentSearchSuggestionStart, { id: incidentId, body });
  }

  /** Aceptar o descartar un sector. Idempotente por `id`. */
  decideSuggestion(incidentId: string, suggestionId: string, body: SuggestionDecisionRequestDto): Observable<SuggestionDecisionResponseDto> {
    return this.#api.invoke(createIncidentSearchSuggestionDecision, { id: incidentId, suggestionId, body });
  }

  // ---------- Material aéreo (contrato 65) ----------
  /** Los drones, los vuelos con su recorrido, las fotos con punto y el resumen por sector. Con ETag; sin URL. */
  aerial(incidentId: string): Observable<SearchAerial> {
    return this.#api.invoke(findIncidentSearchAerial, { id: incidentId }, withEtag());
  }

  /** Los datos del dron de un equipo `DRONE`: solo el puesto. */
  saveDrone(incidentId: string, teamId: string, body: SearchDroneRequestDto): Observable<SearchDrone> {
    return this.#api.invoke(updateIncidentSearchTeamDrone, { id: incidentId, teamId, body });
  }

  /** «Despegar» (o un vuelo ya terminado con `landedAt`). Idempotente por `id`; con los vuelos detenidos pide `confirmHold`. */
  takeOff(incidentId: string, body: CreateSearchFlightRequestDto): Observable<SearchFlight> {
    return this.#api.invoke(createIncidentSearchFlight, { id: incidentId, body });
  }

  land(incidentId: string, flightId: string, body: LandSearchFlightRequestDto): Observable<SearchFlight> {
    return this.#api.invoke(updateIncidentSearchFlightLanding, { id: incidentId, flightId, body });
  }

  abortFlight(incidentId: string, flightId: string, reason: string): Observable<SearchFlight> {
    return this.#api.invoke(updateIncidentSearchFlightAbort, { id: incidentId, flightId, body: { reason, at: new Date().toISOString() } });
  }

  /** Sin registro de vuelo: cuánto del sector cubrió, según el piloto. Nunca pinta la cobertura. */
  reportFlightCoverage(incidentId: string, flightId: string, body: FlightCoverageReportRequestDto): Observable<SearchFlight> {
    return this.#api.invoke(updateIncidentSearchFlightCoverageReport, { id: incidentId, flightId, body });
  }

  flightLog(incidentId: string, flightId: string, body: CreateFlightLogRequestDto): Observable<FlightLogUploadResponseDto> {
    return this.#api.invoke(createIncidentSearchFlightLog, { id: incidentId, flightId, body });
  }

  /** El backend lee el registro: responde el vuelo con su recorrido nuevo, o 422 si no se puede leer. */
  confirmFlightLog(incidentId: string, flightId: string, logId: string): Observable<SearchFlight> {
    return this.#api.invoke(confirmIncidentSearchFlightLog, { id: incidentId, flightId, logId });
  }

  /** Pedir la subida otra vez con el mismo `id` antes de confirmar renueva las URL. */
  flightMedia(incidentId: string, flightId: string, body: CreateAerialMediaRequestDto): Observable<AerialMediaUploadResponseDto> {
    return this.#api.invoke(createIncidentSearchFlightMedia, { id: incidentId, flightId, body });
  }

  /** Las URL de más partes (hasta 100 por pedido), o de nuevo las que vencieron. */
  flightMediaParts(incidentId: string, flightId: string, mediaId: string, partNumbers: readonly number[]): Observable<AerialMediaPartsResponseDto> {
    return this.#api.invoke(createIncidentSearchFlightMediaParts, { id: incidentId, flightId, mediaId, body: { partNumbers: [...partNumbers] } });
  }

  /** 409 MEDIA_PARTS_MISSING { missing }: se suben esas y se confirma otra vez. */
  confirmFlightMedia(incidentId: string, flightId: string, mediaId: string): Observable<AerialMedia> {
    return this.#api.invoke(confirmIncidentSearchFlightMedia, { id: incidentId, flightId, mediaId });
  }

  aerialMedia(incidentId: string, filters: Readonly<{ cursor?: string; sectorId?: string; flightId?: string; kind?: AerialMediaKind; reviewStatus?: AerialReviewStatus }> = {}): Observable<AerialMediaPage> {
    return this.#api.invoke(findIncidentSearchAerialMedia, { id: incidentId, limit: 50, ...filters });
  }

  /** Una pieza con su URL firmada (60 min), su recorrido del .SRT y sus revisiones. */
  aerialMediaItem(incidentId: string, mediaId: string): Observable<AerialMedia> {
    return this.#api.invoke(findIncidentSearchAerialMediaItem, { id: incidentId, mediaId });
  }

  /** «Sin nada» o «Posible indicio» (crea el indicio del contrato 25 y responde su `clueId`). */
  reviewMedia(incidentId: string, mediaId: string, body: CreateAerialReviewRequestDto): Observable<AerialReview> {
    return this.#api.invoke(createIncidentSearchAerialReview, { id: incidentId, mediaId, body });
  }

  /** «Revisar lo siguiente»: reserva una pieza por 10 minutos. `claim: null`: no queda nada. */
  claimNext(incidentId: string, body: CreateAerialReviewClaimRequestDto): Observable<AerialReviewClaimResponseDto> {
    return this.#api.invoke(createIncidentSearchAerialReviewClaim, { id: incidentId, body });
  }

  releaseClaim(incidentId: string, mediaId: string): Observable<void> {
    return this.#api.invoke(deleteIncidentSearchAerialReviewClaim, { id: incidentId, mediaId }).pipe(map(() => undefined));
  }

  /** La lista completa de quienes revisan sin ser del puesto (hasta 20). */
  saveReviewers(incidentId: string, firefighterIds: readonly string[]): Observable<AerialReviewersResponseDto> {
    return this.#api.invoke(updateIncidentSearchAerialReviewers, { id: incidentId, body: { firefighterIds: [...firefighterIds] } });
  }

  /** «Detener vuelos»: push urgente a los pilotos. Con una activa, responde la activa. */
  holdAirspace(incidentId: string, reason: string | null): Observable<SearchAirspace> {
    return this.#api.invoke(createIncidentSearchAirspaceHold, { id: incidentId, body: { id: crypto.randomUUID(), reason } });
  }

  releaseAirspace(incidentId: string): Observable<SearchAirspace> {
    return this.#api.invoke(createIncidentSearchAirspaceRelease, { id: incidentId, body: { id: crypto.randomUUID() } });
  }

  // ---------- Indicios (contrato 25): el puesto y quien está en terreno ----------
  /** Crea (sin `version`) o corrige el tipo, la descripción y «se movió» (con `version`). El punto y la hora no cambian. */
  saveClue(incidentId: string, clueId: string, body: SearchClueInput): Observable<SearchClue> {
    return this.#api.invoke(updateIncidentSearchClue, { id: incidentId, clueId, body });
  }

  clueFile(incidentId: string, clueId: string, body: CreateSearchClueFileRequestDto): Observable<SearchClueFileUploadResponseDto> {
    return this.#api.invoke(createIncidentSearchClueFile, { id: incidentId, clueId, body });
  }

  /** Después de subir el archivo: el backend revisa el tipo y el peso y calcula su sha256. */
  confirmClueFile(incidentId: string, clueId: string, fileId: string): Observable<SearchClue> {
    return this.#api.invoke(createIncidentSearchClueFileConfirmation, { id: incidentId, clueId, fileId });
  }

  /** Entrega del objeto (cadena de custodia): solo se agrega. */
  custody(incidentId: string, clueId: string, body: CreateSearchClueCustodyRequestDto): Observable<SearchClue> {
    return this.#api.invoke(createIncidentSearchClueCustody, { id: incidentId, clueId, body });
  }

  /** Verificado, descartado o reabierto (`REPORTED`): solo el puesto. */
  review(incidentId: string, clueId: string, body: CreateSearchClueReviewRequestDto): Observable<SearchClue> {
    return this.#api.invoke(createIncidentSearchClueReview, { id: incidentId, clueId, body });
  }

  saveTeam(incidentId: string, teamId: string, body: UpdateSearchTeamRequestDto): Observable<unknown> {
    return this.#api.invoke(updateIncidentSearchTeam, { id: incidentId, teamId, body });
  }

  // ---------- Relevos y recorridos (contrato 38) ----------
  /** Una persona a descanso o de vuelta al terreno; sale de su equipo. Avisos: ALREADY_RESTING, NOT_RESTING, OUT_OF_ORDER. */
  rest(incidentId: string, personId: string, resting: boolean): Observable<Readonly<{ warnings: readonly string[] }>> {
    return this.#api.invoke(createIncidentSearchPersonRest, { id: incidentId, personId, body: { id: crypto.randomUUID(), resting, occurredAt: new Date().toISOString() } });
  }

  /**
   * Los recorridos en GPX, todos los puntos, de todos los equipos o de uno. Llega como archivo: un error también viene
   * como archivo y se lee aquí para que `readApiError` entienda su `code` (410 TRACKS_PURGED, 422 TRACKS_TOO_LARGE).
   */
  tracksGpx(incidentId: string, teamId?: string): Observable<Blob> {
    return this.#api.invoke(findIncidentSearchTracks, { id: incidentId, ...(teamId ? { teamId } : {}) }).pipe(
      map((body) => body as unknown as Blob),
      catchError((error: unknown) => from(readBlobError(error)).pipe(switchMap((parsed) => throwError(() => parsed)))),
    );
  }

  // ---------- Hallazgo y desmovilización (contrato 26) ----------
  /** Desde el puesto o desde terreno. Desde terreno vuelve con `resultHidden`: el resultado no se difunde. */
  finding(incidentId: string, personId: string, body: FindingInput): Observable<MissingPersonFinding> {
    return this.#api.invoke(updateIncidentMissingPersonFinding, { incidentId, personId, body });
  }

  /** El puesto confirma, corrige o anula (era un error: la ficha vuelve a «buscada»). */
  reviewFinding(incidentId: string, personId: string, body: CreateMissingPersonFindingReviewRequestDto): Observable<MissingPersonFinding> {
    return this.#api.invoke(createIncidentMissingPersonFindingReview, { incidentId, personId, body });
  }

  /** «Vuelvan al puesto»: push a todos los que están en terreno. */
  /** Contrato 62: una pausa (`SUSPENDED`) puede llevar la hora en que se retoma, que ve la familia. */
  demobilize(incidentId: string, reason: SearchDemobilizationReason, note: string | null, resumesAt: string | null = null): Observable<unknown> {
    return this.#api.invoke(createIncidentSearchDemobilization, { id: incidentId, body: { id: crypto.randomUUID(), reason, note, ...(reason === 'SUSPENDED' && resumesAt ? { resumesAt } : {}) } });
  }

  resume(incidentId: string, note: string | null): Observable<unknown> {
    return this.#api.invoke(createIncidentSearchResumption, { id: incidentId, body: { id: crypto.randomUUID(), note } });
  }

  // ---------- Reporte de búsqueda para otras instituciones (contrato 27) ----------
  /** Los reportes generados, el más nuevo primero. */
  caseReports(incidentId: string): Observable<readonly SearchCaseReport[]> {
    return this.#api.invoke(findAllIncidentSearchCaseReports, { id: incidentId });
  }

  /** Toma la foto de los datos a esta hora; el PDF se arma en segundo plano (`search.updated` al quedar listo). */
  createCaseReport(incidentId: string, body: SearchCaseReportInput): Observable<SearchCaseReport> {
    return this.#api.invoke(createIncidentSearchCaseReport, { id: incidentId, body });
  }

  /** URL firmada de 10 minutos: se pide justo al abrir, nunca se guarda. */
  caseReportPdf(incidentId: string, reportId: string): Observable<SearchCaseReportPdf> {
    return this.#api.invoke(findIncidentSearchCaseReportPdf, { id: incidentId, reportId });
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

  /** Reporte de un toque del jefe de equipo (contrato 25). Uno atrasado responde `applied: false`. */
  myReport(incidentId: string, body: SearchReportInput): Observable<SearchReportResponseDto> {
    return this.#api.invoke(createMySearchReport, { incidentId, body });
  }

  /** Lote de posiciones del jefe de equipo (hasta 50): cada punto vuelve aceptado, repetido o descartado. */
  myPositions(incidentId: string, points: readonly SearchPositionPoint[]) {
    return this.#api.invoke(createMySearchPositions, { incidentId, body: { points: [...points] } });
  }
}

async function readBlobError(error: unknown): Promise<unknown> {
  if (!(error instanceof HttpErrorResponse) || !(error.error instanceof Blob)) return error;
  try {
    return new HttpErrorResponse({ error: JSON.parse(await error.error.text()), status: error.status, statusText: error.statusText, url: error.url ?? undefined });
  } catch {
    return error;
  }
}
