import { ActivatedRoute, Router } from '@angular/router';
import { IncidentMutualAidComponent, IncomingMutualAidComponent } from 'src/app/shared/mutual-aid';
import { CentralContingencyComponent } from './contingency/central-contingency.component';
import { incidentNumberLabel, incidentTitle } from 'src/app/shared/drills';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, signal, untracked, viewChild } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { filter, finalize, forkJoin, map, Observable, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { AccessService } from 'src/app/core/permissions';
import { RealtimeService } from 'src/app/core/services/realtime';
import { ThemeService } from 'src/app/core/services/theme.service';
import { WhoamiService } from 'src/app/core/services/whoami';
import { readApiError } from 'src/app/core/utils';
import { AuthService } from 'src/app/modules/auth/pages/data-access';
import { AvailabilityBoard } from 'src/app/modules/kiosk/data-access';
import { missingPersonName, MissingPersonsSectionComponent } from 'src/app/shared/missing-persons';
import { findingOutcomeLabel } from 'src/app/shared/searches';
import { AED_STATUS_LABELS, aedOpenNow, AedsApi, AedStatusReport, AedStatusSheetComponent, AedStatusView, AedsStore, hoursText, nearbyAedIds, toMapAeds } from 'src/app/shared/aeds';
import { HydrantsApi, HydrantStatusReport, HydrantStatusSheetComponent, HydrantStatusView, HydrantsStore, nearbyIds, toMapHydrants } from 'src/app/shared/hydrants';
import { environment } from 'src/environments/environment';
import {
  ButtonComponent,
  CentralHeaderComponent,
  CentralNavItem,
  CheckboxComponent,
  ChipComponent,
  ChoiceChipComponent,
  HYDRANT_STATUS_TEXT,
  FieldComponent,
  FormSheetComponent,
  IconComponent,
  InputComponent,
  MapComponent,
  MapMarker,
  MapPoint,
  NoticeComponent,
  OptionCardComponent,
  RadioComponent,
  SectionLabelComponent,
  SegmentedComponent,
  SegmentedOption,
  ToastService,
  TplOps3colComponent,
  SKELETONS,
} from 'src/ui';
import {
  AGENCY_LABELS,
  CENTRAL_NAV,
  companyLabel,
  DISPATCH_STATUS_LABELS,
  DISPATCH_STATUS_OPTIONS,
  DISPATCH_STATUS_WARNING_LABELS,
  DISPATCH_WARNING_LABELS,
  AvailabilityBoardApi,
  DispatchBoardApi,
  DispatchDetail,
  DispatchMode,
  DispatchStatusChange,
  FleetVehicle,
  IncidentDetail,
  IncidentEvent,
  IncidentStatus,
  IncidentSummary,
  NewCallApi,
  TenantSettings,
} from '../../data-access';
import { EventInput, EventLogComponent } from './ui/event-log.component';
import { FleetStripComponent } from './ui/fleet-strip.component';
import { IncidentDetailComponent } from './ui/incident-detail.component';
import { CentralVictimsComponent } from './ui/central-victims.component';
import { IncidentSummaryCardComponent } from './ui/incident-summary-card.component';
import { ResponseCapacityComponent } from './ui/response-capacity.component';
import { CommanderSheetComponent } from './ui/commander-sheet.component';
import { FieldNoteSheetComponent } from 'src/app/shared/premises';
import { IncidentAttendanceComponent } from 'src/app/modules/attendance/ui/incident-attendance.component';
import { ShiftPendingComponent } from './ui/shift-pending.component';

const REFRESH_MS = 5000;
type AgencyLine = IncidentDetail['agencyNotifications'][number];

const REJECTION_LABELS: Record<string, string> = {
  INCIDENT_NOT_FOUND: 'la emergencia ya no existe',
  INCIDENT_CLOSED: 'la emergencia ya se cerró',
  VEHICLE_NOT_DISPATCHED: 'ese carro no está despachado a esta emergencia',
  AMENDED_EVENT_NOT_FOUND: 'no se encontró el registro que corrige',
  INVALID_OCCURRED_AT: 'la hora no es válida',
  ID_CONFLICT: 'hubo un conflicto; inténtalo de nuevo',
};

const COMMANDER_WARNINGS: Record<string, string> = {
  COMMANDER_WITHOUT_PERMISSION: 'Ojo: su cargo no tiene permiso de mando en GERAB, así que no verá el panel del oficial.',
  NOT_IN_INCIDENT: 'No respondió «voy» ni va en un carro.',
  SAME_COMMANDER: 'Ya estaba a cargo.',
};

/**
 * Central de alarmas · emergencias en curso (T-037 · escritorio-01 · contrato 07-dispatch-dashboard).
 * Lista ordenada por el backend (prioridad y antigüedad) con su cobertura, mapa, flota y el detalle de la elegida con
 * su bitácora. Cada 5 s se consulta con ETag (304 = nada cambió) hasta que exista el WebSocket (T-036).
 * Todo lo que escribe lleva un id generado aquí y se reintenta con el mismo: el backend no duplica.
 * En emergencia el sistema advierte, no bloquea: los avisos del backend se muestran, no detienen.
 */
import { CommandBoardStore, CommandRequest, RequestStatusChange } from 'src/app/shared/command-board';
import { AlarmToneService } from 'src/app/core/services/alarm-tone/alarm-tone.service';
import { CentralCommandComponent } from './ui/central-command.component';
import { applyPendingMaydays, Mayday, MaydayComponent, MaydayEventInput, PendingMaydayEvent } from 'src/app/shared/mayday';
import { PersonnelStore } from 'src/app/shared/personnel';
import { IncidentLocationSheetComponent, IncidentLocationTarget, locationTargetOf } from 'src/app/shared/incident-location';
import { ShareLinksSheetComponent } from 'src/app/shared/share-links';
import { CommunityAlertsSheetComponent } from 'src/app/shared/community-alerts';
import { MaydayBannerComponent } from 'src/ui';
import { IncidentCrewForecastComponent } from 'src/app/shared/crew-forecast';
import { IncidentFirstRespondersComponent } from 'src/app/shared/first-responder';
import { ResponderAlert, ResponderAlertsComponent, ResponderAlertsStore, ResponderPositionsStore } from 'src/app/shared/responder-positions';
import { FireRiskCardComponent, HotspotAlert, hotspotShapes, HotspotAlertsComponent, WildfirePrealertApi, WildfirePrealertStore, zoneShapes } from 'src/app/shared/wildfire-prealert';

@Component({
  selector: 'app-dispatch-board',
  imports: [IncomingMutualAidComponent, IncidentMutualAidComponent, CentralContingencyComponent, IncidentLocationSheetComponent, ShareLinksSheetComponent, CommunityAlertsSheetComponent, ...SKELETONS, 
    RouterLink,
    TplOps3colComponent,
    CentralHeaderComponent,
    ChipComponent,
    ButtonComponent,
    CheckboxComponent,
    FieldComponent,
    FormSheetComponent,
    IconComponent,
    InputComponent,
    NoticeComponent,
    OptionCardComponent,
    RadioComponent,
    SectionLabelComponent,
    SegmentedComponent,
    MapComponent,
    IncidentSummaryCardComponent,
    IncidentDetailComponent,
    CentralVictimsComponent,
    EventLogComponent,
    FleetStripComponent,
    ResponseCapacityComponent,
    ShiftPendingComponent,
    CommanderSheetComponent,
    IncidentAttendanceComponent,
    HydrantStatusSheetComponent,
    AedStatusSheetComponent,
    FieldNoteSheetComponent,
    MissingPersonsSectionComponent,
    ChoiceChipComponent,
    CentralCommandComponent,
    MaydayBannerComponent,
    MaydayComponent,
    ResponderAlertsComponent,
    IncidentCrewForecastComponent,
    IncidentFirstRespondersComponent,
    FireRiskCardComponent,
    HotspotAlertsComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [HydrantsStore, AedsStore, CommandBoardStore, PersonnelStore, WildfirePrealertStore, ResponderPositionsStore, ResponderAlertsStore],
  templateUrl: './board.component.html',
})
export class BoardComponent {
  readonly #board = inject(DispatchBoardApi);
  readonly #availability = inject(AvailabilityBoardApi);
  readonly #newCall = inject(NewCallApi);
  readonly #whoami = inject(WhoamiService);
  readonly #auth = inject(AuthService);
  readonly #theme = inject(ThemeService);
  readonly #toast = inject(ToastService);
  /** Contrato 34: el tablero de mando de la emergencia elegida (pedidos, reevaluación, reporte inicial). */
  protected readonly commandBoard = inject(CommandBoardStore);
  readonly #tone = inject(AlarmToneService);
  protected readonly $requestBusy = signal<string | null>(null);
  protected readonly $commandBoard = computed(() => {
    const board = this.commandBoard.$board();
    return board && board.incidentId === this.$selectedId() ? board : null;
  });
  readonly #access = inject(AccessService);

  readonly nav: CentralNavItem[] = CENTRAL_NAV;
  readonly tilesUrl = environment.mapTilesUrl;
  readonly statusOptions = DISPATCH_STATUS_OPTIONS;
  readonly agencyCodes = Object.keys(AGENCY_LABELS);
  readonly agencyLabels = AGENCY_LABELS;
  readonly dispatchModeOptions: SegmentedOption<DispatchMode>[] = [
    { value: 'CENTRAL_DISPATCH', label: 'Por central' },
    { value: 'SELF_DISPATCH', label: 'Salida libre' },
  ];

  readonly $tenantName = computed(() => this.#whoami.$whoami()?.user.tenantName ?? this.#auth.$user()?.tenantName ?? '');
  readonly $crestUrl = computed(() => this.#whoami.$whoami()?.user.tenantLogoUrl ?? null);
  readonly $operator = computed(() => {
    const user = this.#whoami.$whoami()?.user;
    return user ? `Central de alarmas · Op. ${user.name} ${user.fatherLastName}`.trim() : 'Central de alarmas';
  });
  readonly $dark = computed(() => this.#theme.$resolvedMode() === 'dark');
  readonly $now = signal(new Date());

  // ---------- Datos ----------
  readonly $incidents = signal<IncidentSummary[] | null>(null);
  readonly $fleet = signal<FleetVehicle[] | null>(null);
  readonly $loadError = signal(false);
  readonly $settings = signal<TenantSettings | null>(null);
  readonly $stations = toSignal(this.#newCall.stations().pipe(catchError(() => of([]))), { initialValue: [] });
  readonly $companies = toSignal(this.#newCall.companies().pipe(catchError(() => of([]))), { initialValue: [] });
  /** Primeras medidas por clave (contrato 18): se cargan una vez; un cambio en el asistente se ve al recargar. */
  readonly #firstActions = toSignal(
    this.#newCall.incidentTypes().pipe(
      map((types) => new Map(types.map((type) => [type.id, type.firstActions]))),
      catchError(() => of(new Map<string, readonly string[]>())),
    ),
    { initialValue: new Map<string, readonly string[]>() },
  );

  /** Las de la clave confirmada o, si no hay, la preliminar, como en la tablet. */
  firstActionsOf(incident: IncidentDetail): readonly string[] {
    const type = incident.confirmedType ?? incident.preliminaryType;
    return (type && this.#firstActions().get(type.id)) || [];
  }
  readonly $selectedId = signal<string | null>(null);
  readonly $detail = signal<IncidentDetail | null>(null);
  readonly $events = signal<IncidentEvent[]>([]);
  #cursor: string | null = null;

  readonly $summary = computed(() => {
    const incidents = this.$incidents();
    const fleet = this.$fleet();
    if (!incidents || !fleet) return null;
    const available = fleet.filter((v) => v.status === 'AVAILABLE' && !v.currentDispatch).length;
    return { activeIncidents: incidents.filter((i) => i.status === 'ACTIVE').length, availableVehicles: available, totalVehicles: fleet.length };
  });
  readonly $canChangeMode = computed(() => {
    this.#whoami.$whoami();
    return this.#access.can('tenant-settings:manage');
  });

  // ---------- Grifos (contrato 20) ----------
  readonly #hydrants = inject(HydrantsStore);
  readonly #hydrantsApi = inject(HydrantsApi);
  /** La capa «Grifos» del mapa, que se enciende y apaga como en el mockup `escritorio-01`. */
  // ---------- Prealerta forestal (contrato 55) ----------
  protected readonly prealert = inject(WildfirePrealertStore);
  /** La clave sugerida al crear la emergencia desde un foco (ajustes del cuerpo; sin permiso, la elige la central). */
  protected readonly $suggestedTypeId = toSignal(
    inject(WildfirePrealertApi)
      .settings()
      .pipe(
        map((settings) => settings.suggestedIncidentTypeId),
        catchError(() => of(null)),
      ),
    { initialValue: null },
  );
  /** La prealerta elegida: el mapa se centra en su foco. */
  protected readonly $hotspotAlertId = signal<string | null>(null);
  protected readonly $hotspotFocus = signal<MapPoint | null>(null);
  readonly $showZones = signal(true);
  readonly $showHotspots = signal(true);
  protected readonly $mapShapes = computed(() => [
    ...(this.$showZones() ? zoneShapes(this.prealert.$zones()) : []),
    ...(this.$showHotspots() ? hotspotShapes(this.prealert.$hotspots(), new Set(this.prealert.$openAlerts().map((a) => a.id)), this.$hotspotAlertId()) : []),
  ]);
  protected readonly $mapFocus = computed(() => this.$hotspotFocus() ?? this.$detail()?.location ?? null);

  focusHotspot(alert: HotspotAlert) {
    this.$hotspotAlertId.set(alert.id);
    this.$hotspotFocus.set({ ...alert.point });
  }

  /** Tocar un foco del mapa elige su prealerta. */
  selectShape(shapeId: string) {
    if (!shapeId.startsWith('hotspot:')) return;
    const hotspot = this.prealert.$hotspots().find((h) => `hotspot:${h.id}` === shapeId);
    const alert = hotspot?.alertId ? this.prealert.$openAlerts().find((a) => a.id === hotspot.alertId) : null;
    if (alert) this.focusHotspot(alert);
  }

  readonly $showHydrants = signal(true);
  readonly $hasHydrants = computed(() => this.#hydrants.$hydrants().length > 0);
  readonly $mapHydrants = computed(() => (this.$showHydrants() ? toMapHydrants(this.#hydrants.$hydrants(), nearbyIds(this.$detail()?.nearbyHydrants)) : []));
  readonly $hydrantId = signal<string | null>(null);
  readonly $hydrantSaving = signal(false);
  /** El mismo id al reintentar después de un error: el backend no repite el cambio. */
  #hydrantChangeId: string | null = null;

  closeHydrant() {
    this.$hydrantId.set(null);
    this.#hydrantChangeId = null;
  }
  readonly $selectedHydrant = computed<HydrantStatusView | null>(() => {
    const id = this.$hydrantId();
    if (!id) return null;
    const nearby = this.$detail()?.nearbyHydrants;
    return this.#hydrants.find(id) ?? [...(nearby?.hydrants ?? []), ...(nearby?.nearestOutside ? [nearby.nearestOutside] : [])].find((hydrant) => hydrant.id === id) ?? null;
  });

  /** Con la emergencia elegida y el grifo entre sus cercanos, el cambio queda en su bitácora. */
  saveHydrant(report: HydrantStatusReport) {
    const incident = this.$detail();
    const inIncident = !!incident && nearbyIds(incident.nearbyHydrants).has(report.hydrantId);
    this.$hydrantSaving.set(true);
    this.#hydrantsApi
      .changeStatus(report.hydrantId, { status: report.hydrantStatus, ...(report.note ? { note: report.note } : {}), ...(inIncident ? { incidentId: incident.id } : {}) }, (this.#hydrantChangeId ??= crypto.randomUUID()))
      .pipe(finalize(() => this.$hydrantSaving.set(false)))
      .subscribe({
        next: ({ hydrant, applied }) => {
          this.#hydrants.replace(hydrant);
          this.$hydrantId.set(null);
          this.#hydrantChangeId = null;
          this.#toast.show(applied ? `Grifo ${hydrant.code}: ${HYDRANT_STATUS_TEXT[report.hydrantStatus].toLowerCase()}.` : `Grifo ${hydrant.code}: ya había un cambio más nuevo.`, applied ? 'success' : 'warning');
          if (inIncident) this.#loadSelected();
        },
        error: (error) => this.#failed(error, 'No se pudo cambiar el estado del grifo. Vuelve a intentarlo: no se duplicará.'),
      });
  }

  // ---------- Desfibriladores (contrato 31) ----------
  readonly #aeds = inject(AedsStore);
  readonly #aedsApi = inject(AedsApi);
  /** La capa «DEA», que se enciende y apaga como «Grifos». «Abierto ahora» con la hora de este equipo (la del cuerpo). */
  readonly $showAeds = signal(true);
  readonly $hasAeds = computed(() => this.#aeds.$aeds().length > 0);
  readonly #minute = computed(() => Math.floor(this.$now().getTime() / 60_000));
  readonly $mapAeds = computed(() => (this.$showAeds() ? toMapAeds(this.#aeds.$aeds(), null, nearbyAedIds(this.$detail()?.nearbyAeds), new Date(this.#minute() * 60_000)) : []));
  readonly $aedId = signal<string | null>(null);
  readonly $aedSaving = signal(false);
  #aedChangeId: string | null = null;

  closeAed() {
    this.$aedId.set(null);
    this.#aedChangeId = null;
  }
  readonly $selectedAed = computed<AedStatusView | null>(() => {
    const id = this.$aedId();
    if (!id) return null;
    const aed = this.#aeds.find(id);
    if (aed) return { ...aed, openNow: aedOpenNow(aed, null), hoursText: aed.alwaysOpen ? 'A toda hora' : hoursText(aed.hours) || null };
    const nearby = this.$detail()?.nearbyAeds;
    return [...(nearby?.aeds ?? []), ...(nearby?.nearestOutside ? [nearby.nearestOutside] : [])].find((item) => item.id === id) ?? null;
  });

  saveAed(report: AedStatusReport) {
    const incident = this.$detail();
    const inIncident = !!incident && nearbyAedIds(incident.nearbyAeds).has(report.aedId);
    this.$aedSaving.set(true);
    this.#aedsApi
      .changeStatus(report.aedId, { status: report.aedStatus, ...(report.note ? { note: report.note } : {}), ...(inIncident ? { incidentId: incident.id } : {}) }, (this.#aedChangeId ??= crypto.randomUUID()))
      .pipe(finalize(() => this.$aedSaving.set(false)))
      .subscribe({
        next: ({ aed, applied }) => {
          this.#aeds.replace(aed);
          this.closeAed();
          this.#toast.show(applied ? `DEA ${aed.name}: ${AED_STATUS_LABELS[report.aedStatus].toLowerCase()}.` : `DEA ${aed.name}: ya había un cambio más nuevo.`, applied ? 'success' : 'warning');
          if (inIncident) this.#loadSelected();
        },
        error: (error) => this.#failed(error, 'No se pudo cambiar el estado del desfibrilador. Vuelve a intentarlo: no se duplicará.'),
      });
  }

  // ---------- Mapa ----------
  readonly $center = computed<MapPoint>(() => {
    const points = this.$stations().flatMap((s) => (s.location ? [s.location] : []));
    if (!points.length) return environment.mapDefaultCenter;
    return { lat: points.reduce((n, p) => n + p.lat, 0) / points.length, lng: points.reduce((n, p) => n + p.lng, 0) / points.length };
  });
  readonly $markers = computed<MapMarker[]>(() => {
    const stations: MapMarker[] = this.$stations().flatMap((station) => {
      if (!station.location) return [];
      const numbers = station.companyIds.map((id) => this.$companies().find((c) => c.id === id)?.number).filter((n): n is number => n !== undefined);
      const label = numbers.length ? new Intl.ListFormat('es', { type: 'conjunction' }).format(numbers.sort((a, b) => a - b).map(companyLabel)) : station.name;
      return [{ id: `s:${station.id}`, kind: 'station', point: station.location, label, title: `Cuartel: ${station.name}`, tone: 'neutral' }];
    });
    const incidents: MapMarker[] = (this.$incidents() ?? []).flatMap((incident) =>
      incident.location
        ? [
            {
              id: `i:${incident.id}`,
              kind: 'incident',
              point: incident.location,
              label: incidentNumberLabel(incident.number, incident.isDrill),
              title: `${incidentTitle(incident.number, incident.isDrill)}${incident.type ? ` · ${incident.type.code} ${incident.type.name}` : ''}`,
              tone: incident.priority === 'MEDIUM' || incident.priority === 'LOW' ? 'warning' : 'alarm',
              selected: incident.id === this.$selectedId(),
            },
          ]
        : [],
    );
    return [...stations, ...incidents];
  });

  private readonly log = viewChild(EventLogComponent);

  /** Contrato 57: la última posición del bombero en peligro (se pide solo con un MAYDAY activo en la elegida). */
  protected readonly positions = inject(ResponderPositionsStore);
  readonly #responderAlerts = inject(ResponderAlertsStore);
  readonly #router = inject(Router);
  readonly #route = inject(ActivatedRoute);

  constructor() {
    this.prealert.connect({ risk: true, hotspots: true, zones: true });
    // La emergencia recién creada en «Nueva emergencia» se abre sola (también si el tablero quedó vivo en la pila).
    this.#route.queryParamMap.pipe(takeUntilDestroyed()).subscribe((params) => this.#openFromUrl(params.get('incident')));
    effect(() => {
      const id = this.$selectedId();
      if (id && this.$hasActiveMayday()) untracked(() => this.positions.connect(id));
    });
    this.#board.settings().subscribe({ next: (settings) => this.$settings.set(settings), error: () => undefined });
    // Contrato 17: el cuerpo y la emergencia elegida avisan qué cambió; sin conexión, cada 5 s como antes.
    const realtime = inject(RealtimeService);
    realtime
      .watch({
        rooms: () => {
          const incidentId = this.$selectedId();
          return [realtime.tenantRoom(), incidentId ? `incident:${incidentId}` : ''];
        },
        types: [
          'incident.created',
          'incident.updated',
          'incident-event.created',
          'dispatch.created',
          'dispatch.status-changed',
          'vehicle.updated',
          'attendance.changed',
          'alert-response.created',
          'presence.changed',
          'agency.notified',
          'hydrant.updated',
          'aed.updated',
          // Contrato 30: la ficha del lugar, las notas desde terreno y el tiempo de llegada.
          'premises.updated',
          'field-note.created',
          'field-note.reviewed',
          'dispatch.eta-updated',
        ],
        pollMs: REFRESH_MS,
      })
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.#refresh());
    // La posición GPS llega con sus datos: mueve el carro sin pedir la flota.
    realtime.events$
      .pipe(
        filter((event) => event.type === 'vehicle.location-updated'),
        takeUntilDestroyed(),
      )
      .subscribe(({ data }) => {
        const { vehicleId, lat, lng, at } = data as { vehicleId: string; lat: number; lng: number; at: string };
        this.$fleet.update((fleet) => fleet?.map((v) => (v.id === vehicleId ? { ...v, position: { lat, lng, at, accuracyMeters: v.position?.accuracyMeters ?? null } } : v)) ?? null);
      });
    // Contrato 34: un pedido del mando suena y avisa aunque esa emergencia no esté abierta.
    realtime.events$
      .pipe(
        filter((event) => event.type === 'command-request.created'),
        takeUntilDestroyed(),
      )
      .subscribe(({ data }) => {
        const { incidentId } = data as { incidentId: string };
        const incident = this.$incidents()?.find((item) => item.id === incidentId);
        void this.#tone.play('CHIME', { repeat: false });
        this.#toast.show(`El mando ${incident ? 'de la ' + incidentTitle(incident.number, incident.isDrill).toLowerCase() + ' ' : ''}hizo un pedido a la central.`, 'warning');
        if (incidentId === this.$selectedId()) this.commandBoard.refresh();
      });
    // Contrato 36: un MAYDAY nuevo suena con la sirena y avisa aunque esa emergencia no esté abierta (sala tenant).
    const heard = new Set<string>();
    realtime.events$
      .pipe(
        filter((event) => event.type === 'mayday.updated'),
        takeUntilDestroyed(),
      )
      .subscribe(({ data }) => {
        const { incidentId, maydayId, status } = data as { incidentId: string; maydayId: string; status: string };
        this.#refresh();
        if (status !== 'ACTIVE' || heard.has(maydayId) || this.#ownMaydays.has(maydayId)) return;
        heard.add(maydayId);
        const incident = this.$incidents()?.find((item) => item.id === incidentId);
        void this.#tone.play('SIREN', { repeat: true });
        setTimeout(() => {
          if (this.#tone.$playing() === 'SIREN') this.#tone.stop();
        }, 8_000);
        this.#toast.show(`MAYDAY: bombero en peligro${incident ? ' en la ' + incidentTitle(incident.number, incident.isDrill).toLowerCase() : ''}. Silencio radial.`, 'error');
      });
    effect(() => {
      const id = this.$selectedId();
      if (id) this.commandBoard.connect(id);
      if (id) this.#personnel.connect(id);
      // Contrato 58: «Alertas del personal» de la emergencia elegida.
      if (id) this.#responderAlerts.connect(id);
    });
    const clock = setInterval(() => this.$now.set(new Date()), 1000);
    inject(DestroyRef).onDestroy(() => clearInterval(clock));
  }

  // ---------- MAYDAY (contrato 36) ----------
  readonly #personnel = inject(PersonnelStore);
  protected readonly $personnel = this.#personnel.$personnel;
  /** Lo que la central marcó y el detalle todavía no trae. */
  readonly #maydayPending = signal<readonly (PendingMaydayEvent & { incidentId: string })[]>([]);
  /** Los MAYDAY que declaró esta central: no hacen sonar su propia sirena. */
  readonly #ownMaydays = new Set<string>();
  protected readonly $maydays = computed<readonly Mayday[]>(() => {
    const detail = this.$detail();
    if (!detail) return [];
    const people = this.$personnel()?.people ?? [];
    const pending = this.#maydayPending().filter((item) => item.incidentId === detail.id);
    return applyPendingMaydays(
      detail.maydays,
      pending,
      'Central',
      (id) => people.find((person) => person.firefighterId === id) ?? null,
      (id) => detail.dispatches.find((dispatch) => dispatch.id === id)?.vehicleCode ?? null,
      (id) => this.$personnel()?.externalUnits?.find((unit) => unit.externalUnitId === id)?.callSign ?? null,
    );
  });
  /** Las emergencias con un MAYDAY activo que no están abiertas: su franja arriba de la lista. */
  protected readonly $maydayIncidents = computed(() => (this.$incidents() ?? []).filter((incident) => incident.activeMaydays > 0 && incident.id !== this.$selectedId()));
  protected readonly $hasActiveMayday = computed(() => this.$maydays().some((mayday) => mayday.status === 'ACTIVE'));

  /** La central declara, actualiza y marca «ubicado» por sus rutas; el rescate y el cierre son del mando. */
  protected sendMayday(event: MaydayEventInput) {
    const incident = this.$detail();
    if (!incident) return;
    const pending = { id: event.type === 'MAYDAY_DECLARED' ? event.mayday.id : crypto.randomUUID(), occurredAt: new Date().toISOString(), event, incidentId: incident.id };
    let request$: Observable<unknown>;
    if (event.type === 'MAYDAY_DECLARED') {
      this.#ownMaydays.add(event.mayday.id);
      request$ = this.#board.declareMayday(incident.id, event.mayday, pending.occurredAt);
    } else if (event.type === 'MAYDAY_UPDATED') {
      request$ = this.#board.maydayEvent(incident.id, event.maydayId, { id: pending.id, type: 'MAYDAY_UPDATED', occurredAt: pending.occurredAt, maydayFields: event.maydayFields });
    } else if (event.type === 'MAYDAY_LOCATED') {
      request$ = this.#board.maydayEvent(incident.id, event.maydayId, { id: pending.id, type: 'MAYDAY_LOCATED', occurredAt: pending.occurredAt, ...(event.firefighterId ? { firefighterId: event.firefighterId } : {}) });
    } else return;
    this.#maydayPending.update((list) => [...list, pending]);
    const done = () => this.#maydayPending.update((list) => list.filter((item) => item.id !== pending.id));
    request$.subscribe({
      next: () => {
        this.#loadSelected(true);
        // El detalle nuevo ya lo trae: se quita lo pendiente cuando llega.
        setTimeout(done, 1_500);
      },
      error: (error) => {
        done();
        const { code, status } = readApiError(error);
        const text: Record<string, string> = {
          MAYDAY_NOT_FOUND: 'Ese MAYDAY no existe.',
          MAYDAY_CLOSED: 'Ese MAYDAY ya terminó.',
          INCIDENT_CLOSED: 'La emergencia ya está cerrada.',
        };
        this.#toast.show((code && text[code]) || (status === 0 ? 'No hay conexión. Vuelve a marcarlo: no se duplicará.' : 'No se pudo registrar el MAYDAY. Inténtalo de nuevo.'), 'error');
      },
    });
  }

  /** «Emergencia 97» o «S-10» (la franja ya dice «Simulacro»). */
  protected incidentLabel(incident: IncidentSummary): string {
    return incident.isDrill ? incidentNumberLabel(incident.number, true) : incidentTitle(incident.number, false);
  }

  /** «SAMU (1-2)» en un toque mientras hay un MAYDAY (el aviso a la institución, contrato 07). */
  /** Contrato 58: «Ver en el mapa» abre el mapa táctico de la central con la persona marcada. */
  protected locateResponder(alert: ResponderAlert) {
    void this.#router.navigate(['/dispatch/incidents', alert.incidentId, 'map'], { queryParams: { responder: alert.firefighterId } });
  }

  protected maydaySamu() {
    this.#notify('1-2', 'SAMU');
  }

  /** «Recibido», «Hecho» o «Rechazar» un pedido del mando. «Hecho» en una institución registra el aviso 1-x. */
  changeRequest({ request, change }: Readonly<{ request: CommandRequest; change: RequestStatusChange }>) {
    this.$requestBusy.set(request.id);
    this.commandBoard.changeRequest(request.id, change).subscribe({
      next: () => {
        this.$requestBusy.set(null);
        if (change.status === 'DONE' && request.kind === 'AGENCY') this.#refresh();
      },
      error: (error) => {
        this.$requestBusy.set(null);
        const { code } = readApiError(error);
        this.#toast.show(code === 'COMMAND_REQUEST_CLOSED' ? 'Ese pedido ya estaba cerrado.' : 'No se pudo guardar. Inténtalo de nuevo.', 'error');
        this.commandBoard.refresh();
      },
    });
  }

  /**
   * Al crear una emergencia en «Nueva emergencia», la central vuelve aquí con `?incident=<id>`: se abre esa emergencia
   * (con la lista recargada para que aparezca) y se limpia la URL.
   */
  #openFromUrl(incidentId: string | null) {
    if (!incidentId) return;
    this.openSupport(incidentId);
    void this.#router.navigate([], { relativeTo: this.#route, queryParams: {}, replaceUrl: true });
  }

  /** Contrato 61: la emergencia de apoyo recién creada al aceptar; se recarga la lista para que aparezca. */
  openSupport(incidentId: string) {
    this.#refresh();
    this.select(incidentId);
  }

  select(incidentId: string) {
    this.$hotspotFocus.set(null);
    this.$hotspotAlertId.set(null);
    if (this.$selectedId() === incidentId) return;
    this.$selectedId.set(incidentId);
    this.$detail.set(null);
    this.$events.set([]);
    this.#cursor = null;
    this.#loadSelected();
  }

  selectMarker(markerId: string) {
    if (markerId.startsWith('i:')) this.select(markerId.slice(2));
  }

  // ---------- Bitácora ----------
  readonly $recording = signal(false);

  record(input: EventInput) {
    const incident = this.$detail();
    if (!incident) return;
    const id = this.#idFor(`event:${incident.id}:${input.text}`);
    this.$recording.set(true);
    this.#board
      .recordEvent({ id, incidentId: incident.id, ...input })
      .pipe(finalize(() => this.$recording.set(false)))
      .subscribe({
        next: (result) => {
          if (result.status === 'REJECTED') {
            this.#toast.show(`No se registró: ${REJECTION_LABELS[result.code ?? ''] ?? 'inténtalo de nuevo'}.`, 'error');
            this.#ids.delete(`event:${incident.id}:${input.text}`);
            return;
          }
          this.#ids.delete(`event:${incident.id}:${input.text}`);
          if (result.event) this.#mergeEvents([result.event]);
          this.log()?.clear();
        },
        error: (error) => this.#failed(error, 'No se pudo registrar. Vuelve a intentarlo: no se duplicará.'),
      });
  }

  // ---------- Estado de un carro ----------
  readonly $statusSheet = signal<DispatchDetail | null>(null);
  readonly $savingStatus = signal(false);

  openStatus(dispatch: DispatchDetail) {
    this.$statusSheet.set(dispatch);
  }

  changeStatus(status: DispatchStatusChange) {
    const dispatch = this.$statusSheet();
    if (!dispatch || this.$savingStatus()) return;
    const key = `status:${dispatch.id}:${status}`;
    this.$savingStatus.set(true);
    this.#board
      .changeDispatchStatus(dispatch.id, this.#idFor(key), status)
      .pipe(finalize(() => this.$savingStatus.set(false)))
      .subscribe({
        next: ({ warnings }) => {
          this.#ids.delete(key);
          this.$statusSheet.set(null);
          const label = DISPATCH_STATUS_LABELS[status].toLowerCase();
          if (warnings.length) this.#toast.show(`${dispatch.vehicleCode} ${label}. Aviso: ${warnings.map((w) => DISPATCH_STATUS_WARNING_LABELS[w] ?? w).join('; ')}.`, 'warning');
          else this.#toast.show(`${dispatch.vehicleCode} ${label}.`);
          this.#loadSelected();
          this.#refresh();
        },
        error: (error) => this.#failed(error, 'No se pudo cambiar el estado. Inténtalo de nuevo.'),
      });
  }

  dispatchLabel(dispatch: DispatchDetail): string {
    return DISPATCH_STATUS_LABELS[dispatch.vehicleStatus] ?? dispatch.vehicleStatus;
  }

  // ---------- Avisos a instituciones ----------
  readonly $agencySheet = signal(false);
  readonly $agencyCode = signal('1-4');
  readonly $agencyDetail = signal('');
  readonly $savingAgency = signal(false);

  notify(line: AgencyLine) {
    this.#notify(line.code, null);
  }

  openAgency() {
    this.$agencyCode.set('1-4');
    this.$agencyDetail.set('');
    this.$agencySheet.set(true);
  }

  saveAgency() {
    this.#notify(this.$agencyCode(), this.$agencyDetail().trim() || null);
  }

  // ---------- Despachar otro carro ----------
  readonly $dispatchSheet = signal(false);
  readonly $dispatchPick = signal<readonly string[]>([]);
  readonly $savingDispatch = signal(false);
  /** Los carros que no están en esta emergencia, con su estado (se puede despachar uno ocupado: con aviso). */
  readonly $dispatchable = computed(() => {
    const inIncident = new Set(this.$detail()?.dispatches.map((d) => d.vehicleId) ?? []);
    return (this.$fleet() ?? []).filter((v) => !inIncident.has(v.id));
  });

  openDispatch() {
    this.$dispatchPick.set([]);
    this.$dispatchSheet.set(true);
  }

  /** Desde la cola de la contingencia (contrato 40): abre la emergencia con los carros sugeridos ya marcados. */
  dispatchFromQueue({ incidentId, vehicleIds }: Readonly<{ incidentId: string; vehicleIds: readonly string[] }>) {
    this.select(incidentId);
    this.$dispatchPick.set([...vehicleIds]);
    this.$dispatchSheet.set(true);
  }

  togglePick(vehicleId: string, checked: boolean) {
    this.$dispatchPick.update((ids) => (checked ? [...ids, vehicleId] : ids.filter((id) => id !== vehicleId)));
  }

  fleetLabel(vehicle: FleetVehicle): string {
    if (vehicle.currentDispatch) return `${DISPATCH_STATUS_LABELS[vehicle.currentDispatch.vehicleStatus] ?? ''} en la emergencia ${vehicle.currentDispatch.incidentNumber}`;
    return vehicle.status === 'OUT_OF_SERVICE' ? 'Fuera de servicio' : 'Disponible';
  }

  saveDispatch() {
    const incident = this.$detail();
    const picked = this.$dispatchPick();
    if (!incident || !picked.length || this.$savingDispatch()) return;
    this.$savingDispatch.set(true);
    const items = picked.map((vehicleId) => ({ id: this.#idFor(`dispatch:${incident.id}:${vehicleId}`), vehicleId }));
    this.#board
      .dispatch(incident.id, items)
      .pipe(finalize(() => this.$savingDispatch.set(false)))
      .subscribe({
        next: ({ dispatches }) => {
          picked.forEach((vehicleId) => this.#ids.delete(`dispatch:${incident.id}:${vehicleId}`));
          this.$dispatchSheet.set(false);
          const warned = dispatches.filter((d) => d.warnings.length).map((d) => `${d.vehicleCode} ${d.warnings.map((w) => DISPATCH_WARNING_LABELS[w]).join(' y ')}`);
          this.#toast.show(
            warned.length ? `Despachado con aviso: ${warned.join('; ')}.` : `${dispatches.map((d) => d.vehicleCode).join(', ')} despachado a la emergencia ${incident.number}.`,
            warned.length ? 'warning' : 'success',
          );
          this.#loadSelected();
          this.#refresh();
        },
        error: (error) => this.#failed(error, 'No se pudo despachar. Inténtalo de nuevo: no se duplicará.'),
      });
  }

  // ---------- Estado de la emergencia ----------
  readonly $closeSheet = signal(false);
  readonly $closeNote = signal('');
  /** Carros fuera del cuartel que informó el backend (409): se puede cerrar igual con una nota. */
  readonly $closeBlockers = signal<string[] | null>(null);
  readonly $closing = signal(false);

  markControlled() {
    this.#changeIncident('CONTROLLED', {}, () => this.#toast.show(`Emergencia ${this.$detail()?.number} controlada.`));
  }

  // ---------- Mando (contrato 11) ----------

  readonly $commanderSheet = signal(false);
  readonly $commanderSaving = signal(false);
  readonly $commanderError = signal<string | null>(null);
  /** Con `personnel:see` se busca a cualquier voluntario; sin él, solo los que respondieron «voy». */
  readonly $canSearchPeople = computed(() => this.#whoami.$permissions().has('personnel:see'));
  #commanderId = crypto.randomUUID();

  openCommander() {
    this.#commanderId = crypto.randomUUID();
    this.$commanderError.set(null);
    this.$commanderSheet.set(true);
  }

  assignCommander(incident: IncidentDetail, firefighterId: string) {
    this.$commanderSaving.set(true);
    this.$commanderError.set(null);
    this.#board.assignCommander(incident.id, { id: this.#commanderId, firefighterId }).subscribe({
      next: ({ commander, warnings }) => {
        this.$commanderSaving.set(false);
        this.$commanderSheet.set(false);
        const notes = warnings.map((warning) => COMMANDER_WARNINGS[warning]).filter(Boolean).join(' ');
        this.#toast.show(`${commander?.name ?? 'El oficial'} quedó a cargo de la emergencia ${incident.number}.${notes ? ' ' + notes : ''}`, warnings.length ? 'warning' : 'success');
        this.#refresh();
      },
      error: (error) => {
        this.$commanderSaving.set(false);
        const { code, status } = readApiError(error);
        this.$commanderError.set(
          code === 'INCIDENT_CLOSED'
            ? 'La emergencia ya está cerrada.'
            : code === 'FIREFIGHTER_NOT_FOUND'
              ? 'Ese voluntario no está activo en el cuerpo.'
              : status === 0
                ? 'No hay conexión. Vuelve a intentarlo.'
                : 'No se pudo asignar el mando.',
        );
      },
    });
  }

  /** «Hallazgo con vida · lesionada: Rosa Pérez» para la central (contrato 26). */
  protected findingText(finding: IncidentDetail['findings'][number]): string {
    const person = this.$detail()?.missingPersons.find((item) => item.id === finding.missingPersonId);
    return `${findingOutcomeLabel(finding.outcome, finding.condition)}${person ? ': ' + missingPersonName(person) : ''}`;
  }

  /** Búsqueda con gente en terreno (contrato 26): no se cierra, ni forzado. La lista va a la hoja de cierre. */
  readonly $peopleInField = signal<readonly string[] | null>(null);

  openClose() {
    this.$closeNote.set('');
    this.$closeBlockers.set(null);
    this.$peopleInField.set(null);
    this.$closeSheet.set(true);
  }

  confirmClose() {
    const force = this.$closeBlockers() !== null;
    const note = this.$closeNote().trim() || null;
    if (force && !note) return;
    this.$closing.set(true);
    this.#changeIncident(
      'OPERATIONALLY_CLOSED',
      { force, note },
      () => {
        this.$closing.set(false);
        this.$closeSheet.set(false);
        this.#toast.show(`Emergencia ${this.$detail()?.number}: cierre operativo.`);
      },
      (error) => {
        this.$closing.set(false);
        const apiError = readApiError(error);
        // Contrato 36: ni forzado se cierra con un bombero en peligro.
        if (apiError.code === 'MAYDAY_ACTIVE') {
          this.$closeSheet.set(false);
          this.#toast.show('Hay un MAYDAY activo: el mando debe cerrarlo antes del cierre operativo.', 'error');
          return true;
        }
        if (apiError.code === 'PEOPLE_IN_FIELD') {
          const people = (apiError.details['people'] as { name?: string | null; teamName?: string | null }[] | undefined) ?? [];
          this.$peopleInField.set(people.map((p) => `${p.name ?? 'Invitado'}${p.teamName ? ' (' + p.teamName + ')' : ''}`));
          return true;
        }
        if (apiError.code === 'VEHICLES_NOT_IN_STATION') {
          const vehicles = (apiError.details['vehicles'] as { vehicleCode?: string; code?: string }[] | undefined) ?? [];
          this.$closeBlockers.set(vehicles.map((v) => v.vehicleCode ?? v.code ?? '').filter(Boolean));
          return true;
        }
        return false;
      },
    );
  }

  // ---------- Modo de despacho ----------
  changeMode(mode: DispatchMode) {
    const current = this.$settings();
    if (!current || current.dispatchMode === mode) return;
    this.$settings.set({ ...current, dispatchMode: mode });
    this.#board.updateDispatchMode(mode).subscribe({
      next: () => this.#toast.show(mode === 'CENTRAL_DISPATCH' ? 'Despacho por central.' : 'Salida libre: el carro queda asignado al salir.'),
      error: (error) => {
        this.$settings.set(current);
        this.#failed(error, 'No se pudo cambiar el modo de despacho.');
      },
    });
  }

  // ---------- Internos ----------
  /** Un id por acción pendiente: si falla la red y se reintenta, va el mismo y el backend no duplica. */
  #ids = new Map<string, string>();

  #idFor(key: string): string {
    let id = this.#ids.get(key);
    if (!id) {
      id = crypto.randomUUID();
      this.#ids.set(key, id);
    }
    return id;
  }

  #notify(code: string, detail: string | null) {
    const incident = this.$detail();
    if (!incident || this.$savingAgency()) return;
    const key = `agency:${incident.id}:${code}:${detail ?? ''}`;
    this.$savingAgency.set(true);
    this.#board
      .notifyAgency(incident.id, { id: this.#idFor(key), code, detail })
      .pipe(finalize(() => this.$savingAgency.set(false)))
      .subscribe({
        next: (saved) => {
          this.#ids.delete(key);
          this.#toast.show(`Aviso a ${detail ?? AGENCY_LABELS[code] ?? saved.name ?? code} registrado.`);
          this.$agencySheet.set(false);
          this.#loadSelected();
        },
        error: (error) => this.#failed(error, 'No se pudo registrar el aviso. Inténtalo de nuevo.'),
      });
  }

  #changeIncident(status: IncidentStatus, extra: { force?: boolean; note?: string | null }, done: () => void, handled?: (error: unknown) => boolean) {
    const incident = this.$detail();
    if (!incident) return;
    const key = `incident:${incident.id}:${status}:${extra.force ? 'force' : ''}`;
    this.#board.changeIncidentStatus(incident.id, { id: this.#idFor(key), status, ...extra }).subscribe({
      next: () => {
        this.#ids.delete(key);
        done();
        this.#loadSelected();
        this.#refresh();
      },
      error: (error) => {
        this.#ids.delete(key);
        if (handled?.(error)) return;
        this.$closing.set(false);
        this.#failed(error, 'No se pudo cambiar el estado de la emergencia.');
      },
    });
  }

  /** «Capacidad de respuesta ahora» (contrato 09). Sin el permiso o sin conexión, la central sigue sin ella. */
  readonly $capacity = signal<AvailabilityBoard['companies'] | null>(null);

  /** Se agregó, cambió o quitó una ficha de persona buscada (contrato 23): el detalle y la bitácora de nuevo. */
  /** Contrato 30: nota del lugar desde la central. */
  protected readonly $noteIncidentId = signal<string | null>(null);

  protected noteSaved() {
    this.$noteIncidentId.set(null);
    this.#toast.show('Nota del lugar guardada. Queda «Sin revisar» hasta que la administración la revise.', 'success');
    this.#loadSelected(true);
  }

  /** Contrato 41: «Ubicación de la emergencia». */
  protected readonly $locationTarget = signal<IncidentLocationTarget | null>(null);
  protected readonly locationTargetOf = locationTargetOf;
  /** Contrato 43: la emergencia que se está compartiendo con una institución. */
  protected readonly $shareIncidentId = signal<string | null>(null);
  /** T-151 · contrato 72: la emergencia del aviso a la comunidad. */
  protected readonly $alertIncident = signal<{ id: string; drill: boolean } | null>(null);

  protected locationSaved(incident: IncidentDetail) {
    this.$locationTarget.set(null);
    if (incident.id === this.$selectedId()) this.$detail.set(incident);
    this.#refresh();
    this.#loadSelected(true);
  }

  protected missingPersonsChanged() {
    this.#loadSelected(true);
  }

  /** Contrato 68: «Ver víctimas» a pantalla completa, y el detalle de nuevo al cambiar el modo o al cerrarla. */
  protected readonly $victimsOpen = signal(false);
  protected massCasualtyChanged() {
    this.#loadSelected(true);
  }

  #refresh() {
    this.#availability.board().subscribe({ next: (board) => this.$capacity.set(board.companies), error: () => undefined });
    forkJoin({ incidents: this.#board.incidents(), fleet: this.#board.vehicles() }).subscribe({
      next: ({ incidents, fleet }) => {
        this.$incidents.set(incidents);
        this.$fleet.set(fleet);
        this.$loadError.set(false);
        // La primera vez, se elige la de mayor prioridad para no partir con la columna vacía.
        if (!this.$selectedId() && incidents.length) this.select(incidents[0].id);
      },
      // Se conserva lo último que llegó y se avisa.
      error: () => this.$loadError.set(true),
    });
    if (this.$selectedId()) this.#loadSelected(true);
  }

  /** Detalle con ETag y, en la bitácora, solo lo nuevo desde el cursor anterior. */
  #loadSelected(onlyNew = false) {
    const id = this.$selectedId();
    if (!id) return;
    const events$: Observable<{ events: IncidentEvent[]; cursor: string | null }> = this.#board.events(id, onlyNew ? this.#cursor : null);
    forkJoin({ detail: this.#board.incident(id), page: events$ }).subscribe({
      next: ({ detail, page }) => {
        if (this.$selectedId() !== id) return;
        this.$detail.set(detail);
        this.#mergeEvents(page.events, !onlyNew);
        if (page.cursor) this.#cursor = page.cursor;
      },
      error: () => this.$loadError.set(true),
    });
  }

  /** Puede repetir los últimos segundos: se descarta por id. Lo más nuevo (hora real) arriba. */
  #mergeEvents(events: readonly IncidentEvent[], replace = false) {
    const byId = new Map((replace ? [] : this.$events()).map((e) => [e.id, e]));
    for (const event of events) byId.set(event.id, event);
    this.$events.set([...byId.values()].sort((a, b) => b.occurredAt.localeCompare(a.occurredAt)));
  }

  #failed(error: unknown, fallback: string) {
    const apiError = readApiError(error);
    if (apiError.code === 'INCIDENT_CLOSED') this.#toast.show('La emergencia ya tiene cierre operativo.', 'warning');
    else if (apiError.status === 0) this.#toast.show('No hay conexión. Vuelve a intentarlo: no se duplicará.', 'error');
    else this.#toast.show(fallback, 'error');
  }
}
