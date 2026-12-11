import { PointPickerSheetComponent } from 'src/app/shared/incident-location';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, signal, untracked, viewChild } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import {
  catchError,
  debounceTime,
  defer,
  distinctUntilChanged,
  finalize,
  map,
  of,
  startWith,
  switchMap,
  tap,
  timeout,
} from 'rxjs';
import { WhoamiService } from 'src/app/core/services/whoami';
import { readApiError } from 'src/app/core/utils';
import { AccessService, PERMISSIONS } from 'src/app/core/permissions';
import { incidentTitle } from 'src/app/shared/drills';
import { AuthService } from 'src/app/modules/auth/pages/data-access';
import {
  emptyMissingPersonDraft,
  MissingPersonDraft,
  missingPersonDraftProblem,
  missingPersonDraftToInput,
  MissingPersonFormComponent,
} from 'src/app/shared/missing-persons';
import {
  ButtonComponent,
  CentralHeaderComponent,
  CentralNavItem,
  ChipComponent,
  FieldComponent,
  FormSheetComponent,
  HeadingComponent,
  IconComponent,
  InputComponent,
  DrillBannerComponent,
  NoticeComponent,
  OptionCardComponent,
  RadioComponent,
  ToggleComponent,
  CheckboxComponent,
  ToastService,
  TplOps3colComponent,
  SKELETONS,
} from 'src/ui';
import {
  CENTRAL_NAV,
  DispatchBoardApi,
  AddressCandidate,
  GeoPoint,
  CALL_OUTCOME_LABELS,
  CallInput,
  CompanyRef,
  companyLabel,
  CreatedIncident,
  CreateCallInput,
  DISPATCH_WARNING_LABELS,
  distanceLabel,
  FleetVehicle,
  IncidentFact,
  IncidentPriority,
  IncidentTypeRef,
  NewCallApi,
  PRIORITY_LABELS,
  Suggestions,
  SuggestionsInput,
  PreAlertApi,
  PreAlertSent,
  searchIncidentTypes,
  IncidentSummary,
  specialtyCoverage,
  toVehicleRows,
  vehicleCountLabel,
} from '../../data-access';
import {
  CallerInstructionsCardComponent,
  CallFormComponent,
  DuplicateNoticeComponent,
  SuggestedTypeCardComponent,
  SuggestedVehiclesCardComponent,
} from './ui';

type Busy = 'alarm' | 'save' | 'link' | 'call' | null;
type SearchState = Readonly<{ options: AddressCandidate[]; searching: boolean; error: string | null; empty?: boolean }>;
type NoIncidentOutcome = Exclude<CreateCallInput['outcome'], 'LINKED'>;

const PRIORITIES: IncidentPriority[] = ['LIFE_THREAT', 'HIGH', 'MEDIUM', 'LOW'];
const NO_SEARCH: SearchState = { options: [], searching: false, error: null };

/**
 * Nueva emergencia (T-032 · docs/diseno/pantallas/escritorio/escritorio-02-nueva-emergencia.jpg · contrato 06-new-call).
 * Del primer toque a la alarma en menos de 60 s: la dirección es lo único obligatorio y lo sugerido nunca bloquea.
 * Cada cambio (dirección, hechos, clave) vuelve a pedir las sugerencias 300 ms después del último.
 */
