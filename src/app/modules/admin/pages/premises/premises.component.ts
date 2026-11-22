import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Geolocation } from '@capacitor/geolocation';
import { catchError, debounceTime, distinctUntilChanged, finalize, firstValueFrom, map, of, startWith, switchMap } from 'rxjs';
import { AccessService, PREMISES_MANAGE } from 'src/app/core/permissions';
import { FilesService } from 'src/app/core/services/files';
import { RealtimeService } from 'src/app/core/services/realtime';
import { ThemeService } from 'src/app/core/services/theme.service';
import { WhoamiService } from 'src/app/core/services/whoami';
import { readApiError } from 'src/app/core/utils';
import { TenantStructureService } from 'src/app/modules/tenant-setup/data-access/tenant-structure.service';
import { FieldNote, Premises, PremisesApi, PremisesSummary, toAttackCard } from 'src/app/shared/premises';
import { environment } from 'src/environments/environment';
import {
  AttackCard,
  AttackCardComponent,
  AutocompleteComponent,
  AutocompleteOption,
  ButtonComponent,
  ChipComponent,
  ChoiceChipComponent,
  CONSTRUCTION_TEXT,
  ConstructionMaterial,
  ConfirmService,
  constructionLine,
  DATA_TABLE,
  EmptyStateComponent,
  FieldComponent,
  HeadingComponent,
  IconComponent,
  InputComponent,
  MapArea,
  MapComponent,
  MapMarker,
  MapPoint,
  NoticeComponent,
  PREMISES_ITEM_KIND_TEXT,
  PREMISES_SEVERITY_ICON,
  PREMISES_SEVERITY_TEXT,
  PREMISES_USE_TEXT,
  PremisesItemKind,
  PremisesItemSeverity,
  PremisesUse,
  SectionLabelComponent,
  SegmentedComponent,
  SegmentedOption,
  SelectComponent,
  SkeletonComponent,
  ToastService,
  TplAdminMasterDetailComponent,
} from 'src/ui';

type Tab = 'active' | 'notes' | 'archived';
type DetailMode = 'view' | 'edit' | 'new' | 'note';
type Scope = 'BUILDING' | 'AREA';
interface ItemRow { id?: string; kind: PremisesItemKind; title: string; detail: string; severity: PremisesItemSeverity }
type AddressSearch = Readonly<{ results: readonly { id: string; label: string; location: MapPoint | null }[]; searching: boolean; message: string | null }>;

/** Radio por defecto y rango de cada alcance (decisión 1 del contrato 30). */
const RADIUS: Record<Scope, { value: number; min: number; max: number }> = {
  BUILDING: { value: 30, min: 5, max: 100 },
  AREA: { value: 150, min: 20, max: 500 },
};
const MAX_ITEMS = 30;
const FILE_TYPES = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
const FILE_MAX_BYTES = 20 * 1024 * 1024;
const NO_SEARCH: AddressSearch = { results: [], searching: false, message: null };

/**
 * Inmuebles del cuerpo (contrato 30, T-060): las fichas del lugar que la tablet, la central y el oficial ven en la
 * tarjeta de ataque. Un inmueble (una casa, un colegio) aplica en un radio chico; una calle o un sector («Pasaje
 * angosto»), en uno más grande. Cada ficha lleva sus datos (accesos, riesgos, cortes, fuentes de agua), la construcción
 * y sus planos. «Notas por revisar» trae lo que dejaron los carros y los oficiales en terreno: se aprueba en un inmueble
 * (o en uno nuevo) o se descarta. Leen quienes tienen la central o la administración; editan `premises:manage` o la
 * configuración del cuerpo.
 */
