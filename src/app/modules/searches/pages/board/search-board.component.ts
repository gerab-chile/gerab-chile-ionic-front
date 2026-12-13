import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, input, signal, untracked, viewChild } from '@angular/core';
import { Router } from '@angular/router';
import { Geolocation } from '@capacitor/geolocation';
import { AccessService, MISSING_PERSONS_WRITE, PERMISSIONS } from 'src/app/core/permissions';
import { ThemeService } from 'src/app/core/services/theme.service';
import { WhoamiService } from 'src/app/core/services/whoami';
import { readApiError } from 'src/app/core/utils';
import { familyWhen, resumesAtFromClock, SearchFamilyLinksComponent } from 'src/app/shared/family-links';
import { missingPersonName, MissingPersonsSectionComponent } from 'src/app/shared/missing-persons';
import { IncidentMutualAidComponent, MutualAidApi, mutualAidErrorText } from 'src/app/shared/mutual-aid';
import { aerialErrorText, airspaceText, inFlightText, SearchDrone, SearchFlight, clock as searchClock, DEMOBILIZATION_LABELS, findingOutcomeLabel, MissingPersonFinding, CHECK_IN_WARNING_LABELS, CLUE_STATUS_LABELS, CLUE_TYPE_LABELS, SearchClue, SearchesApi, searchErrorText, SearchPerson, SearchQr, SearchSector, SearchTeam, SECTOR_STATUS_LABELS, SECTOR_STATUSES, sectorRing, SearchSuggestions, suggestionErrorText, supportPeopleText, toMapAreas } from 'src/app/shared/searches';
import { SearchSupportResponseDto } from 'src/app/core/api/operations/models';
import { ButtonComponent, CentralHeaderComponent, ChipComponent, ConfirmService, DrillBannerComponent, FieldComponent, FormSheetComponent, IconComponent, InputComponent, MapComponent, MapContextLevel, MapMarker, MapPoint, MapTrack, NoticeComponent, SKELETONS, ToastService, TplOps3colComponent } from 'src/ui';
import { environment } from 'src/environments/environment';
import { SearchBoardStore } from '../../data-access/search-board.store';
import { AerialMediaFilter, AerialMediaSheetComponent, AerialReviewersSheetComponent, AerialReviewRequest, AerialReviewSheetComponent, AerialUploadsComponent, DroneCrewOption, DroneSheetComponent, FlightCloseMode, FlightCloseSheetComponent, FlightSheetComponent, FlightTeamOption, ReviewerOption, SearchAerialComponent, CheckInSheetComponent, ClueNewSheetComponent, ClueSheetComponent, FindingPerson, FindingSheetComponent, GridSheetComponent, SearchCaseReportsComponent, SearchCluesComponent, SearchCoverageComponent, SearchFindingsComponent, SearchPersonnelComponent, SearchSuggestionComponent, SearchTeamsComponent, SectorSheetComponent, SuggestionDismissInput, SuggestionDismissSheetComponent, SuggestionPick, SuggestionStartPreset, SuggestionStartSheetComponent, TeamSheetComponent } from '../../ui';

type Mode = 'idle' | 'draw' | 'post' | 'clue' | 'finding' | 'start' | 'aerial-point';
type Sheet = 'sector' | 'grid' | 'team' | 'check-in' | 'new-clue' | 'finding' | 'demobilize' | 'start' | 'dismiss-sector' | 'drone' | 'flight' | 'flight-close' | 'upload' | 'reviewers' | 'hold' | null;

/**
 * Tablero de la búsqueda (T-106 y T-107 · contrato 24 · distribución de `tablet-comando-01`): a la izquierda la persona
 * buscada y los equipos; al centro el mapa con el puesto de mando, los sectores pintados por estado (con texto y trama) y
 * el último punto visto; a la derecha el personal en terreno y el QR. Lo usan el puesto (oficial a cargo o quien dirige
 * búsquedas) y la central. Quien no puede dirigir (`me.canCommand`) lo ve sin botones de edición.
 */
