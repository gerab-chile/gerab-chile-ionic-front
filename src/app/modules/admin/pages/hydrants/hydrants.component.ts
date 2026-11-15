import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Geolocation } from '@capacitor/geolocation';
import { finalize } from 'rxjs';
import { AccessService, PERMISSIONS } from 'src/app/core/permissions';
import { NativeService } from 'src/app/core/services/native';
import { ThemeService } from 'src/app/core/services/theme.service';
import { WhoamiService } from 'src/app/core/services/whoami';
import { readApiError } from 'src/app/core/utils';
import { readSheet } from 'src/app/modules/tenant-setup/data-access/sheet-reader';
import { ImportTemplatesService } from 'src/app/modules/tenant-setup/data-access/import-templates.service';
import {
  Hydrant,
  HYDRANT_LOCATION_LABELS,
  HYDRANT_PROBLEMS,
  HYDRANT_STATUS_LABELS,
  HYDRANT_STATUSES,
  HYDRANT_TYPE_LABELS,
  HydrantImportResult,
  HydrantImportRow,
  HydrantLocationSource,
  HydrantsApi,
  HydrantStatus,
  HydrantStatusReport,
  HydrantStatusSheetComponent,
  HydrantsStore,
  HydrantType,
  inspectedLabel,
  needsLocation,
  toMapHydrants,
} from 'src/app/shared/hydrants';
import { environment } from 'src/environments/environment';
import {
  ButtonComponent,
  ConfirmService,
  DATA_TABLE,
  EmptyStateComponent,
  FieldComponent,
  HeadingComponent,
  HydrantMarkComponent,
  IconComponent,
  ImportReviewComponent,
  ImportReviewError,
  ImportReviewWarning,
  InputComponent,
  MapComponent,
  MapMarker,
  MapPoint,
  NoticeComponent,
  SectionLabelComponent,
  SegmentedComponent,
  SegmentedOption,
  SelectComponent,
  SkeletonComponent,
  ToastService,
  TplAdminMasterDetailComponent,
} from 'src/ui';
import { Company, StationsService } from '../../data-access';

type Filter = 'all' | 'problems' | 'locate';
type DetailMode = 'view' | 'edit' | 'new' | 'import';
type Point = MapPoint & { source: HydrantLocationSource; accuracy: number | null };

/** Peor que esto, «Estoy en el grifo» avisa y deja corregir en el mapa (contrato 20). */
const GPS_MAX_METERS = 30;
const IMPORT_MAX_ROWS = 1000;
const IMPORT_MAX_ADDRESSES = 50;

const COLUMNS = {
  code: ['codigo', 'grifo', 'numero'],
  lat: ['latitud', 'lat'],
  lng: ['longitud', 'lng', 'lon'],
  address: ['direccion'],
  status: ['estado'],
  type: ['tipo'],
  company: ['compania'],
  note: ['observacion', 'nota'],
  lastInspectedOn: ['ultima revision', 'revision'],
};

const FIELD_LABELS: Record<string, string> = {
  code: 'Código',
  lat: 'Latitud',
  lng: 'Longitud',
  location: 'Ubicación',
  address: 'Dirección',
  status: 'Estado',
  type: 'Tipo',
  company: 'Compañía',
  note: 'Observación',
  lastInspectedOn: 'Última revisión',
};

const WARNING_TEXT: Record<string, string> = {
  WILL_GEOCODE: 'Viene solo con la dirección: se ubica al importar y queda «Por ubicar» para confirmarlo en terreno.',
  ADDRESS_NOT_FOUND: 'No encontramos la dirección: el grifo quedó sin ubicación, en «Por ubicar».',
  LOCATION_KEPT: 'Viene solo con la dirección y el grifo ya tenía ubicación: se conservó.',
};

/**
 * Catastro de grifos del cuerpo (contrato 20, T-027): el mapa con todos los grifos y su estado, la lista con los filtros
 * «Con problemas» y «Por ubicar», y el detalle para crear, ubicar, editar, cambiar el estado o archivar. Un grifo se ubica
 * con «Estoy en el grifo» (el GPS del equipo, parado junto a él) o tocando el mapa; la planilla carga muchos de una vez
 * (con coordenadas o solo con la dirección). Lo edita quien tiene `hydrants:manage` o la configuración del cuerpo.
 */