@Component({
  selector: 'app-premises',
  templateUrl: './premises.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TplAdminMasterDetailComponent,
    ...DATA_TABLE,
    AttackCardComponent,
    AutocompleteComponent,
    ButtonComponent,
    ChipComponent,
    ChoiceChipComponent,
    EmptyStateComponent,
    FieldComponent,
    HeadingComponent,
    IconComponent,
    InputComponent,
    MapComponent,
    NoticeComponent,
    SectionLabelComponent,
    SegmentedComponent,
    SelectComponent,
    SkeletonComponent,
  ],
})
export class PremisesComponent {
  readonly #api = inject(PremisesApi);
  readonly #access = inject(AccessService);
  readonly #whoami = inject(WhoamiService);
  readonly #theme = inject(ThemeService);
  readonly #toast = inject(ToastService);
  readonly #confirm = inject(ConfirmService);
  readonly #files = inject(FilesService);
  readonly #structure = inject(TenantStructureService);
  readonly #fb = inject(FormBuilder);

  readonly tilesUrl = environment.mapTilesUrl;
  readonly $dark = computed(() => this.#theme.$resolvedMode() === 'dark');
  readonly useText = PREMISES_USE_TEXT;
  readonly uses = Object.keys(PREMISES_USE_TEXT) as PremisesUse[];
  readonly materialText = CONSTRUCTION_TEXT;
  readonly materials = Object.keys(CONSTRUCTION_TEXT) as ConstructionMaterial[];
  readonly kindText = PREMISES_ITEM_KIND_TEXT;
  readonly kinds = Object.keys(PREMISES_ITEM_KIND_TEXT) as PremisesItemKind[];
  readonly severityText = PREMISES_SEVERITY_TEXT;
  readonly severityIcon = PREMISES_SEVERITY_ICON;
  readonly severities: PremisesItemSeverity[] = ['INFO', 'WARNING', 'CRITICAL'];
  readonly scopeOptions: SegmentedOption<Scope>[] = [
    { value: 'BUILDING', label: 'Inmueble' },
    { value: 'AREA', label: 'Calle o sector' },
  ];
  readonly maxItems = MAX_ITEMS;

  readonly $canManage = computed(() => {
    this.#whoami.$whoami();
    return this.#access.can(PREMISES_MANAGE);
  });

  // ---------- Lista ----------
  readonly $loaded = signal(false);
  readonly $premises = signal<PremisesSummary[]>([]);
  readonly $archived = signal<PremisesSummary[] | null>(null);
  readonly $notes = signal<FieldNote[]>([]);
  readonly $tab = signal<Tab>('active');
  readonly $query = signal('');
  readonly $tabOptions = computed<SegmentedOption<Tab>[]>(() => [
    { value: 'active', label: `Fichas · ${this.$premises().length}` },
    ...(this.$canManage() ? [{ value: 'notes' as const, label: `Notas por revisar · ${this.$notes().length}` }] : []),
    { value: 'archived', label: 'Archivados' },
  ]);
  readonly $list = computed(() => {
    const source = this.$tab() === 'archived' ? (this.$archived() ?? []) : this.$premises();
    const query = normalize(this.$query());
    return query ? source.filter((item) => normalize(`${item.name ?? ''} ${item.address}`).includes(query)) : source;
  });

  // ---------- Detalle ----------
  readonly $mode = signal<DetailMode | null>(null);
  readonly $selected = signal<Premises | null>(null);
  readonly $selectedNote = signal<FieldNote | null>(null);
  readonly $detailLoading = signal(false);
  readonly $saving = signal(false);
  readonly $formError = signal<string | null>(null);
  readonly $editing = computed(() => this.$mode() === 'edit' || this.$mode() === 'new');
  readonly $preview = computed<AttackCard | null>(() => {
    const premises = this.$selected();
    if (!premises) return null;
    const card = toAttackCard({ premises: premises.scope === 'BUILDING' ? [{ ...premises, distanceMeters: 0 }] : [], areaItems: premises.scope === 'AREA' ? premises.items.map((item) => ({ ...item, premisesId: premises.id, premisesName: premises.name })) : [] });
    return card;
  });

  readonly form = this.#fb.nonNullable.group({
    name: ['', Validators.maxLength(120)],
    address: ['', [Validators.required, Validators.maxLength(300)]],
    scope: ['BUILDING' as Scope],
    radiusMeters: [String(RADIUS.BUILDING.value)],
    use: ['HOUSING' as PremisesUse],
    floors: ['', Validators.pattern(/^\d{0,3}$/)],
    basements: ['', Validators.pattern(/^\d{0,2}$/)],
    companyId: [''],
  });
  readonly $construction = signal<ReadonlySet<ConstructionMaterial>>(new Set());
  readonly $items = signal<ItemRow[]>([]);
  readonly $point = signal<MapPoint | null>(null);
  readonly $locating = signal(false);
  readonly $pointMissing = signal(false);
  readonly $scope = toSignal(this.form.controls.scope.valueChanges, { initialValue: 'BUILDING' as Scope });
  readonly $radiusHint = computed(() => {
    const range = RADIUS[this.$scope()];
    return `Hasta dónde aplica, en metros: de ${range.min} a ${range.max}.`;
  });

  // ---------- Dirección (contrato 06: /geocoding/*) ----------
  readonly #addressQuery = signal('');
  readonly $addressSearch = toSignal(
    toObservable(this.#addressQuery).pipe(
      debounceTime(300),
      map((query) => query.trim()),
      distinctUntilChanged(),
      switchMap((query) => {
        if (query.length < 3) return of(NO_SEARCH);
        return this.#structure.searchAddress(query).pipe(
          map(({ results, providerAvailable }): AddressSearch => ({
            results,
            searching: false,
            message: !providerAvailable ? 'El servicio de mapas no responde. Marca el punto en el mapa.' : results.length ? null : 'No encontramos esa dirección. Marca el punto en el mapa.',
          })),
          catchError((error) =>
            of<AddressSearch>({ results: [], searching: false, message: readApiError(error).status === 403 ? 'Tu cargo no puede buscar direcciones: marca el punto en el mapa.' : 'No pudimos buscar la dirección. Marca el punto en el mapa.' }),
          ),
          startWith<AddressSearch>({ results: [], searching: true, message: null }),
        );
      }),
    ),
    { initialValue: NO_SEARCH },
  );
  readonly $addressOptions = computed<AutocompleteOption[]>(() => this.$addressSearch().results.map(({ id, label }) => ({ id, label })));

  // ---------- Notas ----------
  readonly $notePremisesId = signal<string>('');
  readonly $noteReason = signal('');

  // ---------- Mapa ----------
  readonly $center = computed<MapPoint>(() => this.$point() ?? this.$selected()?.location ?? this.$premises()[0]?.location ?? environment.mapDefaultCenter);
  readonly $focus = computed(() => this.$point() ?? this.$selected()?.location ?? this.$selectedNote()?.location ?? null);
  readonly $markers = computed<MapMarker[]>(() => {
    const selectedId = this.$selected()?.id;
    const markers: MapMarker[] = this.$list().map((item) => ({
      id: item.id,
      kind: 'pin',
      point: item.location,
      label: '',
      title: item.name ?? item.address,
      tone: item.scope === 'AREA' ? 'warning' : 'info',
      selected: item.id === selectedId,
    }));
    const point = this.$point();
    if (this.$editing() && point) markers.push({ id: 'draft', kind: 'pin', point, label: '', title: 'Punto del inmueble', tone: 'alarm' });
    const note = this.$selectedNote();
    if (this.$mode() === 'note' && note) markers.push({ id: 'note', kind: 'pin', point: note.location, label: '', title: `Nota: ${note.title}`, tone: 'alarm' });
    return markers;
  });
  /** El radio donde aplica la ficha elegida (o la que se está editando). */
  readonly $areas = computed<MapArea[]>(() => {
    if (this.$editing()) {
      const point = this.$point();
      const radius = Number(this.form.controls.radiusMeters.value);
      return point && radius > 0 ? [{ id: 'draft', ring: circle(point, radius), label: '', tone: this.$scope() === 'AREA' ? 'warning' : 'info' }] : [];
    }
    const premises = this.$selected();
    return premises ? [{ id: premises.id, ring: circle(premises.location, premises.radiusMeters), label: '', tone: premises.scope === 'AREA' ? 'warning' : 'info', selected: true }] : [];
  });

  constructor() {
    this.#load();
    const realtime = inject(RealtimeService);
    realtime
      .watch({ rooms: () => [realtime.tenantRoom()], types: ['premises.updated', 'field-note.created', 'field-note.reviewed'], pollMs: 60_000 })
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.#load());
  }

  #load() {
    this.#api.list().subscribe({
      next: ({ items }) => {
        this.$premises.set(sortByName(items));
        this.$loaded.set(true);
      },
      error: () => this.$loaded.set(true),
    });
    if (this.$canManage()) this.#api.notes('PENDING').subscribe({ next: ({ items }) => this.$notes.set(items), error: () => undefined });
    if (this.$archived()) this.#loadArchived();
  }

  #loadArchived() {
    this.#api.list({ archived: true }).subscribe({ next: ({ items }) => this.$archived.set(sortByName(items.filter((item) => item.archivedAt))), error: () => undefined });
  }

  setTab(tab: Tab) {
    this.$tab.set(tab);
    if (tab === 'archived' && !this.$archived()) this.#loadArchived();
  }

  // ---------- Abrir y cerrar ----------
  open(summary: Pick<PremisesSummary, 'id'>) {
    this.$selectedNote.set(null);
    this.$point.set(null);
    this.$formError.set(null);
    this.$mode.set('view');
    this.$detailLoading.set(true);
    this.#api
      .find(summary.id)
      .pipe(finalize(() => this.$detailLoading.set(false)))
      .subscribe({
        next: (premises) => this.$selected.set(premises),
        error: (error) => {
          this.#toast.show(saveError(error), 'error');
          this.close();
        },
      });
  }

  openFromMap(id: string) {
    if (this.$editing() || id === 'draft' || id === 'note') return;
    this.open({ id });
  }

  close() {
    this.$mode.set(null);
    this.$selected.set(null);
    this.$selectedNote.set(null);
    this.$point.set(null);
  }

  // ---------- Crear y editar ----------
  startNew(from?: Partial<Pick<Premises, 'location' | 'address'>>) {
    this.$selected.set(null);
    this.$selectedNote.set(null);
    this.form.reset({ name: '', address: from?.address ?? '', scope: 'BUILDING', radiusMeters: String(RADIUS.BUILDING.value), use: 'HOUSING', floors: '', basements: '', companyId: '' });
    this.$construction.set(new Set());
    this.$items.set([]);
    this.$point.set(from?.location ?? null);
    this.$pointMissing.set(false);
    this.$formError.set(null);
    this.#addressQuery.set('');
    this.$mode.set('new');
  }

  startEdit() {
    const premises = this.$selected();
    if (!premises) return;
    this.form.reset({
      name: premises.name ?? '',
      address: premises.address,
      scope: premises.scope,
      radiusMeters: String(premises.radiusMeters),
      use: premises.use,
      floors: premises.floors === null ? '' : String(premises.floors),
      basements: premises.basements === null ? '' : String(premises.basements),
      companyId: premises.companyId ?? '',
    });
    this.$construction.set(new Set(premises.construction));
    this.$items.set(premises.items.map((item) => ({ id: item.id, kind: item.kind, title: item.title, detail: item.detail ?? '', severity: item.severity })));
    this.$point.set(premises.location);
    this.$pointMissing.set(false);
    this.$formError.set(null);
    this.#addressQuery.set('');
    this.$mode.set('edit');
  }

  /** Al cambiar el alcance, el radio vuelve al de ese alcance si no se había tocado. */
  setScope(scope: Scope) {
    const radius = Number(this.form.controls.radiusMeters.value);
    const previous = this.form.controls.scope.value;
    this.form.controls.scope.setValue(scope);
    if (!radius || radius === RADIUS[previous].value) this.form.controls.radiusMeters.setValue(String(RADIUS[scope].value));
  }

  typeAddress(text: string) {
    this.form.controls.address.setValue(text);
    this.form.controls.address.markAsTouched();
    this.#addressQuery.set(text);
  }

  pickAddress(option: AutocompleteOption) {
    const candidate = this.$addressSearch().results.find((result) => result.id === option.id);
    if (!candidate) return;
    this.form.controls.address.setValue(candidate.label);
    if (candidate.location) return this.$point.set(candidate.location);
    this.#structure.addressPlace(candidate.id).subscribe({ next: (place) => place.location && this.$point.set(place.location), error: () => undefined });
  }

  pick(point: MapPoint) {
    if (!this.$editing()) return;
    this.$point.set({ lat: Number(point.lat.toFixed(6)), lng: Number(point.lng.toFixed(6)) });
    this.$pointMissing.set(false);
  }

  async locateMe() {
    this.$locating.set(true);
    try {
      const { coords } = await Geolocation.getCurrentPosition({ enableHighAccuracy: true, timeout: 15_000, maximumAge: 0 });
      this.$point.set({ lat: Number(coords.latitude.toFixed(6)), lng: Number(coords.longitude.toFixed(6)) });
      this.$pointMissing.set(false);
    } catch {
      this.#toast.show('No pudimos leer el GPS. Marca el punto en el mapa.', 'warning');
    } finally {
      this.$locating.set(false);
    }
  }

  toggleMaterial(material: ConstructionMaterial) {
    this.$construction.update((current) => {
      const next = new Set(current);
      if (next.has(material)) next.delete(material);
      else next.add(material);
      return next;
    });
  }

  addItem() {
    if (this.$items().length >= MAX_ITEMS) return;
    this.$items.update((items) => [...items, { kind: 'ACCESS', title: '', detail: '', severity: 'INFO' }]);
  }

  updateItem(index: number, changes: Partial<ItemRow>) {
    this.$items.update((items) => items.map((item, i) => (i === index ? { ...item, ...changes } : item)));
  }

  removeItem(index: number) {
    this.$items.update((items) => items.filter((_, i) => i !== index));
  }

  error(name: keyof typeof this.form.controls): string | null {
    const control = this.form.controls[name];
    if (!control.touched || control.valid) return null;
    if (control.hasError('required')) return 'Este dato es obligatorio.';
    if (control.hasError('maxlength')) return 'Es demasiado largo.';
    if (control.hasError('pattern')) return 'Escribe solo el número.';
    return null;
  }

  readonly $radiusError = computed(() => {
    this.$formError();
    const value = Number(this.form.controls.radiusMeters.value);
    const range = RADIUS[this.$scope()];
    return Number.isInteger(value) && value >= range.min && value <= range.max ? null : `Escribe un radio de ${range.min} a ${range.max} m.`;
  });

  save() {
    this.form.markAllAsTouched();
    const point = this.$point();
    this.$pointMissing.set(!point);
    const items = this.$items();
    const emptyItem = items.some((item) => !item.title.trim());
    if (this.form.invalid || !point || this.$radiusError() || emptyItem) {
      if (emptyItem) this.$formError.set('Cada dato necesita un título. Escríbelo o quita la fila.');
      return;
    }
    const value = this.form.getRawValue();
    const body = {
      name: value.name.trim() || null,
      address: value.address.trim(),
      location: { lat: point.lat, lng: point.lng },
      scope: value.scope,
      radiusMeters: Number(value.radiusMeters),
      use: value.use,
      floors: value.floors ? Number(value.floors) : null,
      basements: value.basements ? Number(value.basements) : null,
      construction: [...this.$construction()],
      companyId: value.companyId || null,
      items: items.map((item) => ({ ...(item.id ? { id: item.id } : {}), kind: item.kind, title: item.title.trim(), detail: item.detail.trim() || null, severity: item.severity })),
    };
    const selected = this.$selected();
    const creating = this.$mode() === 'new';
    const request = creating || !selected ? this.#api.create(body) : this.#api.update(selected.id, { ...body, version: selected.version });
    this.$saving.set(true);
    this.$formError.set(null);
    request.pipe(finalize(() => this.$saving.set(false))).subscribe({
      next: (premises) => {
        this.$selected.set(premises);
        this.$point.set(null);
        this.$mode.set('view');
        this.#load();
        this.#toast.show(creating ? 'Inmueble agregado.' : 'Ficha guardada.');
      },
      error: (error) => this.$formError.set(saveError(error)),
    });
  }

  async archive() {
    const premises = this.$selected();
    if (!premises) return;
    const accepted = await this.#confirm.ask({
      title: `Archivar ${premises.name ?? premises.address}`,
      message: 'Deja de aparecer en la tarjeta de ataque de las emergencias nuevas. Las que ya pasaron siguen mostrando lo que se vio.',
      confirmText: 'Archivar',
      destructive: true,
    });
    if (!accepted) return;
    this.#api.archive(premises.id).subscribe({
      next: () => {
        this.close();
        this.#load();
        this.#toast.show('Inmueble archivado.');
      },
      error: (error) => this.#toast.show(saveError(error), 'error'),
    });
  }

  restore() {
    const premises = this.$selected();
    if (!premises) return;
    this.#api.restore(premises.id).subscribe({
      next: (restored) => {
        this.$selected.set(restored);
        this.#load();
        this.#loadArchived();
        this.#toast.show('Inmueble restaurado.');
      },
      error: (error) => this.#toast.show(saveError(error), 'error'),
    });
  }

  // ---------- Planos y fotos ----------
  readonly $uploading = signal(false);

  async upload(input: HTMLInputElement) {
    const file = input.files?.[0];
    input.value = '';
    const premises = this.$selected();
    if (!file || !premises) return;
    if (!FILE_TYPES.includes(file.type)) return this.#toast.show('Sube un PDF o una imagen JPEG, PNG o WEBP.', 'warning');
    if (file.size > FILE_MAX_BYTES) return this.#toast.show('El archivo pesa más de 20 MB.', 'warning');
    this.$uploading.set(true);
    try {
      const upload = await firstValueFrom(this.#api.createFile(premises.id, { id: crypto.randomUUID(), name: file.name.slice(0, 150), contentType: file.type, sizeBytes: file.size }));
      // `uploadUrl: null`: ese archivo ya estaba subido y confirmado.
      if (upload.uploadUrl) await this.#files.put(upload.uploadUrl, upload.uploadHeaders as Record<string, string>, file);
      const saved = await firstValueFrom(this.#api.confirmFile(premises.id, upload.fileId));
      this.$selected.set(saved);
      this.#toast.show(`«${file.name}» agregado a la ficha.`);
    } catch (error) {
      this.#toast.show(saveError(error, 'No pudimos subir el archivo. Inténtalo de nuevo.'), 'error');
    } finally {
      this.$uploading.set(false);
    }
  }

  openFile(file: Premises['files'][number]) {
    const target = window.open('', '_blank');
    void this.#files.freshUrl(file.url, file.urlExpiresAt, file.fileId).then((url) => {
      if (url && target) target.location.href = url;
      else {
        target?.close();
        this.#toast.show('El archivo ya no está disponible.', 'warning');
      }
    });
  }

  /** Desde la vista previa de la tarjeta. */
  openFileById(fileId: string) {
    const file = this.$selected()?.files.find((item) => item.fileId === fileId);
    if (file) this.openFile(file);
  }

  async removeFile(file: Premises['files'][number]) {
    const premises = this.$selected();
    if (!premises) return;
    const accepted = await this.#confirm.ask({ title: `Quitar «${file.name}»`, message: 'Deja de verse en la ficha. Las emergencias pasadas todavía pueden abrirlo.', confirmText: 'Quitar', destructive: true });
    if (!accepted) return;
    this.#api.removeFile(premises.id, file.fileId).subscribe({
      next: () => this.open(premises),
      error: (error) => this.#toast.show(saveError(error), 'error'),
    });
  }

  // ---------- Notas por revisar ----------
  openNote(note: FieldNote) {
    this.$selected.set(null);
    this.$point.set(null);
    this.$selectedNote.set(note);
    this.$noteReason.set('');
    // Sugiere el inmueble más cercano a la nota, si está dentro de su radio.
    const near = this.$premises()
      .map((item) => ({ item, meters: distance(item.location, note.location) }))
      .filter(({ item, meters }) => meters <= item.radiusMeters)
      .sort((a, b) => a.meters - b.meters)[0];
    this.$notePremisesId.set(near?.item.id ?? '');
    this.$mode.set('note');
  }

  /** Los inmuebles a menos de 500 m de la nota, del más cercano al más lejano: dónde puede sumarse. */
  readonly $noteTargets = computed(() => {
    const note = this.$selectedNote();
    if (!note) return [];
    return this.$premises()
      .map((item) => ({ item, meters: Math.round(distance(item.location, note.location)) }))
      .filter(({ meters }) => meters <= 500)
      .sort((a, b) => a.meters - b.meters);
  });

  approveNote() {
    const note = this.$selectedNote();
    if (!note) return;
    const premisesId = this.$notePremisesId();
    this.$saving.set(true);
    this.#api
      .approveNote(note.id, premisesId ? { premisesId } : {})
      .pipe(finalize(() => this.$saving.set(false)))
      .subscribe({
        next: ({ premisesId: target }) => {
          this.$notes.update((notes) => notes.filter((item) => item.id !== note.id));
          this.#toast.show(premisesId ? 'Nota agregada a la ficha.' : 'Nota aprobada: se creó un inmueble nuevo en su punto.');
          this.#load();
          this.open({ id: target });
        },
        error: (error) => this.#toast.show(noteError(error), 'error'),
      });
  }

  dismissNote() {
    const note = this.$selectedNote();
    if (!note) return;
    this.$saving.set(true);
    this.#api
      .dismissNote(note.id, this.$noteReason().trim() || null)
      .pipe(finalize(() => this.$saving.set(false)))
      .subscribe({
        next: () => {
          this.$notes.update((notes) => notes.filter((item) => item.id !== note.id));
          this.close();
          this.#toast.show('Nota descartada.');
        },
        error: (error) => this.#toast.show(noteError(error), 'error'),
      });
  }

  // ---------- Textos ----------
  scopeLabel(scope: Scope): string {
    return scope === 'AREA' ? 'Calle o sector' : 'Inmueble';
  }

  summaryLine(item: PremisesSummary): string {
    const parts = [`${item.itemsCount} ${item.itemsCount === 1 ? 'dato' : 'datos'}`];
    if (item.filesCount) parts.push(`${item.filesCount} ${item.filesCount === 1 ? 'plano' : 'planos'}`);
    return parts.join(' · ');
  }

  construction(premises: Premises): string | null {
    return constructionLine(premises);
  }

  noteAuthor(note: FieldNote): string {
    const who = note.vehicleCode ?? note.authorName ?? (note.origin === 'DISPATCH_CENTER' ? 'Central' : 'Oficial');
    const at = new Date(note.occurredAt).toLocaleString('es-CL', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
    return `${who} · ${at}`;
  }

  updatedLine(premises: Premises): string {
    const at = new Date(premises.updatedAt).toLocaleDateString('es-CL', { day: '2-digit', month: '2-digit', year: 'numeric' });
    const who = premises.updatedBy?.name ?? premises.updatedBy?.code;
    return `Actualizada el ${at}${who ? ` por ${who}` : ''}`;
  }

  size(bytes: number): string {
    return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toLocaleString('es-CL', { maximumFractionDigits: 1 })} MB`;
  }
}

function sortByName(items: readonly PremisesSummary[]): PremisesSummary[] {
  return [...items].sort((a, b) => (a.name ?? a.address).localeCompare(b.name ?? b.address, 'es'));
}

function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();
}

/** Distancia en línea recta, en metros. */
function distance(a: MapPoint, b: MapPoint): number {
  const rad = Math.PI / 180;
  const h = Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lng - a.lng) * rad) / 2) ** 2;
  return 2 * 6_371_000 * Math.asin(Math.sqrt(h));
}

/** Un círculo de `meters` alrededor de un punto, para dibujar el radio en el mapa. */
function circle(center: MapPoint, meters: number, steps = 40): MapPoint[] {
  const dLat = meters / 111_320;
  const dLng = meters / (111_320 * Math.cos((center.lat * Math.PI) / 180));
  return Array.from({ length: steps }, (_, i) => {
    const angle = (i / steps) * 2 * Math.PI;
    return { lat: center.lat + dLat * Math.sin(angle), lng: center.lng + dLng * Math.cos(angle) };
  });
}

function saveError(error: unknown, fallback = 'No pudimos guardar la ficha. Inténtalo de nuevo.'): string {
  const { status, code, details } = readApiError(error);
  if (status === 0) return 'No hay conexión con el servidor. Revisa tu internet e inténtalo de nuevo.';
  switch (code) {
    case 'STALE_PREMISES':
      return 'Otra persona cambió esta ficha mientras la editabas. Ciérrala y vuelve a abrirla para ver lo último.';
    case 'PREMISES_RADIUS_OUT_OF_RANGE':
      return `El radio debe ser de ${details['min'] ?? ''} a ${details['max'] ?? ''} m.`;
    case 'PREMISES_TOO_MANY_ITEMS':
      return `Caben hasta ${details['max'] ?? MAX_ITEMS} datos por ficha.`;
    case 'PREMISES_TOO_MANY_FILES':
      return `Caben hasta ${details['max'] ?? 20} planos o fotos por ficha.`;
    case 'PREMISES_ARCHIVED':
      return 'Este inmueble está archivado. Restáuralo para editarlo.';
    case 'PREMISES_NOT_FOUND':
      return 'Este inmueble ya no existe. Recarga la página.';
    case 'FILE_TYPE_NOT_ALLOWED':
      return 'Sube un PDF o una imagen JPEG, PNG o WEBP.';
    case 'FILE_TOO_LARGE':
      return 'El archivo pesa más de 20 MB.';
    case 'FILE_NOT_UPLOADED':
      return 'El archivo no terminó de subir. Inténtalo de nuevo.';
    case 'VALIDATION_ERROR':
      return 'Revisa los datos: el punto debe estar en Chile y cada dato necesita un título.';
  }
  if (status === 403) return 'Tu cargo no puede editar los inmuebles.';
  return fallback;
}

function noteError(error: unknown): string {
  const { status, code } = readApiError(error);
  if (status === 0) return 'No hay conexión con el servidor. Revisa tu internet e inténtalo de nuevo.';
  if (code === 'FIELD_NOTE_ALREADY_REVIEWED') return 'Otra persona ya revisó esta nota.';
  if (code === 'FIELD_NOTE_NOT_FOUND') return 'Esta nota ya no existe.';
  return saveError(error, 'No pudimos revisar la nota. Inténtalo de nuevo.');
}