@Component({
  selector: 'app-search-board',
  imports: [DrillBannerComponent,
    ...SKELETONS,
    AerialMediaSheetComponent,
    AerialReviewersSheetComponent,
    AerialReviewSheetComponent,
    AerialUploadsComponent,
    DroneSheetComponent,
    FlightCloseSheetComponent,
    FlightSheetComponent,
    SearchAerialComponent,
    ButtonComponent,
    CentralHeaderComponent,
    ChipComponent,
    CheckInSheetComponent,
    ClueNewSheetComponent,
    ClueSheetComponent,
    FindingSheetComponent,
    SearchCaseReportsComponent,
    SearchFindingsComponent,
    FieldComponent,
    FormSheetComponent,
    InputComponent,
    SearchCluesComponent,
    GridSheetComponent,
    IconComponent,
    IncidentMutualAidComponent,
    SearchFamilyLinksComponent,
    MapComponent,
    MissingPersonsSectionComponent,
    NoticeComponent,
    SearchPersonnelComponent,
    SearchTeamsComponent,
    SearchCoverageComponent,
    SearchSuggestionComponent,
    SuggestionStartSheetComponent,
    SuggestionDismissSheetComponent,
    SectorSheetComponent,
    TeamSheetComponent,
    TplOps3colComponent,
  ],
  providers: [SearchBoardStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './search-board.component.html',
})
export class SearchBoardComponent {
  readonly #api = inject(SearchesApi);
  readonly #toast = inject(ToastService);
  readonly #confirm = inject(ConfirmService);
  readonly #router = inject(Router);
  readonly #theme = inject(ThemeService);
  readonly #whoami = inject(WhoamiService);
  readonly #access = inject(AccessService);
  readonly #mutualAid = inject(MutualAidApi);
  readonly store = inject(SearchBoardStore);

  /** De la ruta `search/:incidentId`. */
  readonly incidentId = input.required<string>();

  protected readonly tilesUrl = environment.mapTilesUrl;
  protected readonly $dark = computed(() => this.#theme.$resolvedMode() === 'dark');
  protected readonly $tenantName = computed(() => this.#whoami.$whoami()?.user.tenantName ?? '');
  protected readonly $crestUrl = computed(() => this.#whoami.$whoami()?.user.tenantLogoUrl ?? null);
  protected readonly canWriteMissingPersons = this.#access.can(MISSING_PERSONS_WRITE);
  protected readonly isCentral = this.#access.can(PERMISSIONS.DISPATCH_CENTER.OPERATE);
  /** Reporte para otras instituciones (contrato 27): quien dirige, la central y los oficiales; no quien solo recibe el aviso fatal. */
  protected readonly canCaseReports = this.#access.can([PERMISSIONS.SEARCHES.COMMAND, PERMISSIONS.DISPATCH_CENTER.OPERATE, PERMISSIONS.INCIDENTS.COMMAND, PERMISSIONS.INCIDENTS.CLOSE]);
  protected readonly statuses = SECTOR_STATUSES;
  protected readonly statusLabels = SECTOR_STATUS_LABELS;

  protected readonly $now = signal(new Date());
  protected readonly $mode = signal<Mode>('idle');
  protected readonly $draft = signal<readonly MapPoint[]>([]);
  protected readonly $sheet = signal<Sheet>(null);
  protected readonly $sector = signal<SearchSector | null>(null);
  protected readonly $team = signal<SearchTeam | null>(null);
  protected readonly $qr = signal<SearchQr | null>(null);
  protected readonly $downloading = signal(false);
  protected readonly $busy = signal(false);
  /** El indicio abierto (se busca en el tablero para que llegue actualizado). */
  protected readonly $clueId = signal<string | null>(null);
  protected readonly $clue = computed<SearchClue | null>(() => this.store.$board()?.clues.find((clue) => clue.id === this.$clueId()) ?? null);
  /** El punto tocado para un indicio nuevo desde el tablero. */
  protected readonly $cluePoint = signal<MapPoint | null>(null);
  // ---------- Hallazgo y desmovilización (contrato 26) ----------
  protected readonly demobilizationLabels = DEMOBILIZATION_LABELS;
  protected readonly clock = searchClock;
  protected readonly $findingPoint = signal<MapPoint | null>(null);
  protected readonly $correcting = signal<MissingPersonFinding | null>(null);
  protected readonly $demobilizeReason = signal<'FINDING' | 'SUSPENDED'>('FINDING');
  protected readonly $demobilizeNote = signal('');
  /** Contrato 62: «07:00», la hora de retomar una pausa. */
  protected readonly $demobilizeResumes = signal('');
  /** Contrato 62: «12 de Cuerpo B» dentro del total en terreno. */
  protected readonly $supportPeople = computed(() => {
    const board = this.store.$board();
    return board ? supportPeopleText(board.personnel) : '';
  });
  protected readonly $names = computed<Record<string, string>>(() => Object.fromEntries((this.store.$incident()?.missingPersons ?? []).map((person) => [person.id, missingPersonName(person)])));
  protected readonly $findingPersons = computed<FindingPerson[]>(() =>
    (this.store.$incident()?.missingPersons ?? []).filter((person) => person.status === 'MISSING').map((person) => ({ id: person.id, name: missingPersonName(person) })),
  );
  protected readonly $inFieldCount = computed(() => this.store.$board()?.personnel.inField ?? 0);

  private readonly mapView = viewChild(MapComponent);
  /**
   * El contexto del terreno para el esquema del reporte (contrato 27): la caja de todo lo de la búsqueda (sectores,
   * puesto, indicios, hallazgos, la emergencia), más un margen del 15 %, juntada del mapa del tablero.
   */
  protected readonly searchContext = (level: MapContextLevel) => {
    const board = this.store.$board();
    const points: MapPoint[] = [
      ...(board?.sectors ?? []).flatMap((sector) => sectorRing(sector)),
      ...(board?.commandPost ? [board.commandPost.location] : []),
      ...(board?.clues ?? []).map((clue) => clue.location),
      ...(board?.findings ?? []).flatMap((finding) => (finding.location ? [finding.location] : [])),
      ...(this.store.$incident()?.location ? [this.store.$incident()!.location!] : []),
    ];
    const map = this.mapView();
    if (!points.length || !map) return Promise.resolve(null);
    const lats = points.map((p) => p.lat);
    const lngs = points.map((p) => p.lng);
    const [minLat, maxLat, minLng, maxLng] = [Math.min(...lats), Math.max(...lats), Math.min(...lngs), Math.max(...lngs)];
    const padLat = Math.max((maxLat - minLat) * 0.15, 0.002);
    const padLng = Math.max((maxLng - minLng) * 0.15, 0.002);
    return map.vectorContext({ minLat: minLat - padLat, maxLat: maxLat + padLat, minLng: minLng - padLng, maxLng: maxLng + padLng }, level);
  };

  protected readonly $tracks = computed<MapTrack[]>(() =>
    this.store.$positions().map((item) => ({ id: item.teamId, points: item.track.map((p) => ({ lat: p.lat, lng: p.lng })), tone: this.#teamTone(item.teamId) })),
  );

  protected readonly $title = computed(() => {
    const incident = this.store.$incident();
    const type = incident?.confirmedType ?? incident?.type ?? incident?.preliminaryType;
    return type ? `${type.code} ${type.name}` : 'Búsqueda de personas';
  });
  protected readonly $subtitle = computed(() => {
    const incident = this.store.$incident();
    if (!incident) return 'Búsqueda de personas';
    const commander = incident.commander ? ` · Mando: ${incident.commander.roleName ? incident.commander.roleName + ' ' : ''}${incident.commander.name}` : ' · Sin oficial a cargo';
    return `${incident.isDrill ? 'Simulacro S-' : 'Emergencia '}${incident.number} · ${incident.address.label ?? 'Punto en el mapa'}${commander}`;
  });

  /** Contrato 59: el mapa de calor de la cobertura, encendido por defecto. */
  protected readonly $showCoverage = signal(true);
  // ---------- Dónde buscar (contrato 64) ----------
  /** Los círculos de probabilidad en el mapa, encendidos por defecto. */
  protected readonly $showRings = signal(true);
  /** No en la búsqueda de apoyo (la dirige el otro cuerpo) ni sin permiso: el store la deja en `null`. */
  protected readonly $suggestions = computed(() => (this.store.$board()?.support ? null : this.store.$suggestions()));
  protected readonly $shapes = computed(() => [
    ...(this.$showCoverage() ? this.store.$coverageShapes() : []),
    ...(this.$showRings() && this.$suggestions() ? this.store.$ringShapes() : []),
    ...(this.$showAerial() ? this.store.$flightShapes() : []),
  ]);
  protected readonly $startPreset = signal<SuggestionStartPreset | null>(null);
  /** El sector que se acepta: la hoja del equipo nuevo lo trae elegido. */
  protected readonly $presetSectorId = signal<string | null>(null);
  /** El sector que se descarta. */
  protected readonly $dismissPick = signal<SuggestionPick | null>(null);
  protected readonly $deciding = signal(false);
  protected readonly $dismissProblem = signal<string | null>(null);
  /** Los sectores con su porcentaje recorrido en la etiqueta («A1 · Cubierto · 62 %»). */
  protected readonly $areas = computed(() => {
    const coverage = this.store.$sectorCoverage();
    return toMapAreas(this.store.$board()?.sectors ?? [], this.$sector()?.id ?? null).map((area) => {
      const sector = coverage.get(area.id);
      return sector && this.store.$coverage()?.computedAt ? { ...area, label: `${area.label} · ${sector.pct} %` } : area;
    });
  });
  protected readonly $counts = computed(() => {
    const sectors = this.store.$board()?.sectors ?? [];
    return this.statuses.map((status) => ({ status, count: sectors.filter((sector) => sector.status === status).length })).filter((item) => item.count);
  });
  protected readonly $center = computed<MapPoint>(() => this.store.$board()?.commandPost?.location ?? this.store.$incident()?.location ?? environment.mapDefaultCenter);
  // ---------- Material aéreo (contrato 65) ----------
  /** Los vuelos (punteados) y las fotos con punto en el mapa, encendidos por defecto. */
  protected readonly $showAerial = signal(true);
  /** Leen el material el puesto y la central; si el backend dice que no (403), la sección no se muestra. */
  protected readonly $canReview = computed(() => (this.store.$canCommand() || this.isCentral) && !this.store.$aerialDenied());
  protected readonly airspaceText = airspaceText;
  protected readonly $drone = signal<SearchDrone | null>(null);
  protected readonly $takeoffTeamId = signal<string | null>(null);
  protected readonly $flightClose = signal<Readonly<{ flight: SearchFlight; mode: FlightCloseMode }> | null>(null);
  /** El vuelo abierto en «Subir material», buscado en el material para que llegue actualizado. */
  readonly #uploadFlightId = signal<string | null>(null);
  protected readonly $uploadFlight = computed(() => this.store.$aerial()?.flights.find((flight) => flight.id === this.#uploadFlightId()) ?? null);
  protected readonly $mediaFilter = signal<AerialMediaFilter | null>(null);
  protected readonly $reviewRequest = signal<AerialReviewRequest | null>(null);
  protected readonly $reviewHidden = signal(false);
  protected readonly $reviewPoint = signal<MapPoint | null>(null);
  /** Sube con cada revisión: la galería vuelve a leer. */
  protected readonly $reviewed = signal(0);
  protected readonly $holdReason = signal('');
  protected readonly $inFlight = computed(() => (this.store.$board()?.aerial.flightsInProgress ?? []).map((flight) => inFlightText(flight, this.$now())));
  /** Los equipos dron propios que pueden despegar, con su sector, su cámara y la altura de su último vuelo. */
  protected readonly $flightTeams = computed<FlightTeamOption[]>(() => {
    const aerial = this.store.$aerial();
    const teams = this.store.$board()?.teams ?? [];
    return (aerial?.drones ?? [])
      .filter((drone) => !drone.tenant)
      .map((drone) => ({
        id: drone.teamId,
        name: drone.teamName,
        sectorId: teams.find((team) => team.id === drone.teamId)?.sectorId ?? null,
        camera: drone.camera,
        altitude: aerial?.flights.find((flight) => flight.teamId === drone.teamId)?.altitudeMeters ?? null,
        notice: drone.notice,
      }));
  });
  protected readonly $droneCrew = computed<DroneCrewOption[]>(() => {
    const teamId = this.$drone()?.teamId;
    return (this.store.$board()?.personnel.people ?? []).filter((person) => person.teamId === teamId && !person.checkedOutAt).map((person) => ({ id: person.id, name: person.name ?? 'Invitado' }));
  });
  protected readonly $reviewerPeople = computed<ReviewerOption[]>(() =>
    (this.store.$board()?.personnel.people ?? []).filter((person) => !!person.firefighterId && !!person.name).map((person) => ({ firefighterId: person.firefighterId!, name: person.name! })),
  );
  protected readonly $currentReviewers = computed<ReviewerOption[]>(() => (this.store.$aerial()?.reviewers ?? []).map((reviewer) => ({ firefighterId: reviewer.firefighterId, name: reviewer.name })));
  protected readonly $sectorCodes = computed<Record<string, string>>(() => Object.fromEntries((this.store.$board()?.sectors ?? []).map((sector) => [sector.id, sector.code])));

  protected readonly $markers = computed<MapMarker[]>(() => {
    const markers: MapMarker[] = [];
    const incident = this.store.$incident();
    const post = this.store.$board()?.commandPost;
    if (incident?.location) markers.push({ id: 'incident', kind: 'incident', point: incident.location, label: `${incident.isDrill ? 'S-' : ''}${incident.number}`, title: `${incident.isDrill ? 'Simulacro S-' : 'Emergencia '}${incident.number}`, tone: 'alarm' });
    if (post) markers.push({ id: 'post', kind: 'station', point: post.location, label: 'PC', title: `Puesto de mando${post.reference ? ': ' + post.reference : ''}`, tone: 'info' });
    for (const person of incident?.missingPersons ?? []) {
      if (person.lastSeen.location) markers.push({ id: `seen-${person.id}`, kind: 'station', point: person.lastSeen.location, label: 'Visto', title: `Última vez vista: ${person.fullName ?? 'persona buscada'}`, tone: 'warning' });
    }
    const board = this.store.$board();
    for (const finding of board?.findings ?? []) {
      if (finding.state === 'VOIDED' || !finding.location) continue;
      const alive = finding.outcome === 'FOUND_ALIVE';
      markers.push({ id: `finding-${finding.id}`, kind: 'station', point: finding.location, label: alive ? 'Hallazgo con vida' : 'Hallazgo', title: findingOutcomeLabel(finding.outcome, finding.condition), tone: alive ? 'success' : 'alarm' });
    }
    // Contrato 64: el punto de partida cuando no es el último punto visto (ese ya va como «Visto»).
    for (const suggestion of this.$suggestions()?.suggestions ?? []) {
      const start = suggestion.start;
      if (!start?.point || start.kind === 'LAST_SEEN') continue;
      markers.push({ id: `start-${suggestion.id}`, kind: 'station', point: start.point, label: 'Partida', title: `Punto de partida: ${start.kind === 'CLUE' ? 'indicio verificado' : 'último punto conocido'}`, tone: 'info' });
    }
    for (const clue of board?.clues ?? []) {
      markers.push({ id: `clue-${clue.id}`, kind: 'station', point: clue.location, label: CLUE_TYPE_LABELS[clue.type], title: `Indicio: ${CLUE_TYPE_LABELS[clue.type]} · ${CLUE_STATUS_LABELS[clue.status]}`, tone: clue.status === 'VERIFIED' ? 'success' : clue.status === 'DISCARDED' ? 'inactive' : 'warning' });
    }
    if (this.$showAerial()) markers.push(...this.store.$photoMarkers());
    for (const item of this.store.$positions()) {
      const team = board?.teams.find((t) => t.id === item.teamId);
      if (!item.position || !team) continue;
      const minutes = Math.max(0, Math.round((this.$now().getTime() - new Date(item.position.at).getTime()) / 60_000));
      markers.push({ id: `team-${team.id}`, kind: 'vehicle', point: item.position, label: team.name, title: `Equipo ${team.name} · hace ${minutes} min`, tone: this.#teamTone(team.id) === 'alarm' ? 'alarm' : 'info' });
    }
    return markers;
  });

  constructor() {
    effect(() => {
      const id = this.incidentId();
      untracked(() => {
        this.store.$incidentId.set(id);
        this.$qr.set(null);
      });
    });
    // Quien dirige ve el QR para que entren y salgan: se pide una vez.
    effect(() => {
      if (this.store.$canCommand() && !untracked(() => this.$qr())) untracked(() => this.loadQr());
    });
    const clock = setInterval(() => this.$now.set(new Date()), 30_000);
    inject(DestroyRef).onDestroy(() => clearInterval(clock));
  }

  protected back() {
    const id = this.incidentId();
    void this.#router.navigateByUrl(this.isCentral ? '/dispatch' : `/officer/${id}`);
  }

  // ---------- Mapa: dibujar sectores y mover el puesto ----------
  protected startDraw() {
    this.$draft.set([]);
    this.$sector.set(null);
    this.$mode.set('draw');
  }

  protected cancelMode() {
    this.$mode.set('idle');
    this.$draft.set([]);
  }

  protected undoPoint() {
    this.$draft.update((points) => points.slice(0, -1));
  }

  /** Tocar un indicio en el mapa abre su detalle. */
  protected markerClicked(id: string) {
    if (id.startsWith('clue-')) this.$clueId.set(id.slice(5));
    if (id.startsWith('aerial-') && this.$canReview()) this.openMedia(id.slice(7));
  }

  protected picked(point: MapPoint) {
    if (this.$mode() === 'draw') return this.$draft.update((points) => [...points, point]);
    if (this.$mode() === 'finding') {
      this.$mode.set('idle');
      this.$findingPoint.set(point);
      this.$correcting.set(null);
      this.$sheet.set('finding');
      return;
    }
    if (this.$mode() === 'clue') {
      this.$mode.set('idle');
      this.$cluePoint.set(point);
      this.$sheet.set('new-clue');
      return;
    }
    if (this.$mode() === 'post') {
      this.$mode.set('idle');
      this.#setPost(point, 'MAP', null);
    }
    if (this.$mode() === 'aerial-point') {
      this.$mode.set('idle');
      this.$reviewPoint.set(point);
      this.$reviewHidden.set(false);
      return;
    }
    if (this.$mode() === 'start') {
      this.$mode.set('idle');
      this.$startPreset.update((preset) => (preset ? { ...preset, kind: 'LAST_KNOWN', point } : preset));
      this.$sheet.set('start');
    }
  }

  protected finishDraw(sheet: 'sector' | 'grid') {
    if (this.$draft().length < 3) return this.#toast.show('Marca al menos 3 puntos en el mapa.', 'warning');
    this.$sector.set(null);
    this.$sheet.set(sheet);
  }

  protected openSector(id: string) {
    if (this.$mode() !== 'idle') return;
    const sector = this.store.$board()?.sectors.find((item) => item.id === id) ?? null;
    if (!sector) return;
    this.$sector.set(sector);
    this.$sheet.set('sector');
  }

  protected sheetSaved() {
    this.$sheet.set(null);
    this.$sector.set(null);
    this.$team.set(null);
    if (this.$mode() === 'draw') this.cancelMode();
    this.store.refresh();
  }

  protected closeSheet() {
    this.$sheet.set(null);
    this.$sector.set(null);
    this.$team.set(null);
  }

  // ---------- Material aéreo (contrato 65) ----------
  protected openMedia(mediaId: string) {
    this.$reviewPoint.set(null);
    this.$reviewHidden.set(false);
    this.$reviewRequest.set({ mode: 'media', mediaId });
  }

  protected openQueue(sectorId: string | null = null) {
    this.$mediaFilter.set(null);
    this.$reviewPoint.set(null);
    this.$reviewHidden.set(false);
    this.$reviewRequest.set({ mode: 'queue', sectorId });
  }

  protected closeReview() {
    this.$reviewRequest.set(null);
    this.$reviewHidden.set(false);
    if (this.$mode() === 'aerial-point') this.cancelMode();
  }

  protected reviewChanged() {
    this.$reviewed.update((n) => n + 1);
    this.store.refreshAerial();
  }

  /** «Posible indicio» sin punto: la hoja se esconde (sin soltar la reserva) para tocar el mapa. */
  protected pickReviewPoint() {
    this.$reviewHidden.set(true);
    this.$mode.set('aerial-point');
  }

  protected cancelReviewPoint() {
    this.$mode.set('idle');
    this.$reviewHidden.set(false);
  }

  protected openClueFromReview(clueId: string) {
    this.closeReview();
    this.$clueId.set(clueId);
  }

  /** Desde la hoja de un indicio que salió del material aéreo. */
  protected openAerialFromClue(mediaId: string) {
    this.$clueId.set(null);
    this.openMedia(mediaId);
  }

  protected openTakeoff(teamId: string | null) {
    this.$takeoffTeamId.set(teamId);
    this.$sheet.set('flight');
  }

  protected flightSaved(flight: SearchFlight) {
    this.$sheet.set(null);
    this.#toast.show(flight.status === 'IN_FLIGHT' ? `${flight.teamName} despegó${flight.sectorCode ? ' en ' + flight.sectorCode : ''}. Queda en la bitácora.` : `Vuelo de ${flight.teamName} guardado. Sube su registro y su material.`, 'success');
    this.store.refreshAerial();
    if (flight.status !== 'IN_FLIGHT') this.openUpload(flight);
  }

  protected openFlightClose(value: Readonly<{ flight: SearchFlight; mode: FlightCloseMode }>) {
    this.$flightClose.set(value);
    this.$sheet.set('flight-close');
  }

  protected flightClosed(flight: SearchFlight) {
    const mode = this.$flightClose()?.mode;
    this.$sheet.set(null);
    this.#toast.show(mode === 'abort' ? `Vuelo de ${flight.teamName} abortado.` : mode === 'report' ? 'Guardado como lo informó el piloto.' : `${flight.teamName} aterrizó. Sube su registro y su material.`, 'success');
    this.store.refreshAerial();
    if (mode === 'land') this.openUpload(flight);
  }

  protected openUpload(flight: SearchFlight) {
    this.#uploadFlightId.set(flight.id);
    this.$sheet.set('upload');
  }

  protected openDrone(drone: SearchDrone) {
    this.$drone.set(drone);
    this.$sheet.set('drone');
  }

  protected droneSaved() {
    this.$sheet.set(null);
    this.#toast.show('Datos del dron guardados.', 'success');
    this.store.refreshAerial();
  }

  protected reviewersSaved() {
    this.$sheet.set(null);
    this.#toast.show('Revisores guardados. Lo ven en su búsqueda del celular.', 'success');
    this.store.refreshAerial();
  }

  protected openHold() {
    this.$holdReason.set('');
    this.$sheet.set('hold');
  }

  /** «Detener vuelos»: push urgente a los pilotos y la franja en el tablero. */
  protected hold() {
    if (this.$busy()) return;
    this.$busy.set(true);
    this.#api.holdAirspace(this.incidentId(), this.$holdReason().trim() || null).subscribe({
      next: () => {
        this.$busy.set(false);
        this.$sheet.set(null);
        this.#toast.show('Vuelos detenidos: les llegó el aviso urgente a los pilotos.', 'success');
        this.store.refreshAerial();
      },
      error: (error) => {
        this.$busy.set(false);
        const { code, details } = readApiError(error);
        this.#toast.show(aerialErrorText(code, details), 'error');
      },
    });
  }

  protected async releaseAirspace() {
    const accepted = await this.#confirm.ask({ title: 'Reanudar vuelos', message: 'Los pilotos reciben el aviso «Vuelos reanudados». Queda en la bitácora.', confirmText: 'Reanudar vuelos' });
    if (!accepted) return;
    this.#api.releaseAirspace(this.incidentId()).subscribe({
      next: () => {
        this.#toast.show('Vuelos reanudados.', 'success');
        this.store.refreshAerial();
      },
      error: (error) => {
        const { code, details } = readApiError(error);
        this.#toast.show(aerialErrorText(code, details), 'error');
      },
    });
  }

  // ---------- Dónde buscar (contrato 64) ----------
  /** «Cambiar partida o terreno»: la hoja trae lo vigente de esa persona. */
  protected openStart(missingPersonId: string) {
    const suggestion = this.store.$suggestions()?.suggestions.find((item) => item.missingPersonIds.includes(missingPersonId));
    const start = suggestion?.start;
    this.$startPreset.set({
      missingPersonId,
      kind: start?.kind ?? 'LAST_SEEN',
      point: start?.kind === 'LAST_KNOWN' ? start.point : null,
      clock: start?.kind === 'LAST_KNOWN' && start.at ? searchClock(start.at) : '',
      clueId: start?.clueId ?? null,
      terrain: suggestion?.terrain.source === 'COMMAND' ? suggestion.terrain.type : 'AUTO',
    });
    this.$sheet.set('start');
  }

  /** Desde la hoja del indicio: el punto de partida con ese indicio elegido. */
  protected startFromClue(clueId: string) {
    const first = this.$findingPersons()[0];
    if (!first) return this.#toast.show('Nadie está siendo buscado ahora.', 'warning');
    this.$clueId.set(null);
    this.openStart(first.id);
    this.$startPreset.update((preset) => (preset ? { ...preset, kind: 'CLUE', clueId } : preset));
  }

  /** La hoja se cierra para tocar el mapa y vuelve a abrirse con el punto. */
  protected pickStartPoint(preset: SuggestionStartPreset) {
    this.$startPreset.set(preset);
    this.$sheet.set(null);
    this.$mode.set('start');
  }

  protected startSaved(suggestions: SearchSuggestions) {
    this.$sheet.set(null);
    this.store.$suggestions.set(suggestions);
    this.#toast.show('Punto de partida guardado. La sugerencia ya está recalculada.', 'success');
  }

  /** Aceptar no asigna nada: queda en la bitácora y se abre la hoja del equipo con ese sector elegido. */
  protected acceptSuggestion(pick: SuggestionPick) {
    if (this.$deciding()) return;
    this.#decide(pick, { decision: 'ACCEPT' }, () => {
      this.#toast.show(`${pick.code} aceptado: queda en la bitácora. Asígnale un equipo.`, 'success');
      this.$team.set(null);
      this.$presetSectorId.set(pick.sectorId);
      this.$sheet.set('team');
    });
  }

  protected openDismiss(pick: SuggestionPick) {
    this.$dismissPick.set(pick);
    this.$dismissProblem.set(null);
    this.$sheet.set('dismiss-sector');
  }

  protected confirmDismiss({ reason, note }: SuggestionDismissInput) {
    const pick = this.$dismissPick();
    if (!pick || this.$deciding()) return;
    this.#decide(pick, { decision: 'DISMISS', reason, note }, () => {
      this.$sheet.set(null);
      this.#toast.show(`${pick.code} descartado por 60 minutos.`, 'success');
    });
  }

  /** Un id por intento (idempotente si se reintenta la misma). Si la sugerencia cambió, se muestra la nueva. */
  #decide(pick: SuggestionPick, body: Readonly<{ decision: 'ACCEPT' | 'DISMISS'; reason?: SuggestionDismissInput['reason']; note?: string | null }>, done: () => void) {
    this.$deciding.set(true);
    this.$dismissProblem.set(null);
    this.#api.decideSuggestion(this.incidentId(), pick.suggestionId, { id: crypto.randomUUID(), sectorId: pick.sectorId, ...body }).subscribe({
      next: () => {
        this.$deciding.set(false);
        this.store.refreshSuggestions();
        done();
      },
      error: (error) => {
        this.$deciding.set(false);
        const { code, details, status } = readApiError(error);
        if (code === 'SUGGESTION_STALE' || code === 'SECTOR_NOT_IN_SUGGESTION') {
          const current = details['current'] as SearchSuggestions | undefined;
          if (current?.suggestions) this.store.$suggestions.set(current);
          else this.store.refreshSuggestions();
          if (this.$sheet() === 'dismiss-sector') this.$sheet.set(null);
          return this.#toast.show(suggestionErrorText(code, details), 'warning');
        }
        const text = status === 0 || status === -1 ? 'No hay conexión. Inténtalo de nuevo.' : suggestionErrorText(code, details);
        if (this.$sheet() === 'dismiss-sector') this.$dismissProblem.set(text);
        else this.#toast.show(text, 'error');
      },
    });
  }

  protected async postHere() {
    this.$busy.set(true);
    try {
      const { coords } = await Geolocation.getCurrentPosition({ enableHighAccuracy: true, timeout: 15_000, maximumAge: 0 });
      this.#setPost({ lat: coords.latitude, lng: coords.longitude }, 'GPS', Math.round(coords.accuracy ?? 0) || null);
    } catch {
      this.$busy.set(false);
      this.#toast.show('No pudimos leer el GPS. Marca el puesto tocando el mapa.', 'warning');
      this.$mode.set('post');
    }
  }

  #setPost(location: MapPoint, source: 'GPS' | 'MAP', accuracyMeters: number | null) {
    const reference = this.store.$board()?.commandPost?.reference ?? null;
    this.$busy.set(true);
    this.#api.setCommandPost(this.incidentId(), { id: crypto.randomUUID(), location, source, accuracyMeters, reference, occurredAt: new Date().toISOString() }).subscribe({
      next: () => {
        this.$busy.set(false);
        this.#toast.show(source === 'GPS' ? `Puesto de mando aquí${accuracyMeters ? ` (± ${accuracyMeters} m)` : ''}.` : 'Puesto de mando marcado.');
        this.store.refresh();
      },
      error: (error) => {
        this.$busy.set(false);
        this.#toast.show(searchErrorText(readApiError(error).code), 'error');
      },
    });
  }

  protected correctFinding(finding: MissingPersonFinding) {
    this.$correcting.set(finding);
    this.$findingPoint.set(null);
    this.$sheet.set('finding');
  }

  protected confirmFinding(finding: MissingPersonFinding) {
    this.#api.reviewFinding(this.incidentId(), finding.missingPersonId, { id: crypto.randomUUID(), action: 'CONFIRM' }).subscribe({
      next: () => {
        this.#toast.show('Hallazgo confirmado.');
        this.store.refresh();
      },
      error: (error) => this.#toast.show(searchErrorText(readApiError(error).code), 'error'),
    });
  }

  protected async voidFinding(finding: MissingPersonFinding) {
    const accepted = await this.#confirm.ask({
      title: 'Anular el hallazgo',
      message: 'Úsalo solo si fue un error: la persona vuelve a «buscada» y la búsqueda sigue. Queda en el historial.',
      confirmText: 'Anular hallazgo',
      destructive: true,
    });
    if (!accepted) return;
    this.#api.reviewFinding(this.incidentId(), finding.missingPersonId, { id: crypto.randomUUID(), action: 'VOID' }).subscribe({
      next: () => {
        this.#toast.show('Hallazgo anulado: la búsqueda sigue.');
        this.store.refresh();
      },
      error: (error) => this.#toast.show(searchErrorText(readApiError(error).code), 'error'),
    });
  }

  protected openDemobilize() {
    const found = this.store.$board()?.findings.some((finding) => finding.state !== 'VOIDED');
    this.$demobilizeReason.set(found ? 'FINDING' : 'SUSPENDED');
    this.$demobilizeNote.set('');
    this.$demobilizeResumes.set('');
    this.$sheet.set('demobilize');
  }

  protected demobilize() {
    this.$busy.set(true);
    const resumesAt = this.$demobilizeReason() === 'SUSPENDED' ? resumesAtFromClock(this.$demobilizeResumes()) : null;
    this.#api.demobilize(this.incidentId(), this.$demobilizeReason(), this.$demobilizeNote().trim() || null, resumesAt).subscribe({
      next: () => {
        this.$busy.set(false);
        this.$sheet.set(null);
        this.#toast.show(`Desmovilización enviada: les llegó un aviso a las ${this.$inFieldCount()} personas en terreno para volver al puesto.`);
        this.store.refresh();
      },
      error: (error) => {
        this.$busy.set(false);
        this.#toast.show(searchErrorText(readApiError(error).code), 'error');
      },
    });
  }

  protected async resume() {
    const accepted = await this.#confirm.ask({ title: 'Reanudar la búsqueda', message: 'Se quita la desmovilización. Queda en la bitácora.', confirmText: 'Reanudar' });
    if (!accepted) return;
    this.#api.resume(this.incidentId(), null).subscribe({
      next: () => {
        this.#toast.show('Búsqueda reanudada.');
        this.store.refresh();
      },
      error: (error) => this.#toast.show(searchErrorText(readApiError(error).code), 'error'),
    });
  }

  // ---------- Búsqueda conjunta (contrato 62) ----------
  protected when(iso: string) {
    return familyWhen(iso);
  }

  /** «Apoyo a Cuerpo A · Búsqueda N° 45». */
  protected supportTitle(support: SearchSupportResponseDto): string {
    return `Apoyo a ${support.fromTenant.name} · Búsqueda ${support.drill ? 'S-' : 'N° '}${support.incidentNumber}`;
  }

  protected supportLines(support: SearchSupportResponseDto): string[] {
    return [
      support.commanderName ? `Mando: ${support.commanderName}` : 'Sin mando informado',
      support.radioChannel ? `Canal: ${support.radioChannel}` : null,
      support.reportIntervalMinutes ? `Reportes cada ${support.reportIntervalMinutes} min` : null,
      support.commandPost ? 'Puesto de mando marcado en el mapa' : null,
    ].filter((line): line is string => !!line);
  }

  protected supportDemobilization(support: SearchSupportResponseDto): string {
    const demobilization = support.demobilization;
    if (!demobilization) return '';
    const at = new Date(demobilization.at).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', hour12: false });
    const head = demobilization.reason === 'FINDING' ? `${support.fromTenant.name} desmovilizó por hallazgo a las ${at}` : demobilization.reason === 'SUSPENDED' ? `${support.fromTenant.name} suspendió la búsqueda a las ${at}` : `${support.fromTenant.name} desmovilizó a las ${at}`;
    return [head, demobilization.resumesAt ? `se retoma ${familyWhen(demobilization.resumesAt)}` : null, demobilization.note, 'Tu gente vuelve al puesto de mando y registra su salida.'].filter(Boolean).join(' · ');
  }

  /**
   * Libera un equipo de otro cuerpo. El equipo no trae su pedido: se busca entre los pedidos de búsqueda abiertos a
   * ese cuerpo (si hay más de uno, «Pedir más», se prueba con el siguiente).
   */
  protected async releaseTeam(team: SearchTeam) {
    const tenant = team.tenant;
    if (!tenant) return;
    const accepted = await this.#confirm.ask({
      title: `Liberar al equipo ${team.name}`,
      message: `Deja la búsqueda y queda sin sector. La central y el jefe de ${tenant.name} reciben el aviso para registrar la salida.`,
      confirmText: 'Liberar',
    });
    if (!accepted) return;
    this.#mutualAid.incidentRequests(this.incidentId()).subscribe({
      next: (requests) => {
        const ids = requests.filter((request) => request.kind === 'SEARCH' && request.tenant.id === tenant.id && request.answer?.decision === 'ACCEPT' && request.status !== 'ENDED' && request.status !== 'CANCELLED').map((request) => request.id);
        this.#releaseWith(ids, team);
      },
      error: (error) => this.#toast.show(mutualAidErrorText(error, 'No se pudo liberar. Inténtalo de nuevo.'), 'error'),
    });
  }

  #releaseWith(ids: readonly string[], team: SearchTeam) {
    const [first, ...rest] = ids;
    if (!first) return this.#toast.show('Ese apoyo ya terminó.', 'warning');
    this.#mutualAid.releaseSearchTeam(first, team.id).subscribe({
      next: () => {
        this.#toast.show(`${team.name} liberado. Su cuerpo recibió el aviso.`, 'success');
        this.store.refresh();
      },
      error: (error) => {
        if (readApiError(error).status === 404 && rest.length) return this.#releaseWith(rest, team);
        this.#toast.show(mutualAidErrorText(error, 'No se pudo liberar. Inténtalo de nuevo.'), 'error');
        this.store.refresh();
      },
    });
  }

  // ---------- Equipos, reportes y personal ----------
  /** Atrasado o pidiendo apoyo: en rojo en el mapa. */
  #teamTone(teamId: string): 'alarm' | 'info' {
    const team = this.store.$board()?.teams.find((t) => t.id === teamId);
    return team && (team.needsSupport || team.overdue) ? 'alarm' : 'info';
  }

  protected requestReport(team: SearchTeam) {
    this.#api.requestReport(this.incidentId(), team.id).subscribe({
      next: (result) => {
        this.#toast.show(result.pushed ? `Se pidió reporte a ${team.name}: le llegó al celular.` : `Se pidió reporte a ${team.name}. Su jefe no tiene la app con avisos: lo verá al abrirla.`, result.pushed ? 'success' : 'warning');
        this.store.refresh();
      },
      error: (error) => this.#toast.show(searchErrorText(readApiError(error).code), 'error'),
    });
  }

  // ---------- Relevos y recorridos (contrato 38) ----------
  /** El equipo a descanso o de vuelta: el `PUT` del equipo con su estado; el sector se queda con el equipo. */
  protected restTeam({ team, resting }: Readonly<{ team: SearchTeam; resting: boolean }>) {
    this.#api
      .saveTeam(this.incidentId(), team.id, {
        name: team.name,
        type: team.type,
        status: resting ? 'RESTING' : 'ACTIVE',
        sectorId: team.sectorId,
        memberPersonIds: [...team.memberPersonIds],
        leaderPersonId: team.leaderPersonId,
        version: team.version,
      })
      .subscribe({
        next: () => {
          this.#toast.show(resting ? `${team.name} a descanso. Su sector sigue asignado: cámbialo en «Editar» si otro equipo lo toma.` : `${team.name} vuelve al terreno.`, 'success');
          this.store.refresh();
        },
        error: (error) => {
          const { code, details } = readApiError(error);
          this.#toast.show(searchErrorText(code, details), 'error');
          this.store.refresh();
        },
      });
  }

  /** Una persona sola a descanso o de vuelta: sale de su equipo (si era jefe, el equipo queda sin jefe). */
  protected async restPerson({ person, resting }: Readonly<{ person: SearchPerson; resting: boolean }>) {
    const name = person.name ?? 'el invitado';
    if (resting && person.teamId) {
      const leader = person.isTeamLeader ? ' Era el jefe: el equipo queda sin jefe.' : '';
      const accepted = await this.#confirm.ask({ title: `${name} a descanso`, message: `Sale de su equipo mientras descansa.${leader}`, confirmText: 'A descanso' });
      if (!accepted) return;
    }
    this.#api.rest(this.incidentId(), person.id, resting).subscribe({
      next: (result) => {
        const warned = result.warnings.length;
        this.#toast.show(warned ? 'Ya estaba así: no cambió nada.' : resting ? `${name} a descanso.` : `${name} vuelve al terreno.`, warned ? 'warning' : 'success');
        this.store.refresh();
      },
      error: (error) => this.#toast.show(searchErrorText(readApiError(error).code), 'error'),
    });
  }

  /** Todos los puntos de los recorridos, en GPX, para analizar la búsqueda en otro programa. */
  protected downloadTracks() {
    if (this.$downloading()) return;
    this.$downloading.set(true);
    const incident = this.store.$incident();
    this.#api.tracksGpx(this.incidentId()).subscribe({
      next: (blob) => {
        this.$downloading.set(false);
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `recorridos-${incident?.isDrill ? 'S-' : ''}${incident?.number ?? 'busqueda'}.gpx`;
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        this.#toast.show('Recorridos descargados (GPX).', 'success');
      },
      error: (error) => {
        this.$downloading.set(false);
        const { code, details, status } = readApiError(error);
        this.#toast.show(status === 404 ? 'Todavía no hay recorridos: se guardan mientras un jefe de equipo comparte su ubicación.' : searchErrorText(code, details), 'error');
      },
    });
  }

  protected openTeam(team: SearchTeam | null) {
    this.$presetSectorId.set(null);
    this.$team.set(team);
    this.$sheet.set('team');
  }

  protected loadQr(regenerate = false) {
    const request = regenerate ? this.#api.regenerateQr(this.incidentId()) : this.#api.qr(this.incidentId());
    request.subscribe({
      next: (qr) => {
        this.$qr.set(qr);
        if (regenerate) this.#toast.show('QR nuevo. El anterior ya no sirve para entrar; para salir, sí.');
      },
      error: (error) => this.#toast.show(searchErrorText(readApiError(error).code), 'error'),
    });
  }

  protected async regenerateQr() {
    const accepted = await this.#confirm.ask({
      title: 'Regenerar el QR',
      message: 'El QR impreso o mostrado hasta ahora deja de servir para entrar. Úsalo si se filtró o se perdió.',
      confirmText: 'Regenerar',
    });
    if (accepted) this.loadQr(true);
  }

  protected async checkOut(person: SearchPerson) {
    const name = person.name ?? 'el invitado';
    const accepted = await this.#confirm.ask({ title: `Marcar la salida de ${name}`, message: 'Queda fuera de terreno y deja su equipo. Queda en la bitácora.', confirmText: 'Marcar salida' });
    if (!accepted) return;
    this.#api.checkIn(this.incidentId(), { id: crypto.randomUUID(), direction: 'OUT', occurredAt: new Date().toISOString(), personId: person.id }).subscribe({
      next: (result) => {
        const warning = result.warnings[0];
        this.#toast.show(warning ? CHECK_IN_WARNING_LABELS[warning] : `Salida de ${name} registrada.`, warning ? 'warning' : 'success');
        this.store.refresh();
      },
      error: (error) => this.#toast.show(searchErrorText(readApiError(error).code), 'error'),
    });
  }
}