@Component({
  selector: 'app-new-incident',
  imports: [...SKELETONS, PointPickerSheetComponent, 
    TplOps3colComponent,
    CentralHeaderComponent,
    ChipComponent,
    HeadingComponent,
    IconComponent,
    ButtonComponent,
    FormSheetComponent,
    OptionCardComponent,
    RadioComponent,
    FieldComponent,
    InputComponent,
    CallFormComponent,
    DuplicateNoticeComponent,
    SuggestedTypeCardComponent,
    SuggestedVehiclesCardComponent,
    CallerInstructionsCardComponent,
    MissingPersonFormComponent,
    NoticeComponent,
    DrillBannerComponent,
    ToggleComponent,
    CheckboxComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './new-incident.component.html',
})
export class NewIncidentComponent {
  readonly #api = inject(NewCallApi);
  readonly #toast = inject(ToastService);
  readonly #whoami = inject(WhoamiService);
  readonly #auth = inject(AuthService);
  readonly #route = inject(ActivatedRoute);
  readonly #router = inject(Router);

  readonly nav: CentralNavItem[] = CENTRAL_NAV;
  readonly priorities = PRIORITIES;
  readonly priorityLabels = PRIORITY_LABELS;
  readonly outcomes = Object.entries(CALL_OUTCOME_LABELS) as [NoIncidentOutcome, string][];

  readonly $tenantName = computed(
    () => this.#whoami.$whoami()?.user.tenantName ?? this.#auth.$user()?.tenantName ?? '',
  );
  readonly $crestUrl = computed(() => this.#whoami.$whoami()?.user.tenantLogoUrl ?? null);
  readonly $operator = computed(() => {
    const user = this.#whoami.$whoami()?.user;
    return user ? `Central de alarmas · Op. ${user.name} ${user.fatherLastName}`.trim() : 'Central de alarmas';
  });

  // Reloj del llamado: hora de recepción y tiempo transcurrido.
  readonly $now = signal(new Date());
  readonly $receivedAt = signal(new Date());
  readonly $elapsed = computed(() => {
    const seconds = Math.max(0, Math.floor((this.$now().getTime() - this.$receivedAt().getTime()) / 1000));
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  });

  // Lo que escribe la central.
  readonly $phone = signal('');
  readonly $name = signal('');
  readonly $reference = signal('');
  readonly $statement = signal('');
  readonly $facts = signal<readonly IncidentFact[]>([]);
  readonly $query = signal('');
  /** Dirección elegida de la lista; si la central escribe encima, vuelve a null (dirección corregida a mano). */
  readonly $address = signal<AddressCandidate | null>(null);
  /** Contrato 41: el punto marcado a mano en el mapa, cuando la dirección no aparece en la lista. Escribir no lo borra. */
  readonly $mapPoint = signal<GeoPoint | null>(null);
  readonly $pointSheet = signal(false);
  /** El punto de la emergencia: el marcado a mano o el de la dirección elegida. */
  readonly $location = computed(() => this.$mapPoint() ?? this.$address()?.location ?? null);
  readonly $chosenType = signal<IncidentTypeRef | null>(null);
  readonly $priorityOverride = signal<IncidentPriority | null>(null);
  /** Carros que la central marcó o desmarcó a mano, sobre la sugerencia. */
  readonly $vehicleOverrides = signal<Readonly<Record<string, boolean>>>({});
  readonly $dismissedDuplicates = signal<readonly string[]>([]);
  readonly $addressError = signal<string | null>(null);
  readonly $busy = signal<Busy>(null);
  readonly $sheet = signal<'type' | 'priority' | 'call' | null>(null);
  readonly $outcome = signal<NoIncidentOutcome>('INFORMATIVE');
  readonly $notes = signal('');
  /**
   * Contrato 55: «Crear emergencia aquí» desde la prealerta de un foco de calor (`?hotspot=&lat=&lng=&type=&near=`). El
   * punto queda marcado, la clave sugerida elegida y la emergencia se une a la prealerta al guardarla.
   */
  readonly $hotspot = signal<Readonly<{ id: string; near: string | null; typeId: string | null }> | null>(null);

  // El id lo genera el front: si la red falla y se reintenta, el backend no crea dos emergencias.
  #incidentId = crypto.randomUUID();
  #callId = crypto.randomUUID();

  /** null mientras cargan (la hoja «Cambiar la clave» lo dice en vez de «no hay claves»). */
  readonly $types = toSignal(this.#api.incidentTypes().pipe(catchError(() => of([]))), { initialValue: null });
  readonly $companies = toSignal(this.#api.companies(), { initialValue: [] as CompanyRef[] });
  readonly $openIncidents = signal<IncidentSummary[] | null>(null);
  readonly $fleet = signal<FleetVehicle[] | null>(null);
  /** Barra de la central: «2 activas» · «5 de 11 carros» (disponible = sin despacho en curso). */
  readonly $summary = computed(() => {
    const incidents = this.$openIncidents();
    const fleet = this.$fleet();
    if (!incidents || !fleet) return null;
    const available = fleet.filter((vehicle) => vehicle.status === 'AVAILABLE' && !vehicle.currentDispatch).length;
    return { activeIncidents: incidents.length, availableVehicles: available, totalVehicles: fleet.length };
  });

  readonly $search = toSignal(
    toObservable(this.$query).pipe(
      debounceTime(250),
      map((query) => query.trim()),
      distinctUntilChanged(),
      switchMap((query) => {
        if (query.length < 3 || query === this.#addressText(this.$address())) return of(NO_SEARCH);
        return this.#api.autocomplete(query).pipe(
          map(
            ({ results, providerAvailable }): SearchState => ({
              options: results,
              searching: false,
              empty: results.length === 0,
              // Sin proveedor llegan solo las direcciones que el cuerpo ya usó.
              error: providerAvailable
                ? null
                : 'El servicio de mapas no responde. Escribe la dirección completa y sigue.',
            }),
          ),
          catchError(() =>
            of<SearchState>({
              options: [],
              searching: false,
              error: 'No pudimos buscar direcciones. Escríbela completa y sigue.',
            }),
          ),
          startWith<SearchState>({ options: [], searching: true, error: null }),
        );
      }),
    ),
    { initialValue: NO_SEARCH },
  );

  readonly $suggestions = signal<Suggestions | null>(null);
  readonly $suggesting = signal(false);
  readonly #suggestionsInput = computed<SuggestionsInput>(() => {
    const address = this.$address();
    return {
      location: this.$location(),
      communeId: address?.communeId ?? null,
      facts: this.$facts(),
      incidentTypeId: this.$chosenType()?.id ?? null,
      isDrill: this.$isDrill(),
    };
  });

  /** La clave elegida por la central manda; si no, la sugerida. */
  readonly $type = computed<IncidentTypeRef | null>(
    () => this.$chosenType() ?? this.$suggestions()?.suggestedType ?? null,
  );
  readonly $matchedFacts = computed(() =>
    this.$chosenType() ? [] : this.$suggestions()?.suggestedType?.matchedFacts ?? [],
  );
  readonly $priority = computed(() => this.$priorityOverride() ?? this.$suggestions()?.priority ?? null);
  readonly $vehicleRows = computed(() =>
    toVehicleRows(this.$suggestions()?.vehicles ?? [], this.$fleet() ?? [], this.$companies()),
  );
  readonly $selectedVehicleIds = computed(() => {
    const overrides = this.$vehicleOverrides();
    return this.$vehicleRows()
      .filter((row) => overrides[row.vehicleId] ?? row.preselected)
      .map((row) => row.vehicleId);
  });
  /** Contrato 16 · se recalcula con lo que marca la central (desmarcar el carro que cubría una especialidad avisa). */
  readonly $specialtyCoverage = computed(() =>
    specialtyCoverage(this.$suggestions()?.requiredSpecialties ?? [], this.$vehicleRows(), this.$selectedVehicleIds()),
  );
  /** «1 carro de jefatura, 2 bombas y 1 cisterna». */
  readonly $missing = computed(() => {
    const missing = (this.$suggestions()?.missingResources ?? []).map((r) =>
      vehicleCountLabel(r.vehicleType, r.missing),
    );
    return missing.length ? new Intl.ListFormat('es', { type: 'conjunction' }).format(missing) : null;
  });
  readonly $duplicate = computed(
    () => this.$suggestions()?.duplicates.find((d) => !this.$dismissedDuplicates().includes(d.incidentId)) ?? null,
  );

  readonly $addressHint = computed(() => {
    const station = this.$suggestions()?.nearestStation;
    const parts = [
      this.$mapPoint()
        ? 'Punto marcado en el mapa'
        : this.$address()
        ? null
        : this.$query().trim()
        ? 'Dirección escrita a mano: se guarda tal cual'
        : 'Elige de la lista o escríbela completa',
    ];
    if (station && this.$location())
      parts.push(`cuartel más cercano: ${this.#stationLabel(station)} (${distanceLabel(station.distanceMeters)})`);
    return parts.filter(Boolean).join(' · ');
  });

  // ---------- Preaviso (contrato 08) ----------
  readonly #preAlerts = inject(PreAlertApi);
  readonly $preAlert = signal<PreAlertSent | null>(null);
  readonly $sendingPreAlert = signal(false);
  #autoPreAlertTried = false;
  /** «2ª Cía» (o «1ª y 2ª Cía»): las sugerencias traen `preAlert` cuando hay punto y un cuartel cerca. */
  readonly $preAlertTarget = computed(() => {
    const suggestion = this.$suggestions()?.preAlert;
    if (!suggestion || !this.$location()) return null;
    const numbers = suggestion.companies.map((c) => c.number).sort((a, b) => a - b);
    return `${new Intl.ListFormat('es', { type: 'conjunction' }).format(numbers.map(companyLabel))} Cía`;
  });

  preAlert(trigger: 'MANUAL' | 'AUTOMATIC' = 'MANUAL') {
    const address = this.$address();
    const location = this.$location();
    if (!location || this.$preAlert() || this.$sendingPreAlert()) return;
    this.$sendingPreAlert.set(true);
    this.#preAlerts
      .send({
        id: this.#incidentId,
        location,
        addressLabel: address?.label ?? (this.$query().trim() || null),
        incidentTypeId: this.$type()?.id ?? null,
        priority: this.$priority(),
        trigger,
        ...(this.$isDrill() ? { isDrill: true } : {}),
      })
      .pipe(finalize(() => this.$sendingPreAlert.set(false)))
      .subscribe({
        next: (sent) => this.$preAlert.set(sent),
        error: (error) => {
          // El automático no molesta si el cuerpo lo apagó o la prioridad no alcanza: queda el botón manual.
          if (trigger === 'AUTOMATIC') return;
          const code = readApiError(error).code;
          this.#toast.show(code === 'NO_STATION_NEARBY' ? 'No hay un cuartel con punto cerca para preavisar.' : 'No se pudo enviar el preaviso. Inténtalo de nuevo.', 'error');
        },
      });
  }

  /** Llamado sin emergencia o pantalla cerrada sin alarma: llega «Preaviso cancelado». */
  #cancelPreAlert(reason: 'NO_INCIDENT' | 'SCREEN_CLOSED') {
    const sent = this.$preAlert();
    if (!sent) return;
    this.$preAlert.set(null);
    this.#preAlerts.cancel(sent.id, reason).subscribe({ error: () => undefined });
  }

  private readonly form = viewChild.required(CallFormComponent);

  constructor() {
    const destroyRef = inject(DestroyRef);
    const clock = setInterval(() => this.$now.set(new Date()), 1000);
    destroyRef.onDestroy(() => {
      clearInterval(clock);
      // Se sale sin dar la alarma: el preaviso no queda colgado.
      this.#cancelPreAlert('SCREEN_CLOSED');
    });

    toObservable(this.#suggestionsInput)
      .pipe(
        debounceTime(300),
        tap(() => this.$suggesting.set(true)),
        switchMap((input) =>
          this.#api.suggestions(input).pipe(
            map((suggestions) => ({ input, suggestions })),
            catchError(() => of(null)),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((result) => {
        this.$suggesting.set(false);
        // Sin respuesta se conserva la sugerencia anterior: la central igual puede dar la alarma.
        if (!result) return;
        this.#setSuggestions(result.input, result.suggestions);
        // Preaviso automático: si el cuerpo lo activó y la clave alcanza la prioridad, sale solo una vez por llamado.
        if (result.suggestions.preAlert?.auto && !this.#autoPreAlertTried) {
          this.#autoPreAlertTried = true;
          this.preAlert('AUTOMATIC');
        }
      });

    this.#loadSummary();
    this.#fromHotspot();
  }

  /** Lee la prealerta de la URL y, cuando llegan las claves, elige la sugerida. */
  #fromHotspot() {
    const params = this.#route.snapshot.queryParamMap;
    const id = params.get('hotspot');
    const lat = Number(params.get('lat'));
    const lng = Number(params.get('lng'));
    if (!id || !Number.isFinite(lat) || !Number.isFinite(lng) || (!lat && !lng)) return;
    const near = params.get('near');
    this.$hotspot.set({ id, near, typeId: params.get('type') });
    this.$mapPoint.set({ lat, lng });
    this.$query.set(near ? `Foco de calor ${near}` : 'Foco de calor');
    const pick = effect(() => {
      const types = this.$types();
      const typeId = this.$hotspot()?.typeId;
      if (!types) return;
      const type = typeId ? types.find((t) => t.id === typeId) : null;
      if (type) untracked(() => this.$chosenType() ?? this.$chosenType.set(type));
      pick.destroy();
    });
  }

  onQuery(text: string) {
    this.$query.set(text);
    this.$addressError.set(null);
    if (this.$address() && text !== this.#addressText(this.$address())) this.$address.set(null);
  }

  pickAddress(option: AddressCandidate) {
    this.$address.set(option);
    this.$mapPoint.set(null);
    this.$query.set(this.#addressText(option));
    this.$addressError.set(null);
    if (option.location) return;
    // El proveedor entrega el punto aparte. Sin él igual se despacha: solo faltan duplicados y distancias.
    this.#api.place(option.id).subscribe({
      next: (place) => this.$address() === option && this.$address.set({ ...option, location: place.location }),
      error: () => undefined,
    });
  }

  /** Contrato 41: «Marcar en el mapa». */
  pointPicked(point: GeoPoint) {
    this.$mapPoint.set(point);
    this.$pointSheet.set(false);
    this.$addressError.set(null);
  }

  // «Cambiar la clave»: con buscador por código o por texto (el árbol RM tiene más de cien claves).
  readonly $typeQuery = signal('');
  /**
   * Búsqueda de personas (contrato 23): la clave sugerida o elegida es búsqueda, así que se pide la ficha. Lo mínimo para
   * dar la alarma; el resto se completa en el detalle. Sin ficha igual se puede dar la alarma.
   */
  readonly $isSearch = computed(() => {
    const type = this.$type();
    return !!type && !!this.$types()?.find((option) => option.id === type.id)?.isSearch;
  });
  readonly $missingDraft = signal<MissingPersonDraft>(emptyMissingPersonDraft());
  /**
   * Simulacro (contrato 28): se elige antes de dar la alarma y no cambia después. Con un preaviso ya enviado queda fijo,
   * porque el preaviso se convierte en la alarma con el mismo valor.
   */
  readonly $isDrill = signal(false);
  /**
   * Contrato 33: un cuerpo en capacitación puede practicar el SCI completo en un simulacro. La casilla viene marcada si
   * el cuerpo lo ofrece; desmarcada, el simulacro va con el modo de siempre.
   */
  readonly #commandSettings = toSignal(inject(DispatchBoardApi).settings().pipe(map((settings) => settings.command), catchError(() => of(null))), { initialValue: null });
  readonly $offerFullSci = computed(() => this.#commandSettings()?.sciLevel === 'TRAINING' && this.$isDrill());
  readonly $practiceFullSci = signal<boolean | null>(null);
  readonly $fullSciChecked = computed(() => this.$practiceFullSci() ?? !!this.#commandSettings()?.fullSciInDrills);
  readonly $missingProblem = signal<string | null>(null);
  readonly canSeeSensitive = inject(AccessService).can(PERMISSIONS.SEARCHES.SEE_SENSITIVE);

  readonly $filteredTypes = computed(() => searchIncidentTypes(this.$types() ?? [], this.$typeQuery()));

  openTypeSheet() {
    this.$typeQuery.set('');
    this.$sheet.set('type');
    // Se escribe de inmediato, sin tener que apretar el buscador.
    setTimeout(() => document.getElementById('type-search')?.focus());
  }

  /** Enter en el buscador elige el primer resultado. */
  pickFirstType() {
    const first = this.$filteredTypes()[0];
    if (first) this.pickType(first);
  }

  pickType(type: IncidentTypeRef) {
    this.$chosenType.set(type);
    // La nueva clave trae su prioridad y su material mínimo.
    this.$priorityOverride.set(null);
    this.$vehicleOverrides.set({});
    this.$sheet.set(null);
  }

  pickPriority(priority: IncidentPriority) {
    this.$priorityOverride.set(priority);
    this.$sheet.set(null);
  }

  toggleVehicle(vehicleId: string) {
    const selected = this.$selectedVehicleIds().includes(vehicleId);
    this.$vehicleOverrides.update((overrides) => ({ ...overrides, [vehicleId]: !selected }));
  }

  dismissDuplicate(incidentId: string) {
    this.$dismissedDuplicates.update((ids) => [...ids, incidentId]);
  }

  /** «Dar la alarma» (con los carros marcados) o «Guardar sin despachar». */
  createIncident(dispatch: boolean) {
    if (this.$busy()) return;
    const label = this.$query().trim();
    if (!label && !this.$location()) {
      this.$addressError.set('Escribe la dirección para dar la alarma.');
      this.form().focusAddress();
      return;
    }
    const missingPersons = this.#missingPersons();
    if (missingPersons === null) return;
    const address = this.$address();
    // Los carros son los que la central vio al apretar; la clave y la prioridad, las de los hechos marcados.
    const dispatchVehicleIds = dispatch ? this.$selectedVehicleIds() : [];
    this.$busy.set(dispatch ? 'alarm' : 'save');
    this.#freshSuggestions()
      .pipe(
        switchMap(() =>
          this.#api.createIncident({
            id: this.#incidentId,
            call: this.#call(),
            address: {
              label: address?.label ?? label,
              communeId: address?.communeId ?? null,
              location: this.$location(),
              reference: this.$reference().trim() || null,
              placeId: address?.id ?? null,
              corrected: !address || !!this.$mapPoint(),
            },
            facts: this.$facts(),
            preliminaryTypeId: this.$type()?.id ?? null,
            priority: this.$priority(),
            dispatchVehicleIds,
            missingPersons,
            isDrill: this.$isDrill(),
            ...(this.$offerFullSci() ? { practiceFullSci: this.$fullSciChecked() } : {}),
            hotspotAlertId: this.$hotspot()?.id ?? null,
          }),
        ),
        finalize(() => this.$busy.set(null)),
      )
      .subscribe({
        next: (incident) => {
          this.#toast.show(this.#createdMessage(incident, dispatch));
          this.#warnDispatches(incident);
          this.reset();
          // A la emergencia recién creada, abierta en el tablero: para otra, «Nueva emergencia».
          void this.#router.navigate(['/dispatch'], { queryParams: { incident: incident.id } });
        },
        error: (error) => {
          const code = readApiError(error).code;
          if (code === 'DRILL_MISMATCH') return this.#toast.show('El preaviso se mandó con otro valor de «Es simulacro». Deja el interruptor como estaba al preavisar.', 'error');
          // La prealerta se cerró mientras tanto: se guarda igual, sin unirla.
          if (code === 'HOTSPOT_ALERT_CLOSED' || code === 'HOTSPOT_ALERT_NOT_FOUND') {
            this.$hotspot.update((hotspot) => hotspot && { ...hotspot, id: '' });
            return this.#toast.show('Esa prealerta ya se cerró. Vuelve a apretar para crear la emergencia sin unirla.', 'warning');
          }
          return this.#failed(error, 'No se pudo guardar la emergencia. Inténtalo de nuevo: no se duplicará.');
        },
      });
  }

  /** «Unir a la emergencia N»: el llamado queda ligado a esa emergencia y no se crea otra. */
  linkToDuplicate() {
    const duplicate = this.$duplicate();
    if (!duplicate || this.$busy()) return;
    this.$busy.set('link');
    this.#api
      .createCall({
        ...this.#call(),
        id: this.#callId,
        outcome: 'LINKED',
        incidentId: duplicate.incidentId,
        facts: this.$facts(),
        notes: null,
      })
      .pipe(finalize(() => this.$busy.set(null)))
      .subscribe({
        next: () => {
          this.#toast.show(`Llamado unido a la emergencia ${duplicate.number}.`);
          this.reset();
          void this.#router.navigate(['/dispatch'], { queryParams: { incident: duplicate.incidentId } });
        },
        error: (error) => {
          if (readApiError(error).code === 'INCIDENT_CLOSED') {
            this.dismissDuplicate(duplicate.incidentId);
            this.#toast.show(`La emergencia ${duplicate.number} ya se cerró. Crea una nueva.`, 'warning');
            return;
          }
          this.#failed(error, 'No se pudo unir el llamado. Inténtalo de nuevo.');
        },
      });
  }

  /** «Llamado sin emergencia»: informativo, falsa alarma o derivado, con una nota. */
  saveCallOnly() {
    if (this.$busy()) return;
    this.$busy.set('call');
    const outcome = this.$outcome();
    this.#api
      .createCall({
        ...this.#call(),
        id: this.#callId,
        outcome,
        incidentId: null,
        facts: this.$facts(),
        notes: this.$notes().trim() || null,
      })
      .pipe(finalize(() => this.$busy.set(null)))
      .subscribe({
        next: () => {
          this.#toast.show(`Llamado guardado como ${CALL_OUTCOME_LABELS[outcome].toLowerCase()}.`);
          this.$sheet.set(null);
          this.#cancelPreAlert('NO_INCIDENT');
          this.reset();
        },
        error: (error) => this.#failed(error, 'No se pudo guardar el llamado. Inténtalo de nuevo.'),
      });
  }

  /** Deja la pantalla lista para el próximo llamado. */
  /** La ficha para `POST /incidents`: vacía no va; a medias, avisa y no deja crear (null). */
  #missingPersons() {
    const draft = this.$missingDraft();
    const empty = JSON.stringify(draft) === JSON.stringify(emptyMissingPersonDraft());
    if (!this.$isSearch() || empty) return [];
    const problem = missingPersonDraftProblem(draft);
    this.$missingProblem.set(problem);
    if (problem) return null;
    return [{ id: crypto.randomUUID(), ...missingPersonDraftToInput(draft, { withSensitive: this.canSeeSensitive }) }];
  }

  reset() {
    if (this.$hotspot()) {
      this.$hotspot.set(null);
      void this.#router.navigate([], { relativeTo: this.#route, queryParams: {}, replaceUrl: true });
    }
    // Con alarma, el preaviso ya pasó a ser la alarma (mismo id): solo se olvida aquí.
    this.$preAlert.set(null);
    this.#autoPreAlertTried = false;
    this.#incidentId = crypto.randomUUID();
    this.#callId = crypto.randomUUID();
    this.$receivedAt.set(new Date());
    this.$phone.set('');
    this.$name.set('');
    this.$reference.set('');
    this.$statement.set('');
    this.$facts.set([]);
    this.$query.set('');
    this.$address.set(null);
    this.$mapPoint.set(null);
    this.$chosenType.set(null);
    this.$missingDraft.set(emptyMissingPersonDraft());
    this.$isDrill.set(false);
    this.$practiceFullSci.set(null);
    this.$missingProblem.set(null);
    this.$priorityOverride.set(null);
    this.$vehicleOverrides.set({});
    this.$dismissedDuplicates.set([]);
    this.$addressError.set(null);
    this.$outcome.set('INFORMATIVE');
    this.$notes.set('');
    this.#loadSummary();
    this.form().focusAddress();
  }

  /** «2ª Cía» o «1ª y 2ª Cía». */
  preAlertCompanies(sent: PreAlertSent): string {
    const numbers = sent.companies.map((c) => c.number).sort((a, b) => a - b);
    return `${new Intl.ListFormat('es', { type: 'conjunction' }).format(numbers.map(companyLabel))} Cía`;
  }

  /** «01:40» de una hora ISO. */
  clock(iso: string): string {
    return new Date(iso).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', hour12: false });
  }

  time(date: Date): string {
    return date.toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
  }

  value(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  #suggestedKey: string | null = null;

  #setSuggestions(input: SuggestionsInput, suggestions: Suggestions) {
    this.#suggestedKey = JSON.stringify(input);
    this.$suggestions.set(suggestions);
  }

  /**
   * Si la central guarda antes de que lleguen las sugerencias de lo último que marcó, se piden ahora (máx. 1,5 s) para
   * no guardar sin clave. Si no llegan, se guarda igual con lo que hay: en emergencia nada bloquea.
   */
  #freshSuggestions() {
    return defer(() => {
      const input = this.#suggestionsInput();
      if (this.$chosenType() || this.#suggestedKey === JSON.stringify(input)) return of(null);
      return this.#api.suggestions(input).pipe(
        timeout(1500),
        tap((suggestions) => this.#setSuggestions(input, suggestions)),
        catchError(() => of(null)),
      );
    });
  }

  /** «2ª Cía» (o «1ª y 3ª Cía» si lo comparten); sin compañías conocidas, el nombre del cuartel. */
  #stationLabel(station: NonNullable<Suggestions['nearestStation']>): string {
    const numbers = station.companyIds
      .map((id) => this.$companies().find((c) => c.id === id)?.number)
      .filter((n): n is number => n !== undefined);
    if (!numbers.length) return station.name;
    return `${new Intl.ListFormat('es', { type: 'conjunction' }).format(
      numbers.sort((a, b) => a - b).map(companyLabel),
    )} Cía`;
  }

  #loadSummary() {
    this.#api
      .openIncidents()
      .subscribe({ next: (incidents) => this.$openIncidents.set(incidents), error: () => undefined });
    this.#api.vehicles().subscribe({ next: (fleet) => this.$fleet.set(fleet), error: () => undefined });
  }

  #call(): CallInput {
    return {
      callerPhone: this.$phone().replace(/\s+/g, '') || null,
      callerName: this.$name().trim() || null,
      statement: this.$statement().trim() || null,
      receivedAt: this.$receivedAt().toISOString(),
    };
  }

  #addressText(address: AddressCandidate | null): string {
    return address?.label ?? '';
  }

  #createdMessage(incident: CreatedIncident, dispatch: boolean): string {
    const type = incident.preliminaryType ? ` · ${incident.preliminaryType.code} ${incident.preliminaryType.name}` : '';
    const title = incidentTitle(incident.number, incident.isDrill);
    if (!dispatch || !incident.dispatches.length) return `${title}${type} guardada sin despacho.`;
    const count = incident.dispatches.length;
    return `${title}${type}: alarma ${incident.isDrill ? 'de simulacro ' : ''}dada a ${count} ${count === 1 ? 'carro' : 'carros'}.`;
  }

  /** Despachos con aviso (fuera de servicio, en otra emergencia, sin maquinista): se informan, no se bloquean. */
  #warnDispatches(incident: CreatedIncident) {
    const warnings = incident.dispatches
      .filter((dispatch) => dispatch.warnings.length)
      .map(
        (dispatch) =>
          `${dispatch.vehicleCode} ${dispatch.warnings.map((code) => DISPATCH_WARNING_LABELS[code]).join(' y ')}`,
      );
    if (warnings.length)
      setTimeout(() => this.#toast.show(`Despachado con aviso: ${warnings.join('; ')}.`, 'warning'), 3200);
  }

  #failed(error: unknown, fallback: string) {
    const apiError = readApiError(error);
    if (apiError.code === 'ADDRESS_REQUIRED') {
      this.$addressError.set('Escribe la dirección para dar la alarma.');
      this.form().focusAddress();
      return;
    }
    if (apiError.status === 0) {
      this.#toast.show('No hay conexión. Vuelve a intentarlo: la emergencia no se duplicará.', 'error');
      return;
    }
    this.#toast.show(fallback, 'error');
  }
}
