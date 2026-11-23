import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Geolocation } from '@capacitor/geolocation';
import { finalize } from 'rxjs';
import { AccessService, AEDS_MANAGE } from 'src/app/core/permissions';
import { NativeService } from 'src/app/core/services/native';
import { ThemeService } from 'src/app/core/services/theme.service';
import { WhoamiService } from 'src/app/core/services/whoami';
import { readApiError } from 'src/app/core/utils';
import { readSheet } from 'src/app/modules/tenant-setup/data-access/sheet-reader';
import { ImportTemplatesService } from 'src/app/modules/tenant-setup/data-access/import-templates.service';
import {
  Aed,
  AED_ACCESS_LABELS,
  AED_EXPIRING_DAYS,
  AED_LOCATION_LABELS,
  AED_STATUS_LABELS,
  AedAccess,
  aedExpiring,
  AedImportResult,
  AedImportRow,
  AedLocationSource,
  aedNextExpiry,
  aedOpenNow,
  AedsApi,
  AedStatus,
  AedStatusReport,
  AedStatusSheetComponent,
  AedStatusView,
  AedsStore,
  dateLabel,
  hoursText,
  needsAedLocation,
  parseHours,
  toMapAeds,
} from 'src/app/shared/aeds';
import { environment } from 'src/environments/environment';
import {
  AedMarkComponent,
  aedMarkState,
  aedOpenText,
  ButtonComponent,
  CheckboxComponent,
  ConfirmService,
  DATA_TABLE,
  EmptyStateComponent,
  FieldComponent,
  HeadingComponent,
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

type Filter = 'all' | 'out' | 'locate' | 'expiring';
type DetailMode = 'view' | 'edit' | 'new' | 'import';
type Point = MapPoint & { source: AedLocationSource; accuracy: number | null };

const GPS_MAX_METERS = 30;
const IMPORT_MAX_ROWS = 1000;
const IMPORT_MAX_ADDRESSES = 50;
const HOURS_HINT = 'Días y horas, separados por «/». Ejemplo: L-V 09:00-18:00 / S 10:00-14:00 (X es miércoles).';

/** Encabezados de la plantilla `AEDS` (sin tildes ni mayúsculas) → claves de la fila. */
const COLUMNS = {
  code: ['codigo'],
  name: ['nombre', 'lugar'],
  locationDetail: ['donde esta', 'detalle'],
  address: ['direccion'],
  lat: ['latitud', 'lat'],
  lng: ['longitud', 'lng', 'lon'],
  access: ['acceso'],
  alwaysOpen: ['a toda hora', '24 horas'],
  hours: ['horario'],
  contactPhone: ['telefono'],
  status: ['estado'],
  padsExpireOn: ['vencen parches', 'parches'],
  batteryExpiresOn: ['vence bateria', 'bateria'],
  lastInspectedOn: ['ultima revision', 'revision'],
  company: ['compania'],
};

const FIELD_LABELS: Record<string, string> = {
  code: 'Código',
  name: 'Nombre',
  locationDetail: 'Dónde está',
  address: 'Dirección',
  lat: 'Latitud',
  lng: 'Longitud',
  location: 'Ubicación',
  access: 'Acceso',
  alwaysOpen: 'A toda hora',
  hours: 'Horario',
  contactPhone: 'Teléfono',
  status: 'Estado',
  padsExpireOn: 'Vencen parches',
  batteryExpiresOn: 'Vence batería',
  lastInspectedOn: 'Última revisión',
  company: 'Compañía',
};

const WARNING_TEXT: Record<string, string> = {
  WILL_GEOCODE: 'Viene solo con la dirección: se ubica al importar y queda «Por ubicar» para confirmarlo en terreno.',
  ADDRESS_NOT_FOUND: 'No encontramos la dirección: el DEA quedó sin ubicación, en «Por ubicar».',
  LOCATION_KEPT: 'Viene solo con la dirección y el DEA ya tenía ubicación: se conservó.',
  MATCHED_BY_NAME: 'Sin código: actualiza el DEA del mismo nombre que está a menos de 20 m.',
};

/**
 * Catastro de desfibriladores del cuerpo (contrato 31, T-061): el mapa con todos los DEA, la lista con los filtros
 * «Fuera de servicio», «Por ubicar» y «Por vencer» (parches o batería en los próximos 60 días), y el detalle para
 * crear, ubicar, editar, cambiar el estado o archivar. Se ubica con «Estoy en el DEA» o tocando el mapa; la planilla
 * carga muchos de una vez. Lo edita quien tiene `aeds:manage` o la configuración del cuerpo.
 */
@Component({
  selector: 'app-aeds',
  templateUrl: './aeds.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [AedsStore],
  imports: [
    ReactiveFormsModule,
    TplAdminMasterDetailComponent,
    ...DATA_TABLE,
    AedMarkComponent,
    AedStatusSheetComponent,
    ButtonComponent,
    CheckboxComponent,
    EmptyStateComponent,
    FieldComponent,
    HeadingComponent,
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
export class AedsComponent {
  readonly #api = inject(AedsApi);
  readonly #store = inject(AedsStore);
  readonly #access = inject(AccessService);
  readonly #whoami = inject(WhoamiService);
  readonly #theme = inject(ThemeService);
  readonly #toast = inject(ToastService);
  readonly #confirm = inject(ConfirmService);
  readonly #templates = inject(ImportTemplatesService);
  readonly #native = inject(NativeService);
  readonly #fb = inject(FormBuilder);

  readonly tilesUrl = environment.mapTilesUrl;
  readonly statusLabels = AED_STATUS_LABELS;
  readonly statuses = Object.keys(AED_STATUS_LABELS) as AedStatus[];
  readonly accessLabels = AED_ACCESS_LABELS;
  readonly accesses = Object.keys(AED_ACCESS_LABELS) as AedAccess[];
  readonly locationLabels = AED_LOCATION_LABELS;
  readonly date = dateLabel;
  readonly hoursHint = HOURS_HINT;
  readonly expiringDays = AED_EXPIRING_DAYS;
  readonly $dark = computed(() => this.#theme.$resolvedMode() === 'dark');

  readonly $aeds = this.#store.$aeds;
  readonly $loaded = this.#store.$loaded;
  readonly $companies = signal<Company[]>([]);
  readonly $canManage = computed(() => {
    this.#whoami.$whoami();
    return this.#access.can(AEDS_MANAGE);
  });

  // ---------- Lista ----------
  readonly $filter = signal<Filter>('all');
  readonly $out = computed(() => this.$aeds().filter((aed) => aed.status === 'OUT_OF_SERVICE'));
  readonly $toLocate = computed(() => this.$aeds().filter(needsAedLocation));
  readonly $expiring = computed(() => this.$aeds().filter((aed) => aedExpiring(aed)));
  readonly $filterOptions = computed<SegmentedOption<Filter>[]>(() => [
    { value: 'all', label: `Todos · ${this.$aeds().length}` },
    { value: 'out', label: `Fuera de servicio · ${this.$out().length}` },
    { value: 'locate', label: `Por ubicar · ${this.$toLocate().length}` },
    { value: 'expiring', label: `Por vencer · ${this.$expiring().length}` },
  ]);
  readonly $list = computed(() => {
    switch (this.$filter()) {
      case 'out':
        return this.$out();
      case 'locate':
        return this.$toLocate();
      case 'expiring':
        return this.$expiring();
      default:
        return this.$aeds();
    }
  });
  readonly $emptyFilter = computed(() => {
    switch (this.$filter()) {
      case 'out':
        return 'Ningún DEA fuera de servicio.';
      case 'locate':
        return 'Todos los DEA están ubicados.';
      case 'expiring':
        return `Ningún DEA con parches o batería por vencer en ${AED_EXPIRING_DAYS} días.`;
      default:
        return 'Sin DEA.';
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
  readonly $alwaysOpen = signal(false);
  readonly $locationMissing = signal(false);

  readonly form = this.#fb.nonNullable.group({
    name: ['', [Validators.required, Validators.maxLength(120)]],
    code: ['', Validators.maxLength(30)],
    locationDetail: ['', Validators.maxLength(300)],
    address: ['', Validators.maxLength(300)],
    access: ['PUBLIC' as AedAccess],
    hours: [''],
    contactPhone: ['', Validators.maxLength(40)],
    companyId: [''],
    padsExpireOn: [''],
    batteryExpiresOn: [''],
    lastInspectedOn: [''],
    status: ['UNKNOWN' as AedStatus],
    statusNote: ['', Validators.maxLength(300)],
  });
  readonly $hoursText = signal('');
  readonly $hoursError = computed(() => (!this.$alwaysOpen() && parseHours(this.$hoursText()) === null ? 'No entendimos el horario. ' + HOURS_HINT : null));

  // ---------- Mapa ----------
  readonly $center = computed<MapPoint>(() => this.$aeds().find((aed) => aed.location)?.location ?? environment.mapDefaultCenter);
  readonly $mapAeds = computed(() => toMapAeds(this.$aeds(), null, new Set(this.$selectedId() ? [this.$selectedId()!] : [])));
  readonly $markers = computed<MapMarker[]>(() => {
    const point = this.$point();
    return this.$editing() && point ? [{ id: 'pin', kind: 'pin', point, label: '', title: 'Ubicación del DEA', tone: 'info' }] : [];
  });
  readonly $focus = computed(() => this.$point() ?? this.$selected()?.location ?? null);

  constructor() {
    inject(StationsService)
      .companies()
      .subscribe({ next: (companies) => this.$companies.set([...companies].sort((a, b) => a.number - b.number)), error: () => undefined });
    this.form.controls.hours.valueChanges.subscribe((value) => this.$hoursText.set(value));
  }

  companyOf(aed: Aed): string | null {
    const company = this.$companies().find((item) => item.id === aed.companyId);
    return company ? `${company.number}ª Compañía` : null;
  }

  open(aed: Aed) {
    this.$selectedId.set(aed.id);
    this.$mode.set('view');
    this.$point.set(null);
    this.$formError.set(null);
  }

  openFromMap(id: string) {
    const aed = this.#store.find(id);
    if (aed && !this.$editing()) this.open(aed);
  }

  close() {
    this.$mode.set(null);
    this.$selectedId.set(null);
    this.$point.set(null);
  }

  startNew() {
    this.$selectedId.set(null);
    this.form.reset({ name: '', code: '', locationDetail: '', address: '', access: 'PUBLIC', hours: '', contactPhone: '', companyId: '', padsExpireOn: '', batteryExpiresOn: '', lastInspectedOn: '', status: 'UNKNOWN', statusNote: '' });
    this.$alwaysOpen.set(false);
    this.$point.set(null);
    this.$gpsProblem.set(null);
    this.$formError.set(null);
    this.$locationMissing.set(false);
    this.$mode.set('new');
  }

  startEdit() {
    const aed = this.$selected();
    if (!aed) return;
    this.form.reset({
      name: aed.name,
      code: aed.code ?? '',
      locationDetail: aed.locationDetail ?? '',
      address: aed.address ?? '',
      access: aed.access,
      hours: hoursText(aed.hours),
      contactPhone: aed.contactPhone ?? '',
      companyId: aed.companyId ?? '',
      padsExpireOn: aed.padsExpireOn ?? '',
      batteryExpiresOn: aed.batteryExpiresOn ?? '',
      lastInspectedOn: aed.lastInspectedOn ?? '',
      status: aed.status,
      statusNote: aed.statusNote ?? '',
    });
    this.$alwaysOpen.set(aed.alwaysOpen);
    this.$point.set(null);
    this.$gpsProblem.set(null);
    this.$formError.set(null);
    this.$locationMissing.set(false);
    this.$mode.set('edit');
  }

  async locateMe() {
    this.$locating.set(true);
    this.$gpsProblem.set(null);
    try {
      const { coords } = await Geolocation.getCurrentPosition({ enableHighAccuracy: true, timeout: 15_000, maximumAge: 0 });
      const accuracy = Math.round(coords.accuracy);
      this.$point.set({ lat: Number(coords.latitude.toFixed(6)), lng: Number(coords.longitude.toFixed(6)), source: 'GPS', accuracy });
      if (accuracy > GPS_MAX_METERS) this.$gpsProblem.set(`El GPS tiene una precisión de ${accuracy} m. Si el punto no calza con el DEA, tócalo en el mapa para corregirlo.`);
    } catch {
      this.$gpsProblem.set('No pudimos leer el GPS. Revisa que la ubicación esté permitida, o toca el DEA en el mapa.');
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

  save() {
    this.form.markAllAsTouched();
    const creating = this.$mode() === 'new';
    const point = this.$point();
    this.$locationMissing.set(creating && !point);
    const hours = this.$alwaysOpen() ? [] : parseHours(this.form.controls.hours.value);
    if (this.form.invalid || (creating && !point) || hours === null) return;
    const value = this.form.getRawValue();
    const common = {
      name: value.name.trim(),
      code: value.code.trim().toUpperCase() || null,
      locationDetail: value.locationDetail.trim() || null,
      address: value.address.trim() || null,
      access: value.access,
      alwaysOpen: this.$alwaysOpen(),
      hours,
      contactPhone: value.contactPhone.trim() || null,
      companyId: value.companyId || null,
      padsExpireOn: value.padsExpireOn || null,
      batteryExpiresOn: value.batteryExpiresOn || null,
      lastInspectedOn: value.lastInspectedOn || null,
      statusNote: value.statusNote.trim() || null,
    };
    const location = point ? { location: { lat: point.lat, lng: point.lng }, locationSource: point.source, locationAccuracyMeters: point.accuracy } : {};
    const request = creating
      ? this.#api.create({ ...common, ...location, status: value.status } as Parameters<AedsApi['create']>[0])
      : this.#api.update(this.$selectedId()!, { ...common, ...location });
    this.$saving.set(true);
    this.$formError.set(null);
    request.pipe(finalize(() => this.$saving.set(false))).subscribe({
      next: (aed) => {
        this.#store.replace(aed);
        this.$selectedId.set(aed.id);
        this.$point.set(null);
        this.$mode.set('view');
        this.#toast.show(creating ? `DEA ${aed.name} agregado.` : `DEA ${aed.name} guardado.`);
      },
      error: (error) => this.$formError.set(saveError(error)),
    });
  }

  async archive() {
    const aed = this.$selected();
    if (!aed) return;
    const accepted = await this.#confirm.ask({
      title: `Archivar ${aed.name}`,
      message: 'Deja de verse en el mapa y en los cercanos. Su historial se conserva.',
      confirmText: 'Archivar',
      destructive: true,
    });
    if (!accepted) return;
    this.#api.archive(aed.id).subscribe({
      next: () => {
        this.#store.remove(aed.id);
        this.close();
        this.#toast.show(`DEA ${aed.name} archivado.`);
      },
      error: (error) => this.#toast.show(saveError(error), 'error'),
    });
  }

  // ---------- Estado ----------
  readonly $statusOpen = signal(false);
  readonly $statusSaving = signal(false);
  #statusChangeId: string | null = null;
  readonly $statusView = computed<AedStatusView | null>(() => {
    const aed = this.$selected();
    return this.$statusOpen() && aed ? { ...aed, openNow: aedOpenNow(aed, null), hoursText: this.hoursLine(aed) } : null;
  });

  closeStatus() {
    this.$statusOpen.set(false);
    this.#statusChangeId = null;
  }

  saveStatus(report: AedStatusReport) {
    this.$statusSaving.set(true);
    this.#api
      .changeStatus(report.aedId, { status: report.aedStatus, ...(report.note ? { note: report.note } : {}) }, (this.#statusChangeId ??= crypto.randomUUID()))
      .pipe(finalize(() => this.$statusSaving.set(false)))
      .subscribe({
        next: ({ aed, applied }) => {
          this.#store.replace(aed);
          this.closeStatus();
          this.#toast.show(applied ? `DEA ${aed.name}: ${AED_STATUS_LABELS[report.aedStatus].toLowerCase()}.` : `DEA ${aed.name}: ya había un cambio más nuevo.`, applied ? 'success' : 'warning');
        },
        error: (error) => this.#toast.show(saveError(error), 'error'),
      });
  }

  // ---------- Planilla ----------
  readonly $downloading = signal(false);
  readonly $import = signal<{ fileName: string; rows: AedImportRow[]; report: AedImportResult | null; problem: string | null } | null>(null);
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
    this.#templates.get('AEDS').subscribe({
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
    if (missing.includes('name')) return fail('Falta la columna «Nombre». La primera fila debe tener los nombres de las columnas, como en la plantilla.');
    if (missing.includes('address') && (missing.includes('lat') || missing.includes('lng'))) return fail('Faltan las columnas «Latitud» y «Longitud», o «Dirección».');
    if (!rows.length) return fail('La planilla no tiene filas.');
    if (rows.length > IMPORT_MAX_ROWS) return fail(`Caben hasta ${IMPORT_MAX_ROWS} DEA por planilla. Divídela en partes.`);
    const importRows: AedImportRow[] = rows.map(({ row, values }) => {
      const cells = Object.fromEntries(Object.entries(values).filter(([, value]) => value.trim() !== ''));
      return { row, ...cells } as AedImportRow;
    });
    const addressOnly = importRows.filter((row) => !(row as Record<string, unknown>)['lat'] || !(row as Record<string, unknown>)['lng']).length;
    if (addressOnly > IMPORT_MAX_ADDRESSES)
      return fail(`Hay ${addressOnly} DEA solo con dirección y caben hasta ${IMPORT_MAX_ADDRESSES} por planilla (ubicarlos toma tiempo). Divídela, o agrega la latitud y la longitud.`);
    this.$import.set({ fileName: file.name, rows: importRows, report: null, problem: null });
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
          if (code === 'IMPORT_HAS_ERRORS')
            this.$import.update((s) => s && { ...s, report: { dryRun: false, created: 0, updated: 0, errors: (details['errors'] as AedImportResult['errors']) ?? [], warnings: (details['warnings'] as AedImportResult['warnings']) ?? [] } });
          else this.$import.update((s) => s && { ...s, problem: saveError(error) });
        },
      });
  }

  // ---------- Textos ----------
  mark(aed: Aed) {
    return aedMarkState({ status: aed.status, openNow: aedOpenNow(aed, null) });
  }

  statusLine(aed: Aed): string {
    const parts = [AED_STATUS_LABELS[aed.status]];
    if (aed.status !== 'OUT_OF_SERVICE') parts.push(aedOpenText(aedOpenNow(aed, null)).toLowerCase());
    if (aed.statusNote) parts.push(aed.statusNote);
    return parts.join(' · ');
  }

  hoursLine(aed: Aed): string | null {
    if (aed.alwaysOpen) return 'A toda hora';
    return hoursText(aed.hours) || null;
  }

  expiryLine(aed: Aed): string | null {
    const next = aedNextExpiry(aed);
    if (!next) return null;
    const expired = next.on < new Date().toISOString().slice(0, 10);
    return `${expired ? 'Vencieron' : 'Vencen'} ${next.what === 'parches' ? 'los parches' : 'la batería'} el ${dateLabel(next.on)}`;
  }

  expiring(aed: Aed): boolean {
    return aedExpiring(aed);
  }

  whereLine(aed: Aed): string {
    if (!aed.location) return aed.address ? `${aed.address} · sin ubicar` : 'Sin ubicar';
    return [aed.address, aed.locationSource === 'GEOCODED' ? 'ubicado por la dirección, por confirmar' : null].filter(Boolean).join(' · ') || this.coords(aed.location);
  }

  coords(point: MapPoint): string {
    return `${point.lat.toFixed(5)}, ${point.lng.toFixed(5)}`;
  }

  changedLine(aed: Aed): string | null {
    if (!aed.statusChangedAt) return null;
    const at = new Date(aed.statusChangedAt).toLocaleString('es-CL', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
    return `Cambió el ${at}${aed.statusChangedBy ? ` · ${aed.statusChangedBy}` : ''}`;
  }
}

function saveError(error: unknown, fallback = 'No pudimos guardar el DEA. Inténtalo de nuevo.'): string {
  const { status, code, details } = readApiError(error);
  if (status === 0) return 'No hay conexión con el servidor. Revisa tu internet e inténtalo de nuevo.';
  if (code === 'DUPLICATE_VALUE') return 'Ya hay otro DEA con ese código.';
  if (code === 'AED_IMPORT_TOO_MANY_ADDRESSES') return `Caben hasta ${details['max'] ?? IMPORT_MAX_ADDRESSES} DEA solo con dirección por planilla. Divídela, o agrega la latitud y la longitud.`;
  if (code === 'VALIDATION_ERROR') return 'Revisa los datos: la ubicación debe estar en Chile y el horario, bien escrito.';
  if (code === 'AED_NOT_FOUND' || status === 404) return 'El DEA o la compañía ya no existen. Recarga la página.';
  if (status === 403) return 'Tu cargo no puede editar los desfibriladores.';
  return fallback;
}

function importError(code: string, field: string): string {
  switch (code) {
    case 'REQUIRED':
      return field === 'location' ? 'Faltan la latitud y la longitud, o la dirección.' : 'Falta este dato.';
    case 'INVALID_FORMAT':
      if (field === 'hours') return 'Horario no válido. Ejemplo: L-V 09:00-18:00 / S 10:00-14:00.';
      if (field === 'padsExpireOn' || field === 'batteryExpiresOn' || field === 'lastInspectedOn') return 'Fecha no válida. Usa DD-MM-AAAA.';
      return 'El número no es válido. Usa punto o coma para los decimales, por ejemplo -39,4523.';
    case 'INVALID_VALUE':
      if (field === 'status') return 'Estado desconocido. Usa Disponible, Fuera de servicio o Sin revisar.';
      if (field === 'access') return 'Acceso desconocido. Usa Público o Restringido.';
      if (field === 'alwaysOpen') return 'Usa Sí o No.';
      if (field === 'hours') return 'Horario no válido: «A toda hora» va sin horario.';
      return 'Las coordenadas quedan fuera de Chile. Revisa la latitud y la longitud.';
    case 'NOT_FOUND':
      return 'No existe una compañía con ese número.';
    case 'DUPLICATE_IN_FILE':
      return 'El DEA está repetido en la planilla.';
    case 'AMBIGUOUS_MATCH':
      return 'Hay más de un DEA con ese nombre a menos de 20 m. Dales un código para distinguirlos.';
    default:
      return 'Revisa esta fila.';
  }
}
