import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { catchError, forkJoin, map, of } from 'rxjs';
import { NativeService } from 'src/app/core/services/native';
import { readApiError } from 'src/app/core/utils';
import {
  ButtonComponent,
  ChipComponent,
  CodeComponent,
  ConfirmService,
  DATA_TABLE,
  FieldComponent,
  FormSheetComponent,
  IconComponent,
  ImportReviewComponent,
  ImportReviewError,
  ImportReviewFix,
  ImportReviewWarning,
  InputComponent,
  NoticeComponent,
  SectionLabelComponent,
  SelectComponent,
  SkeletonComponent,
  ToastService,
  TplSetupWizardComponent,
} from 'src/ui';
import {
  companyLabel,
  fieldLabel,
  IMPORT_MAX_ROWS,
  ImportTemplatesService,
  importErrorMessage,
  ImportReport,
  importWarningMessage,
  nextSetupStep,
  previousSetupStep,
  normalizeCompany,
  readSheetFile,
  SHEET_ACCEPT,
  SetupAccess,
  SetupProgressService,
  setupErrorMessage,
  setupStepLink,
  SpecialtiesService,
  SpecialtySelection,
  TenantStructureService,
  VEHICLE_TYPE_LABELS,
  VehicleDto,
  VehicleImportRow,
  VehiclesService,
  VehicleType,
} from '../../data-access';
import { SpecialtyPickerComponent, specialtyNames, specialtySelection, StepHeaderComponent, StepAssigneeComponent } from '../../ui';

const BODY = 'BODY'; // valor del select para «Cuerpo» (carro sin compañía)

/** Columnas aceptadas en la planilla (sin tildes ni mayúsculas). */
const VEHICLE_COLUMNS = {
  code: ['sigla', 'carro', 'codigo'],
  plate: ['patente', 'placa', 'ppu'],
  type: ['tipo'],
  company: ['compania', 'compañia'],
  station: ['cuartel'],
  capabilities: ['capacidades'],
  specialties: ['especialidades', 'especialidad'],
};

/** Paso 3 · Carros (docs/diseno/pantallas/ingreso/escritorio-03-configurar-el-cuerpo.jpg; contrato 02, etapa B). */
/** Qué escribir en cada campo con número. */
const PATTERN_ERRORS: Partial<Record<string, string>> = {
  minimumCrew: 'Escribe un número de 1 a 20, o déjalo vacío.',
  odometerKm: 'Escribe los km sin decimales, por ejemplo 48.212.',
  pumpHours: 'Escribe las horas con un decimal, por ejemplo 1.284,6.',
  waterTankLiters: 'Escribe los litros, por ejemplo 3.000 (hasta 50.000).',
  heightMeters: 'Escribe el alto en metros, de 1,5 a 5, por ejemplo 3,2.',
  grossWeightTons: 'Escribe el peso en toneladas, de 1 a 60, por ejemplo 16.',
};

/** «3,2» → 3.2; vacío → null. */
function decimal(text: string): number | null {
  return text.trim() ? Number(text.trim().replace(',', '.')) : null;
}

/** Número con coma decimal dentro de un rango (contrato 30: alto 1,5 a 5 m, peso 1 a 60 t). */
function rangeValidator(min: number, max: number) {
  return (control: { value: string }) => {
    const value = decimal(control.value ?? '');
    return value === null || (!Number.isNaN(value) && value >= min && value <= max) ? null : { pattern: true };
  };
}

@Component({
  selector: 'app-vehicles-step',
  templateUrl: './vehicles-step.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    StepAssigneeComponent,
    ReactiveFormsModule,
    RouterLink,
    TplSetupWizardComponent,
    StepHeaderComponent,
    SpecialtyPickerComponent,
    ButtonComponent,
    IconComponent,
    ChipComponent,
    CodeComponent,
    FieldComponent,
    InputComponent,
    SelectComponent,
    NoticeComponent,
    SectionLabelComponent,
    SkeletonComponent,
    FormSheetComponent,
    ImportReviewComponent,
    ...DATA_TABLE,
  ],
})
export class VehiclesStepComponent {
  readonly sheetAccept = SHEET_ACCEPT;
  readonly #vehicles = inject(VehiclesService);
  readonly #structure = inject(TenantStructureService);
  readonly #specialties = inject(SpecialtiesService);
  readonly #templates = inject(ImportTemplatesService);
  readonly #native = inject(NativeService);
  readonly #progress = inject(SetupProgressService);
  readonly #router = inject(Router);
  readonly #toast = inject(ToastService);
  readonly #confirm = inject(ConfirmService);