@Component({
  selector: 'app-hydrants',
  templateUrl: './hydrants.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [HydrantsStore],
  imports: [
    ReactiveFormsModule,
    TplAdminMasterDetailComponent,
    ...DATA_TABLE,
    ButtonComponent,
    EmptyStateComponent,
    FieldComponent,
    HeadingComponent,
    HydrantMarkComponent,
    HydrantStatusSheetComponent,
    IconComponent,
    ImportReviewComponent,
    InputComponent,
    MapComponent,
    NoticeComponent,
    SectionLabelComponent,
    SegmentedComponent,
    SelectComponent,
    SkeletonComponent,
  ],
})
export class HydrantsComponent {
  readonly #api = inject(HydrantsApi);
  readonly #store = inject(HydrantsStore);
  readonly #access = inject(AccessService);
  readonly #whoami = inject(WhoamiService);
  readonly #theme = inject(ThemeService);
  readonly #toast = inject(ToastService);
  readonly #confirm = inject(ConfirmService);
  readonly #templates = inject(ImportTemplatesService);
  readonly #native = inject(NativeService);
  readonly #fb = inject(FormBuilder);

  readonly tilesUrl = environment.mapTilesUrl;
  readonly statusLabels = HYDRANT_STATUS_LABELS;
  readonly statuses = HYDRANT_STATUSES;
  readonly typeLabels = HYDRANT_TYPE_LABELS;
  readonly types = Object.keys(HYDRANT_TYPE_LABELS) as HydrantType[];
  readonly locationLabels = HYDRANT_LOCATION_LABELS;
  readonly inspected = inspectedLabel;
  readonly $dark = computed(() => this.#theme.$resolvedMode() === 'dark');

  readonly $hydrants = this.#store.$hydrants;
  readonly $loaded = this.#store.$loaded;
  readonly $companies = signal<Company[]>([]);
  readonly $canManage = computed(() => {
    this.#whoami.$whoami();
    return this.#access.can([PERMISSIONS.HYDRANTS.MANAGE, PERMISSIONS.TENANT_SETTINGS.MANAGE]);
  });

  // ---------- Lista ----------
  readonly $filter = signal<Filter>('all');
  readonly $problems = computed(() => this.$hydrants().filter((hydrant) => HYDRANT_PROBLEMS.includes(hydrant.status)));
  readonly $toLocate = computed(() => this.$hydrants().filter(needsLocation));
  readonly $filterOptions = computed<SegmentedOption<Filter>[]>(() => [
    { value: 'all', label: `Todos · ${this.$hydrants().length}` },
    { value: 'problems', label: `Con problemas · ${this.$problems().length}` },
    { value: 'locate', label: `Por ubicar · ${this.$toLocate().length}` },
  ]);
  readonly $list = computed(() => {
    switch (this.$filter()) {
      case 'problems':
        return this.$problems();
      case 'locate':
        return this.$toLocate();
      default:
        return this.$hydrants();
    }
  });

  // ---------- Detalle ----------
  readonly $selectedId = signal<string | null>(null);
  readonly $selected = computed(() => {
    const id = this.$selectedId();
    return id ? this.#store.find(id) : null;
  });
  readonly $mode = signal<DetailMode | null>(null);
  readonly $saving = signal(false);
  readonly $formError = signal<string | null>(null);
  readonly $point = signal<Point | null>(null);
  readonly $locating = signal(false);
  readonly $gpsProblem = signal<string | null>(null);
  readonly $editing = computed(() => this.$mode() === 'edit' || this.$mode() === 'new');

  readonly form = this.#fb.nonNullable.group({
    code: ['', [Validators.required, Validators.maxLength(30)]],
    address: ['', Validators.maxLength(300)],
    type: ['' as HydrantType | ''],
    companyId: [''],
    lastInspectedOn: [''],
    status: ['UNKNOWN' as HydrantStatus],
    statusNote: ['', Validators.maxLength(300)],
  });

  // ---------- Mapa ----------
  readonly $center = computed<MapPoint>(() => this.$hydrants().find((hydrant) => hydrant.location)?.location ?? environment.mapDefaultCenter);
  readonly $mapHydrants = computed(() => toMapHydrants(this.$hydrants(), new Set(this.$selectedId() ? [this.$selectedId()!] : [])));
  readonly $markers = computed<MapMarker[]>(() => {
    const point = this.$point();
    return this.$editing() && point ? [{ id: 'pin', kind: 'pin', point, label: '', title: 'Ubicación del grifo', tone: 'info' }] : [];
  });
  readonly $focus = computed(() => this.$point() ?? this.$selected()?.location ?? null);

  constructor() {
    inject(StationsService)
      .companies()
      .subscribe({ next: (companies) => this.$companies.set([...companies].sort((a, b) => a.number - b.number)), error: () => undefined });
  }

  companyOf(hydrant: Hydrant): string | null {
    const company = this.$companies().find((item) => item.id === hydrant.companyId);
    return company ? `${company.number}ª Compañía` : null;
  }

  open(hydrant: Hydrant) {
    this.$selectedId.set(hydrant.id);
    this.$mode.set('view');
    this.$point.set(null);
    this.$formError.set(null);
  }

  openFromMap(id: string) {
    const hydrant = this.#store.find(id);
    if (hydrant && !this.$editing()) this.open(hydrant);
  }

  close() {
    this.$mode.set(null);
    this.$selectedId.set(null);
    this.$point.set(null);
  }

  startNew() {
    this.$selectedId.set(null);
    this.form.reset({ code: '', address: '', type: '', companyId: '', lastInspectedOn: '', status: 'UNKNOWN', statusNote: '' });
    this.$point.set(null);
    this.$gpsProblem.set(null);
    this.$formError.set(null);
    this.$mode.set('new');
  }

  startEdit() {
    const hydrant = this.$selected();
    if (!hydrant) return;
    this.form.reset({
      code: hydrant.code,
      address: hydrant.address ?? '',
      type: hydrant.type ?? '',
      companyId: hydrant.companyId ?? '',
      lastInspectedOn: hydrant.lastInspectedOn ?? '',
      status: hydrant.status,
      statusNote: hydrant.statusNote ?? '',
    });
    this.$point.set(null);
    this.$gpsProblem.set(null);
    this.$formError.set(null);
    this.$mode.set('edit');
  }

  /** «Estoy en el grifo»: el GPS del equipo. Con mala precisión, avisa y deja corregir tocando el mapa. */
  async locateMe() {
    this.$locating.set(true);
    this.$gpsProblem.set(null);
    try {
      const { coords } = await Geolocation.getCurrentPosition({ enableHighAccuracy: true, timeout: 15_000, maximumAge: 0 });
      const accuracy = Math.round(coords.accuracy);
      this.$point.set({ lat: Number(coords.latitude.toFixed(6)), lng: Number(coords.longitude.toFixed(6)), source: 'GPS', accuracy });
      if (accuracy > GPS_MAX_METERS) this.$gpsProblem.set(`El GPS tiene una precisión de ${accuracy} m. Si el punto no calza con el grifo, tócalo en el mapa para corregirlo.`);
    } catch {
      this.$gpsProblem.set('No pudimos leer el GPS. Revisa que la ubicación esté permitida, o toca el grifo en el mapa.');
    } finally {
      this.$locating.set(false);
    }
  }

  pick(point: MapPoint) {
    if (!this.$editing()) return;
    this.$point.set({ ...point, source: 'MAP', accuracy: null });
    this.$gpsProblem.set(null);
  }

  error(name: keyof typeof this.form.controls): string | null {
    const control = this.form.controls[name];
    if (!control.touched || control.valid) return null;
    if (control.hasError('required')) return 'Este dato es obligatorio.';
    if (control.hasError('maxlength')) return 'Es demasiado largo.';
    return null;
  }

  readonly $locationMissing = signal(false);

  save() {
    this.form.markAllAsTouched();
    const creating = this.$mode() === 'new';
    const point = this.$point();
    this.$locationMissing.set(creating && !point);
    if (this.form.invalid || (creating && !point)) return;
    const value = this.form.getRawValue();
    const common = {
      code: value.code.trim().toUpperCase(),
      address: value.address.trim() || null,
      type: value.type || null,
      companyId: value.companyId || null,
      lastInspectedOn: value.lastInspectedOn || null,
      statusNote: value.statusNote.trim() || null,
    };
    const location = point ? { location: { lat: point.lat, lng: point.lng }, locationSource: point.source, locationAccuracyMeters: point.accuracy } : {};
    const request = creating
      ? this.#api.create({ ...common, ...location, status: value.status } as Parameters<HydrantsApi['create']>[0])
      : this.#api.update(this.$selectedId()!, { ...common, ...location });
    this.$saving.set(true);
    this.$formError.set(null);
    request.pipe(finalize(() => this.$saving.set(false))).subscribe({
      next: (hydrant) => {
        this.#store.replace(hydrant);
        this.$selectedId.set(hydrant.id);
        this.$point.set(null);
        this.$mode.set('view');
        this.#toast.show(creating ? `Grifo ${hydrant.code} agregado.` : `Grifo ${hydrant.code} guardado.`);
      },
      error: (error) => this.$formError.set(saveError(error)),
    });
  }

  async archive() {
    const hydrant = this.$selected();
    if (!hydrant) return;
    const accepted = await this.#confirm.ask({
      title: `Archivar ${hydrant.code}`,
      message: 'Deja de verse en el mapa y en los cercanos. Su historial se conserva y el código queda libre.',
      confirmText: 'Archivar',
      destructive: true,
    });
    if (!accepted) return;
    this.#api.archive(hydrant.id).subscribe({
      next: () => {
        this.#store.remove(hydrant.id);
        this.close();
        this.#toast.show(`Grifo ${hydrant.code} archivado.`);
      },
      error: (error) => this.#toast.show(saveError(error), 'error'),
    });
  }

  // ---------- Estado ----------
  readonly $statusOpen = signal(false);
  readonly $statusSaving = signal(false);
  #statusChangeId: string | null = null;

  closeStatus() {
    this.$statusOpen.set(false);
    this.#statusChangeId = null;
  }

  saveStatus(report: HydrantStatusReport) {
    this.$statusSaving.set(true);
    this.#api
      .changeStatus(report.hydrantId, { status: report.hydrantStatus, ...(report.note ? { note: report.note } : {}) }, (this.#statusChangeId ??= crypto.randomUUID()))
      .pipe(finalize(() => this.$statusSaving.set(false)))
      .subscribe({
        next: ({ hydrant, applied }) => {
          this.#store.replace(hydrant);
          this.closeStatus();
          this.#toast.show(applied ? `Grifo ${hydrant.code}: ${HYDRANT_STATUS_LABELS[report.hydrantStatus].toLowerCase()}.` : `Grifo ${hydrant.code}: ya había un cambio más nuevo.`, applied ? 'success' : 'warning');
        },
        error: (error) => this.#toast.show(saveError(error), 'error'),
      });
  }

  // ---------- Planilla ----------
  readonly $downloading = signal(false);
  readonly $import = signal<{ fileName: string; rows: HydrantImportRow[]; report: HydrantImportResult | null; problem: string | null } | null>(null);
  readonly $importErrors = computed<ImportReviewError[]>(() =>
    (this.$import()?.report?.errors ?? []).map((error) => ({ row: error.row, field: FIELD_LABELS[error.field] ?? error.field, message: importError(error.code, error.field) })),
  );
  readonly $importWarnings = computed<ImportReviewWarning[]>(() => (this.$import()?.report?.warnings ?? []).map((warning) => ({ row: warning.row, message: WARNING_TEXT[warning.code] ?? 'Revisa esta fila.' })));

  startImport() {
    this.$selectedId.set(null);
    this.$import.set(null);
    this.$mode.set('import');
  }

  downloadTemplate() {
    this.$downloading.set(true);
    // La URL firmada vence en 1 h: se pide justo antes de descargar.
    this.#templates.get('HYDRANTS').subscribe({
      next: ({ url }) => {
        this.$downloading.set(false);
        this.#native.download(url);
      },
      error: () => {
        this.$downloading.set(false);
        this.#toast.show('No pudimos descargar la plantilla. Arma la planilla con las columnas de abajo.', 'error');
      },
    });
  }

  async readFile(input: HTMLInputElement) {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    const fail = (problem: string) => this.$import.set({ fileName: file.name, rows: [], report: null, problem });
    if (!/\.csv$/i.test(file.name)) return fail('Por ahora se importa en CSV. En Excel: Archivo › Guardar como › CSV.');
    const { rows, missing } = readSheet(await file.text(), COLUMNS);
    if (missing.includes('code')) return fail('Falta la columna «Código». La primera fila debe tener los nombres de las columnas, como en la plantilla.');
    if (missing.includes('address') && (missing.includes('lat') || missing.includes('lng'))) return fail('Faltan las columnas «Latitud» y «Longitud», o «Dirección».');
    if (!rows.length) return fail('La planilla no tiene filas.');
    if (rows.length > IMPORT_MAX_ROWS) return fail(`Caben hasta ${IMPORT_MAX_ROWS} grifos por planilla. Divídela en partes.`);
    const importRows: HydrantImportRow[] = rows.map(({ row, values }) => {
      const cells = Object.fromEntries(Object.entries(values).filter(([, value]) => value.trim() !== ''));
      return { row, ...cells } as HydrantImportRow;
    });
    const addressOnly = importRows.filter((row) => !(row as Record<string, unknown>)['lat'] || !(row as Record<string, unknown>)['lng']).length;
    if (addressOnly > IMPORT_MAX_ADDRESSES)
      return fail(`Hay ${addressOnly} grifos solo con dirección y caben hasta ${IMPORT_MAX_ADDRESSES} por planilla (ubicarlos toma tiempo). Divídela, o agrega la latitud y la longitud.`);
    this.$import.set({ fileName: file.name, rows: importRows, report: null, problem: null });
    // Modo de revisión: valida sin guardar.
    this.#api.import(true, importRows).subscribe({
      next: (report) => this.$import.update((state) => state && { ...state, report }),
      error: (error) => this.$import.update((state) => state && { ...state, problem: saveError(error, 'No pudimos revisar la planilla.') }),
    });
  }

  confirmImport() {
    const state = this.$import();
    if (!state?.report || state.report.errors.length) return;
    this.$saving.set(true);
    this.#api
      .import(false, state.rows)
      .pipe(finalize(() => this.$saving.set(false)))
      .subscribe({
        next: (report) => {
          const notFound = report.warnings.filter((warning) => warning.code === 'ADDRESS_NOT_FOUND').length;
          this.$import.set(null);
          this.$mode.set(null);
          this.#store.refresh();
          if (notFound) this.$filter.set('locate');
          this.#toast.show(`Planilla cargada: ${report.created} nuevos y ${report.updated} actualizados${notFound ? `. ${notFound} quedaron por ubicar` : ''}.`);
        },
        error: (error) => {
          const { code, details } = readApiError(error);
          // Todo o nada: si algo cambió entre la revisión y la confirmación, se muestran los errores nuevos.
          if (code === 'IMPORT_HAS_ERRORS')
            this.$import.update((s) => s && { ...s, report: { dryRun: false, created: 0, updated: 0, errors: (details['errors'] as HydrantImportResult['errors']) ?? [], warnings: (details['warnings'] as HydrantImportResult['warnings']) ?? [] } });
          else this.$import.update((s) => s && { ...s, problem: saveError(error) });
        },
      });
  }

  // ---------- Textos ----------
  statusLine(hydrant: Hydrant): string {
    return [HYDRANT_STATUS_LABELS[hydrant.status], hydrant.statusNote].filter(Boolean).join(' · ');
  }

  whereLine(hydrant: Hydrant): string {
    if (!hydrant.location) return hydrant.address ? `${hydrant.address} · sin ubicar` : 'Sin ubicar';
    return [hydrant.address, hydrant.locationSource === 'GEOCODED' ? 'ubicado por la dirección, por confirmar' : null].filter(Boolean).join(' · ') || this.coords(hydrant.location);
  }

  coords(point: MapPoint): string {
    return `${point.lat.toFixed(5)}, ${point.lng.toFixed(5)}`;
  }

  changedLine(hydrant: Hydrant): string | null {
    if (!hydrant.statusChangedAt) return null;
    const at = new Date(hydrant.statusChangedAt).toLocaleString('es-CL', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
    return `Cambió el ${at}${hydrant.statusChangedBy ? ` · ${hydrant.statusChangedBy}` : ''}`;
  }
}