  readonly BODY = BODY;
  readonly typeLabels = VEHICLE_TYPE_LABELS;
  readonly types = Object.keys(VEHICLE_TYPE_LABELS) as VehicleType[];
  readonly companyLabel = companyLabel;
  readonly specialtyNames = specialtyNames;
  readonly canManage = inject(SetupAccess).canManageSettings();
  readonly backLink = setupStepLink(previousSetupStep('vehicles')!);
  readonly $steps = computed(() => this.#progress.steps('vehicles'));
  readonly $substeps = computed(() => this.#progress.substeps('vehicles'));
  readonly $subtitle = this.#progress.$subtitle;

  readonly data = rxResource({
    stream: () =>
      forkJoin({
        vehicles: this.#vehicles.list(),
        companies: this.#structure.companies(),
        stations: this.#structure.stations(),
        // Contrato 16: sin el catálogo, el carro se edita igual (sin elegir especialidad).
        specialties: this.#specialties.list().pipe(catchError(() => of([]))),
      }),
  });
  readonly $catalog = computed(() => this.data.value()?.specialties ?? []);
  // En el orden en que los entrega el backend (el del mockup: el cuerpo primero y luego como se cargaron).
  readonly $vehicles = computed(() => this.data.value()?.vehicles ?? []);
  readonly $companies = computed(() => this.data.value()?.companies ?? []);
  readonly $stations = computed(() => this.data.value()?.stations ?? []);
  readonly $summary = computed(() => {
    const n = this.$vehicles().length;
    return `${n} ${n === 1 ? 'carro' : 'carros'} · puedes volver a este paso cuando quieras`;
  });

  companyOf(vehicle: VehicleDto): string {
    if (!vehicle.companyId) return 'Cuerpo';
    const company = this.$companies().find((c) => c.id === vehicle.companyId);
    return company ? companyLabel(company.number) : '—';
  }

  stationOf(vehicle: VehicleDto): string {
    return this.$stations().find((s) => s.id === vehicle.stationId)?.name ?? '—';
  }

  // ---------- Agregar o editar ----------
  readonly $sheet = signal<{ vehicle: VehicleDto | null } | null>(null);
  readonly $error = signal<string | null>(null);
  readonly $saving = signal(false);
  readonly form = inject(FormBuilder).nonNullable.group({
    code: ['', [Validators.required, Validators.maxLength(20)]],
    plate: ['', Validators.maxLength(10)],
    type: ['PUMP' as VehicleType, Validators.required],
    company: ['', Validators.required],
    stationId: ['', Validators.required],
    capabilities: [''],
    /** Dotación mínima para salir (contrato 09): vacía = sin mínimo. Solo avisa en el marcador y en la central. */
    minimumCrew: ['', Validators.pattern(/^([1-9]|1\d|20)?$/)],
    /**
     * Lecturas iniciales del carro (contrato 10, punto 9): kilometraje y horómetro de la bomba los actualiza después cada
     * cierre de bitácora; el estanque sirve para el agua de la tablet. Vacíos: sin lectura (0) o sin estanque.
     */
    odometerKm: ['', Validators.pattern(/^(\d{1,3}(\.?\d{3}){0,2})?$/)],
    pumpHours: ['', Validators.pattern(/^(\d{1,3}(\.?\d{3})?(,\d)?)?$/)],
    waterTankLiters: ['', Validators.pattern(/^(\d{1,2}(\.?\d{3})?)?$/)],
    /** Para la ruta de camión de HERE (contrato 30). Vacíos: un camión genérico. */
    heightMeters: ['', [Validators.pattern(/^(\d(,\d{1,2})?)?$/), rangeValidator(1.5, 5)]],
    grossWeightTons: ['', [Validators.pattern(/^(\d{1,2}(,\d)?)?$/), rangeValidator(1, 60)]],
    outOfServiceReason: ['', Validators.maxLength(200)],
  });
  readonly $vehicleSpecialties = signal<SpecialtySelection>(specialtySelection([]));

  /**
   * Al agregar un carro, la sigla de la especialidad principal sugiere el código (BF → BF-3, el siguiente libre), salvo
   * que ya se haya escrito otro.
   */
  pickSpecialties(selection: SpecialtySelection) {
    const previous = this.$vehicleSpecialties();
    this.$vehicleSpecialties.set(selection);
    if (this.$sheet()?.vehicle || selection.primarySpecialtyId === previous.primarySpecialtyId) return;
    const prefixOf = (id: string | null) => this.$catalog().find((s) => s.id === id)?.prefix ?? null;
    const code = this.form.controls.code;
    const before = prefixOf(previous.primarySpecialtyId);
    if (code.value.trim() && !(before && code.value === this.#suggestedCode(before))) return;
    const prefix = prefixOf(selection.primarySpecialtyId);
    code.setValue(prefix ? this.#suggestedCode(prefix) : '');
  }

  #suggestedCode(prefix: string): string {
    const pattern = new RegExp(`^${prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}-(\\d+)$`, 'i');
    const used = this.$vehicles().map((v) => Number(pattern.exec(v.code)?.[1] ?? 0));
    return `${prefix}-${Math.max(0, ...used) + 1}`;
  }

  open(vehicle: VehicleDto | null) {
    if (!this.canManage || !this.data.hasValue()) return;
    this.form.reset({
      code: vehicle?.code ?? '',
      plate: vehicle?.plate ?? '',
      type: vehicle?.type ?? 'PUMP',
      company: vehicle ? (vehicle.companyId ?? BODY) : (this.$companies()[0]?.id ?? BODY),
      stationId: vehicle?.stationId ?? this.$stations()[0]?.id ?? '',
      capabilities: vehicle?.capabilities.join(', ') ?? '',
      minimumCrew: vehicle?.minimumCrew ? String(vehicle.minimumCrew) : '',
      odometerKm: vehicle?.odometerKm ? String(vehicle.odometerKm) : '',
      pumpHours: vehicle?.pumpHours ? String(vehicle.pumpHours).replace('.', ',') : '',
      waterTankLiters: vehicle?.waterTankLiters ? String(vehicle.waterTankLiters) : '',
      heightMeters: vehicle?.heightMeters ? String(vehicle.heightMeters).replace('.', ',') : '',
      grossWeightTons: vehicle?.grossWeightTons ? String(vehicle.grossWeightTons).replace('.', ',') : '',
      outOfServiceReason: vehicle?.outOfServiceReason ?? '',
    });
    this.$vehicleSpecialties.set(specialtySelection(vehicle?.specialties));
    this.$error.set(null);
    this.$sheet.set({ vehicle });
  }

  save() {
    if (this.form.invalid) return this.form.markAllAsTouched();
    const vehicle = this.$sheet()?.vehicle;
    const { code, plate, type, company, stationId, capabilities, minimumCrew: crewText, odometerKm: kmText, pumpHours: hoursText, waterTankLiters: tankText, heightMeters: heightText, grossWeightTons: weightText } = this.form.getRawValue();
    const size = { heightMeters: decimal(heightText), grossWeightTons: decimal(weightText) };
    const minimumCrew = crewText ? Number(crewText) : null;
    const odometerKm = kmText ? Number(kmText.replace(/\./g, '')) : 0;
    const pumpHours = hoursText ? Number(hoursText.replace(/\./g, '').replace(',', '.')) : 0;
    const waterTankLiters = tankText ? Number(tankText.replace(/\./g, '')) : null;
    // Al editar, las lecturas van solo si cambiaron: así no se pisa lo que actualizó un cierre de bitácora.
    const readings = {
      ...(!vehicle || odometerKm !== vehicle.odometerKm ? { odometerKm } : {}),
      ...(!vehicle || pumpHours !== vehicle.pumpHours ? { pumpHours } : {}),
      ...(!vehicle || waterTankLiters !== vehicle.waterTankLiters ? { waterTankLiters } : {}),
    };
    // El backend normaliza la patente (mayúsculas, sin separadores); vacía la quita.
    const input = { code, plate: plate.trim() || null, type, stationId, companyId: company === BODY ? null : company, capabilities: capabilities.split(',').map((c) => c.trim()).filter(Boolean), ...this.$vehicleSpecialties() };
    this.$saving.set(true);
    (vehicle ? this.#vehicles.update(vehicle.id, { ...input, minimumCrew, ...size, ...readings }) : this.#vehicles.create({ ...input, minimumCrew, ...size, ...readings })).subscribe({
      next: (saved) => {
        this.$saving.set(false);
        this.$sheet.set(null);
        const warning = saved.warnings.some((w) => w.code === 'STATION_WITHOUT_COMPANY') ? ' Ojo: su compañía no está en ese cuartel.' : '';
        this.#toast.show(`${saved.code} ${vehicle ? 'actualizado' : 'agregado'}.${warning}`, warning ? 'warning' : 'success');
        this.data.reload();
      },
      error: (error) => {
        this.$saving.set(false);
        this.$error.set(setupErrorMessage(error));
      },
    });
  }

  setOutOfService(vehicle: VehicleDto) {
    const reason = this.form.controls.outOfServiceReason.value.trim();
    if (!reason) return this.$error.set('Escribe el motivo para dejarlo fuera de servicio.');
    this.#vehicles.outOfService(vehicle.id, reason).subscribe({
      next: () => {
        this.$sheet.set(null);
        this.#toast.show(`${vehicle.code} quedó fuera de servicio.`, 'warning');
        this.data.reload();
      },
      error: (error) => this.$error.set(setupErrorMessage(error)),
    });
  }

  returnToService(vehicle: VehicleDto) {
    this.#vehicles.returnToService(vehicle.id).subscribe({
      next: () => {
        this.$sheet.set(null);
        this.#toast.show(`${vehicle.code} volvió al servicio.`);
        this.data.reload();
      },
      error: (error) => this.$error.set(setupErrorMessage(error)),
    });
  }

  async remove(vehicle: VehicleDto) {
    const confirmed = await this.#confirm.ask({
      title: `Dar de baja el ${vehicle.code}`,
      message: 'Deja de aparecer en la central y en los despachos. Su historia de emergencias y bitácoras queda.',
      confirmText: 'Dar de baja',
      destructive: true,
    });
    if (!confirmed) return;
    this.#vehicles.remove(vehicle.id).subscribe({
      next: () => {
        this.$sheet.set(null);
        this.#toast.show(`${vehicle.code} dado de baja.`);
        this.data.reload();
      },
      error: (error) => this.$error.set(setupErrorMessage(error)),
    });
  }

  fieldError(name: 'code' | 'plate' | 'company' | 'stationId' | 'minimumCrew' | 'odometerKm' | 'pumpHours' | 'waterTankLiters' | 'heightMeters' | 'grossWeightTons' | 'outOfServiceReason'): string | null {
    const control = this.form.controls[name];
    if (!control.touched) return null;
    if (control.hasError('required')) return 'Este dato es obligatorio.';
    if (control.hasError('pattern')) return PATTERN_ERRORS[name] ?? 'Revisa el formato.';
    if (control.hasError('maxlength')) return 'Es demasiado largo.';
    return null;
  }

  // ---------- Importar desde planilla ----------
  // Si la plantilla no está (o la ruta falla), la tarjeta deja solo las columnas como texto (contrato 04).
  readonly template = rxResource({
    stream: () =>
      this.#templates.list().pipe(
        map((list) => list.find((t) => t.resource === 'VEHICLES') ?? null),
        catchError(() => of(null)),
      ),
  });
  readonly $downloading = signal(false);

  downloadTemplate() {
    this.$downloading.set(true);
    // La URL firmada vence en 1 h: se pide justo antes de descargar.
    this.#templates.get('VEHICLES').subscribe({
      next: ({ url }) => {
        this.$downloading.set(false);
        this.#native.download(url);
      },
      error: () => {
        this.$downloading.set(false);
        this.#toast.show('No pudimos descargar la plantilla. Arma la planilla con las columnas que aparecen en «Importar una planilla».', 'error');
      },
    });
  }

  readonly $import = signal<{ fileName: string; rows: VehicleImportRow[]; report: ImportReport | null; problem: string | null } | null>(null);
  readonly $importErrors = computed<ImportReviewError[]>(() => {
    const state = this.$import();
    // El valor de la celda sale de la fila que se mandó, para decir cuál no sirve («Tipo desconocido: «Nave»»).
    const cell = (row: number, field: string) => {
      const sent = state?.rows.find((r) => r.row === row) as Record<string, unknown> | undefined;
      const value = sent?.[field];
      return Array.isArray(value) ? value.join(', ') : typeof value === 'string' ? value : undefined;
    };
    return (state?.report?.errors ?? []).map((e) => ({
      row: e.row,
      field: fieldLabel(e.field),
      message: importErrorMessage(e, cell(e.row, e.field)),
      name: state?.rows.find((r) => r.row === e.row)?.code || undefined,
      // Las listas (capacidades, especialidades) se corrigen en la planilla.
      fieldKey: ['code', 'plate', 'type', 'company', 'station'].includes(e.field) ? e.field : undefined,
      value: cell(e.row, e.field),
    }));
  });
  readonly $importWarnings = computed<ImportReviewWarning[]>(() => (this.$import()?.report?.warnings ?? []).map((w) => ({ row: w.row, message: importWarningMessage(w) })));

  /** «Corregir» en la revisión: cambia la celda y vuelve a revisar toda la planilla. */
  fixRow({ row, fieldKey, value }: ImportReviewFix) {
    const state = this.$import();
    if (!state) return;
    const clean = fieldKey === 'company' ? normalizeCompany(value) : value;
    const rows = state.rows.map((r) => (r.row === row ? ({ ...r, [fieldKey]: fieldKey === 'plate' ? clean || undefined : clean } as VehicleImportRow) : r));
    this.$import.set({ ...state, rows, report: null });
    this.#review(rows);
  }

  async readFile(input: HTMLInputElement) {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    const { rows, missing, problem } = await readSheetFile(file, VEHICLE_COLUMNS);
    if (problem) return this.$import.set({ fileName: file.name, rows: [], report: null, problem });
    const required = missing.filter((m) => m !== 'capabilities' && m !== 'plate' && m !== 'specialties');
    if (required.length) return this.$import.set({ fileName: file.name, rows: [], report: null, problem: `Faltan columnas: ${required.map(fieldLabel).join(', ')}. La primera fila debe tener: Sigla, Tipo, Compañía y Cuartel.` });
    if (!rows.length) return this.$import.set({ fileName: file.name, rows: [], report: null, problem: 'La planilla no tiene filas.' });
    if (rows.length > IMPORT_MAX_ROWS) return this.$import.set({ fileName: file.name, rows: [], report: null, problem: `Máximo ${IMPORT_MAX_ROWS} filas por importación.` });
    const importRows: VehicleImportRow[] = rows.map(({ row, values }) => ({
      row,
      code: values['code'] ?? '',
      plate: values['plate'] || undefined,
      type: values['type'] ?? '',
      company: normalizeCompany(values['company']),
      station: values['station'] ?? '',
      capabilities: values['capabilities'] ? values['capabilities'].split(/[,;]/).map((c) => c.trim()).filter(Boolean) : undefined,
      // La primera es la principal.
      specialties: values['specialties'] ? values['specialties'].split(/[,;]/).map((c) => c.trim()).filter(Boolean) : undefined,
    }));
    this.$import.set({ fileName: file.name, rows: importRows, report: null, problem: null });
    this.#review(importRows);
  }

  /** Modo de revisión: valida sin guardar. */
  #review(rows: VehicleImportRow[]) {
    this.#vehicles.import(true, rows).subscribe({
      next: (report) => this.$import.update((state) => state && { ...state, report }),
      error: (error) => this.$import.update((state) => state && { ...state, problem: setupErrorMessage(error, 'No pudimos revisar la planilla.') }),
    });
  }

  confirmImport() {
    const state = this.$import();
    if (!state?.report || state.report.errors.length) return;
    this.$saving.set(true);
    this.#vehicles.import(false, state.rows).subscribe({
      next: (report) => {
        this.$saving.set(false);
        this.$import.set(null);
        this.#toast.show(`Importación lista: ${report.created} nuevos y ${report.updated} actualizados.`);
        this.data.reload();
      },
      error: (error) => {
        this.$saving.set(false);
        const { code, details } = readApiError(error);
        // Todo o nada: si alguien cambió algo entre la revisión y la confirmación, se muestran los errores nuevos.
        if (code === 'IMPORT_HAS_ERRORS')
          this.$import.update(
            (s) => s && { ...s, report: { dryRun: false, created: 0, updated: 0, errors: (details['errors'] as ImportReport['errors']) ?? [], warnings: (details['warnings'] as ImportReport['warnings']) ?? [] } },
          );
        else this.$import.update((s) => s && { ...s, problem: setupErrorMessage(error) });
      },
    });
  }

  continue() {
    this.#progress.markDone('vehicles');
    this.#router.navigateByUrl(setupStepLink(nextSetupStep('vehicles')!));
  }
}