function saveError(error: unknown, fallback = 'No pudimos guardar el grifo. Inténtalo de nuevo.'): string {
  const { status, code, details } = readApiError(error);
  if (status === 0) return 'No hay conexión con el servidor. Revisa tu internet e inténtalo de nuevo.';
  if (code === 'DUPLICATE_VALUE') return 'Ya hay otro grifo con ese código.';
  if (code === 'HYDRANT_IMPORT_TOO_MANY_ADDRESSES') return `Caben hasta ${details['max'] ?? IMPORT_MAX_ADDRESSES} grifos solo con dirección por planilla. Divídela, o agrega la latitud y la longitud.`;
  if (code === 'VALIDATION_ERROR') return 'Revisa los datos: la ubicación debe estar en Chile.';
  if (status === 404) return 'El grifo o la compañía ya no existen. Recarga la página.';
  if (status === 403) return 'Tu cargo no puede editar los grifos.';
  return fallback;
}

function importError(code: string, field: string): string {
  switch (code) {
    case 'REQUIRED':
      return field === 'location' ? 'Faltan la latitud y la longitud, o la dirección.' : 'Falta este dato.';
    case 'INVALID_FORMAT':
      return field === 'lastInspectedOn' ? 'Fecha no válida. Usa DD-MM-AAAA.' : 'El número no es válido. Usa punto o coma para los decimales, por ejemplo -39,4523.';
    case 'INVALID_VALUE':
      if (field === 'status') return 'Estado desconocido. Usa Disponible, Presión baja, Sin presión, Fuera de servicio o Sin revisar.';
      if (field === 'type') return 'Tipo desconocido. Usa Columna, Subterráneo u Otro.';
      return 'Las coordenadas quedan fuera de Chile. Revisa la latitud y la longitud.';
    case 'NOT_FOUND':
      return 'No existe una compañía con ese número.';
    case 'DUPLICATE_IN_FILE':
      return 'El código está repetido en la planilla.';
    default:
      return 'Revisa esta fila.';
  }
}
