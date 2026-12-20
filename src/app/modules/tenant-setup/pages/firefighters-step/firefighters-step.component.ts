import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { catchError, forkJoin, map, of } from 'rxjs';
import { LICENSE_CLASS } from 'src/app/core/api/operations/models/license-class-array';
import { NativeService } from 'src/app/core/services/native';
import { readApiError } from 'src/app/core/utils';
import { rutValidator } from 'src/app/shared/validators';
import {
  ButtonComponent,
  CheckboxComponent,
  ChipComponent,
  CodeComponent,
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
  PaginationTableComponent,
  RutFormatDirective,
  SectionLabelComponent,
  SelectComponent,
  SkeletonComponent,
  ToastService,
  TplSetupWizardComponent,
} from 'src/ui';
import {
  companyLabel,
  fieldLabel,
  FirefighterDto,
  FirefighterImportRow,
  FirefightersService,
  IMPORT_MAX_ROWS,
  importErrorMessage,
  ImportReport,
  ImportTemplatesService,
  importWarningMessage,
  LicenseClass,
  MEMBERSHIP_LABELS,
  MembershipType,
  nextSetupStep,
  previousSetupStep,
  normalizeCompany,
  normalizePhone,
  normalizeRut,
  readSheetFile,
  repeatedRows,
  SHEET_ACCEPT,
  SetupAccess,
  SetupProgressService,
  setupErrorMessage,
  setupStepLink,
  SpecialtiesService,
  TenantStructureService,
  VehiclesService,
} from '../../data-access';
import { StepHeaderComponent, StepAssigneeComponent } from '../../ui';

const PER_PAGE = 10;
const FIREFIGHTER_COLUMNS = {
  rut: ['rut'],
  name: ['nombre', 'nombres'],
  fatherLastName: ['apellido paterno', 'paterno'],
  motherLastName: ['apellido materno', 'materno'],
  phone: ['telefono', 'celular'],
  // Contrato 67: opcional, para mandar el enlace de acceso por correo.
  email: ['correo', 'email', 'correo electronico', 'e-mail'],
  company: ['compania', 'compañia'],
  membershipType: ['calidad'],
  licenseClass: ['clase de licencia', 'licencia'],
  licenseExpiresOn: ['vencimiento de licencia', 'vencimiento'],
  // Contrato 44.
  joinedOn: ['fecha de ingreso', 'ingreso'],
  registryNumber: ['n° de registro', 'nº de registro', 'numero de registro', 'registro'],
  specialties: ['especialidades', 'especialidad'],
};
/** Contrato 16 · una especialidad del voluntario mientras se edita (`validTo` vacío: sin vencimiento). */
type FirefighterSpecialtyDraft = Readonly<{ specialtyId: string; name: string; validTo: string; source?: 'MANUAL' | 'COURSE' }>;
const today = () => new Date().toISOString().slice(0, 10);

/** Paso 4 · Voluntarios y habilitaciones de maquinista por carro (contrato 02, etapa C). */
/** Columnas que se pueden corregir en la revisión, sin volver a subir la planilla. */
const FIXABLE_FIELDS: ReadonlySet<string> = new Set(['rut', 'name', 'fatherLastName', 'motherLastName', 'phone', 'email', 'company', 'membershipType', 'licenseClass', 'licenseExpiresOn', 'joinedOn', 'registryNumber']);

@Component({
  selector: 'app-firefighters-step',
  templateUrl: './firefighters-step.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    StepAssigneeComponent,
    ReactiveFormsModule,
    RouterLink,
    TplSetupWizardComponent,
    StepHeaderComponent,
    ButtonComponent,
    IconComponent,
    ChipComponent,
    CodeComponent,
    CheckboxComponent,
    FieldComponent,
    InputComponent,
    SelectComponent,
    NoticeComponent,
    SectionLabelComponent,
    SkeletonComponent,
    PaginationTableComponent,
    FormSheetComponent,
    ImportReviewComponent,
    RutFormatDirective,
    ...DATA_TABLE,
  ],
})
export class FirefightersStepComponent {
  readonly sheetAccept = SHEET_ACCEPT;
  readonly #firefighters = inject(FirefightersService);
  readonly #structure = inject(TenantStructureService);
  readonly #vehicles = inject(VehiclesService);
  readonly #specialties = inject(SpecialtiesService);
  readonly #templates = inject(ImportTemplatesService);
  readonly #native = inject(NativeService);
  readonly #progress = inject(SetupProgressService);
  readonly #router = inject(Router);
  readonly #toast = inject(ToastService);
  readonly access = inject(SetupAccess);

  readonly companyLabel = companyLabel;
  readonly membershipLabels = MEMBERSHIP_LABELS;
  /** Clases de licencia que acepta el backend. */
  readonly licenseClasses = LICENSE_CLASS;
  readonly todayIso = today();
  readonly canManageAny = this.access.canManageAnyFirefighter();
  readonly backLink = setupStepLink(previousSetupStep('firefighters')!);
  readonly $steps = computed(() => this.#progress.steps('firefighters'));
  readonly $substeps = computed(() => this.#progress.substeps('firefighters'));
  readonly $subtitle = this.#progress.$subtitle;

  // Filtros y página
  readonly $page = signal(1);
  readonly $search = signal('');
  readonly $companyFilter = signal('');
  readonly $driversOnly = signal(false);

  readonly catalog = rxResource({
    stream: () =>
      forkJoin({
        companies: this.#structure.companies(),
        stations: this.#structure.stations(),
        vehicles: this.#vehicles.list(),
        specialties: this.#specialties.list().pipe(catchError(() => of([]))),
      }),
  });
  readonly $specialtyCatalog = computed(() => this.catalog.value()?.specialties ?? []);
  readonly $companies = computed(() => this.catalog.value()?.companies ?? []);
  readonly $stations = computed(() => this.catalog.value()?.stations ?? []);
  readonly $vehicles = computed(() => [...(this.catalog.value()?.vehicles ?? [])].sort((a, b) => a.code.localeCompare(b.code, 'es', { numeric: true })));

  readonly list = rxResource({
    params: () => ({ page: this.$page(), perPage: PER_PAGE, search: this.$search() || undefined, companyId: this.$companyFilter() || undefined, driversOnly: this.$driversOnly() || undefined }),
    stream: ({ params }) => this.#firefighters.list(params),
  });
  readonly $summary = computed(() => {
    const total = this.list.value()?.pagination.totalItems ?? 0;
    return `${total} ${total === 1 ? 'voluntario' : 'voluntarios'} · puedes volver a este paso cuando quieras`;
  });

  companyOf(firefighter: FirefighterDto): string {
    const company = this.$companies().find((c) => c.id === firefighter.companyId);
    return company ? companyLabel(company.number) : '—';
  }

  fullName(f: Pick<FirefighterDto, 'name' | 'fatherLastName' | 'motherLastName'>): string {
    return [f.name, f.fatherLastName, f.motherLastName].filter(Boolean).join(' ');
  }

  setSearch(value: string) {
    this.$search.set(value.trim());
    this.$page.set(1);
  }

  setCompanyFilter(value: string) {
    this.$companyFilter.set(value);
    this.$page.set(1);
  }

  setDriversOnly(value: boolean) {
    this.$driversOnly.set(value);
    this.$page.set(1);
  }

  // ---------- Ficha ----------
  readonly $sheet = signal<{ firefighter: FirefighterDto | null } | null>(null);
  readonly $error = signal<string | null>(null);
  readonly $saving = signal(false);
  readonly form = inject(FormBuilder).nonNullable.group({
    name: ['', [Validators.required, Validators.maxLength(100)]],
    fatherLastName: ['', [Validators.required, Validators.maxLength(100)]],
    motherLastName: ['', Validators.maxLength(100)],
    rut: ['', [Validators.required, rutValidator]],
    phone: ['', Validators.maxLength(20)],
    companyId: ['', Validators.required],
    membershipType: ['ACTIVE' as MembershipType],
    licenseClass: ['' as LicenseClass | ''],
    licenseExpiresOn: [''],
    joinedOn: [''],
    registryNumber: ['', Validators.maxLength(20)],
  });
  readonly qualificationForm = inject(FormBuilder).nonNullable.group({ vehicleId: [''], validFrom: [today()] });

  // ---------- Especialidades (contrato 16): se guardan con el resto de la ficha ----------
  readonly $ffSpecialties = signal<FirefighterSpecialtyDraft[]>([]);
  readonly $specialtyToAdd = signal('');
  readonly $addableSpecialties = computed(() => this.$specialtyCatalog().filter((s) => !this.$ffSpecialties().some((d) => d.specialtyId === s.id)));
  #initialSpecialties = '';

  addSpecialty() {
    const specialty = this.$specialtyCatalog().find((s) => s.id === this.$specialtyToAdd());
    if (!specialty) return;
    this.$ffSpecialties.update((list) => [...list, { specialtyId: specialty.id, name: specialty.name, validTo: '' }]);
    this.$specialtyToAdd.set('');
  }

  setSpecialtyValidTo(specialtyId: string, validTo: string) {
    this.$ffSpecialties.update((list) => list.map((d) => (d.specialtyId === specialtyId ? { ...d, validTo } : d)));
  }

  removeSpecialty(specialtyId: string) {
    this.$ffSpecialties.update((list) => list.filter((d) => d.specialtyId !== specialtyId));
  }

  /** «HazMat · Rescate (vencida)». */
  specialtiesOf(firefighter: FirefighterDto): string {
    return firefighter.specialties.map((s) => `${s.name}${s.valid ? '' : ' (vencida)'}`).join(' · ');
  }

  specialtyExpired(validTo: string): boolean {
    return !!validTo && validTo < today();
  }

  canEdit(firefighter: FirefighterDto | null): boolean {
    return firefighter ? this.access.canManageFirefighter(firefighter.companyId, this.$stations()) : this.canManageAny;
  }

  open(firefighter: FirefighterDto | null) {
    if (!this.canEdit(firefighter)) return;
    this.form.reset({
      name: firefighter?.name ?? '',
      fatherLastName: firefighter?.fatherLastName ?? '',
      motherLastName: firefighter?.motherLastName ?? '',
      rut: firefighter?.rut ?? '',
      phone: firefighter?.phone ?? '',
      companyId: firefighter?.companyId ?? this.$companies()[0]?.id ?? '',
      membershipType: firefighter?.membershipType ?? 'ACTIVE',
      licenseClass: firefighter?.licenseClass ?? '',
      licenseExpiresOn: firefighter?.licenseExpiresOn ?? '',
      joinedOn: firefighter?.joinedOn ?? '',
      registryNumber: firefighter?.registryNumber ?? '',
    });
    // Sin permiso de datos sensibles, el RUT llega oculto: no se pide ni se envía al editar.
    if (firefighter?.sensitiveHidden) this.form.controls.rut.disable();
    else this.form.controls.rut.enable();
    this.qualificationForm.reset({ vehicleId: '', validFrom: today() });
    this.$ffSpecialties.set((firefighter?.specialties ?? []).map((s) => ({ specialtyId: s.id, name: s.name, validTo: s.validTo ?? '', source: s.source })));
    this.#initialSpecialties = JSON.stringify(this.$ffSpecialties());
    this.$specialtyToAdd.set('');
    this.$error.set(null);
    this.$sheet.set({ firefighter });
  }

  save() {
    if (this.form.invalid) return this.form.markAllAsTouched();
    const firefighter = this.$sheet()?.firefighter;
    const raw = this.form.getRawValue();
    const input = {
      name: raw.name,
      fatherLastName: raw.fatherLastName,
      motherLastName: raw.motherLastName || null,
      companyId: raw.companyId,
      membershipType: raw.membershipType,
      joinedOn: raw.joinedOn || null,
      registryNumber: raw.registryNumber.trim() || null,
      ...(firefighter?.sensitiveHidden ? {} : { rut: raw.rut, phone: raw.phone || null, licenseClass: raw.licenseClass || null, licenseExpiresOn: raw.licenseExpiresOn || null }),
      // En el PATCH reemplaza la lista: va solo si cambió.
      ...(!firefighter || JSON.stringify(this.$ffSpecialties()) !== this.#initialSpecialties
        ? { specialties: this.$ffSpecialties().map((d) => ({ specialtyId: d.specialtyId, validTo: d.validTo || null })) }
        : {}),
    };
    this.$saving.set(true);
    (firefighter ? this.#firefighters.update(firefighter.id, input) : this.#firefighters.create({ ...input, rut: raw.rut })).subscribe({
      next: (saved) => {
        this.$saving.set(false);
        this.$sheet.set(null);
        this.#toast.show(`${this.fullName(saved)} ${firefighter ? 'actualizado' : 'agregado'}.`);
        this.list.reload();
      },
      error: (error) => {
        this.$saving.set(false);
        this.$error.set(setupErrorMessage(error));
      },
    });
  }

  setActive(firefighter: FirefighterDto, active: boolean) {
    this.#firefighters.setActive(firefighter.id, active).subscribe({
      next: (saved) => {
        this.$sheet.set(null);
        const pieces = saved.equipmentAssigned ?? 0;
        const owed = saved.duesOwed?.months ? saved.duesOwed : null;
        const pending = [
          pieces ? `tiene ${pieces} ${pieces === 1 ? 'pieza' : 'piezas'} de equipo asignadas: pídele la devolución` : null,
          owed ? `debe ${owed.months} ${owed.months === 1 ? 'mes' : 'meses'} de cuota ($${owed.amount.toLocaleString('es-CL')})` : null,
        ].filter(Boolean);
        if (!active && pending.length) this.#toast.show(`${this.fullName(firefighter)} desactivado. Ojo: ${pending.join('; ')}.`, 'warning');
        else this.#toast.show(active ? `${this.fullName(firefighter)} reactivado.` : `${this.fullName(firefighter)} desactivado. Su historia queda.`);
        this.list.reload();
        this.catalog.reload();
      },
      error: (error) => this.$error.set(setupErrorMessage(error)),
    });
  }

  addQualification(firefighter: FirefighterDto) {
    const { vehicleId, validFrom } = this.qualificationForm.getRawValue();
    if (!vehicleId) return this.$error.set('Elige el carro para habilitarlo como maquinista.');
    this.#firefighters.addQualification(firefighter.id, vehicleId, validFrom || today(), null).subscribe({
      next: (qualification) => {
        const warning = qualification.warnings[0]?.code;
        const message =
          warning === 'LICENSE_EXPIRED'
            ? `Habilitado en el ${qualification.vehicleCode}. Ojo: su licencia está vencida.`
            : warning === 'LICENSE_MISSING'
              ? `Habilitado en el ${qualification.vehicleCode}. Ojo: no tiene licencia registrada.`
              : `Habilitado como maquinista del ${qualification.vehicleCode}.`;
        this.#toast.show(message, warning ? 'warning' : 'success');
        this.#refreshSheet(firefighter.id);
      },
      error: (error) => this.$error.set(setupErrorMessage(error)),
    });
  }

  endQualification(firefighter: FirefighterDto, qualificationId: string, vehicleCode: string) {
    this.#firefighters.endQualification(qualificationId).subscribe({
      next: () => {
        this.#toast.show(`Ya no es maquinista del ${vehicleCode}.`);
        this.#refreshSheet(firefighter.id);
      },
      error: (error) => this.$error.set(setupErrorMessage(error)),
    });
  }

  /** Recarga la ficha abierta (habilitaciones) y la lista. */
  #refreshSheet(firefighterId: string) {
    this.qualificationForm.reset({ vehicleId: '', validFrom: today() });
    this.list.reload();
    this.catalog.reload();
    this.#firefighters.get(firefighterId).subscribe((updated) => this.$sheet.set({ firefighter: updated }));
  }

  availableVehicles(firefighter: FirefighterDto) {
    const qualified = new Set(firefighter.qualifications.map((q) => q.vehicleId));
    return this.$vehicles().filter((v) => !qualified.has(v.id));
  }

  fieldError(name: keyof typeof this.form.controls): string | null {
    const control = this.form.controls[name];
    if (!control.touched) return null;
    if (control.hasError('required')) return 'Este dato es obligatorio.';
    if (control.hasError('rut')) return 'Revisa el RUT: el dígito verificador no coincide.';
    if (control.hasError('maxlength')) return 'Es demasiado largo.';
    return null;
  }

  // ---------- Importar ----------
  readonly $import = signal<{ fileName: string; rows: FirefighterImportRow[]; report: ImportReport | null; problem: string | null } | null>(null);
  readonly $importErrors = computed<ImportReviewError[]>(() => {
    const state = this.$import();
    const cell = (row: number, field: string) => {
      const value = (state?.rows.find((r) => r.row === row) as Record<string, unknown> | undefined)?.[field];
      return typeof value === 'string' ? value : undefined;
    };
    const name = (row: number) => {
      const r = state?.rows.find((item) => item.row === row);
      return r ? [r.name, r.fatherLastName].filter(Boolean).join(' ') : undefined;
    };
    return (state?.report?.errors ?? []).map((e) => ({
      row: e.row,
      field: fieldLabel(e.field),
      message: importErrorMessage(e, cell(e.row, e.field)),
      name: name(e.row),
      fieldKey: FIXABLE_FIELDS.has(e.field) ? e.field : undefined,
      value: cell(e.row, e.field),
    }));
  });
  readonly $importWarnings = computed<ImportReviewWarning[]>(() => {
    const state = this.$import();
    // El mismo celular en dos filas: suele ser un error de copia (la alarma llega a un solo teléfono).
    const phones = [...repeatedRows(state?.rows ?? [], (r) => r.phone)].map(([row, first]) => ({ row, message: `Celular repetido con la fila ${first}.` }));
    return [...(state?.report?.warnings ?? []).map((w) => ({ row: w.row, message: importWarningMessage(w) })), ...phones].sort((a, b) => a.row - b.row);
  });

  // Plantilla (contrato 04): sin plantilla o si la ruta falla, la tarjeta deja solo las columnas como texto.
  readonly template = rxResource({
    stream: () =>
      this.#templates.list().pipe(
        map((list) => list.find((t) => t.resource === 'FIREFIGHTERS') ?? null),
        catchError(() => of(null)),
      ),
  });
  readonly $downloading = signal(false);

  downloadTemplate() {
    this.$downloading.set(true);
    this.#templates.get('FIREFIGHTERS').subscribe({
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

  async readFile(input: HTMLInputElement) {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    const { rows, missing, problem } = await readSheetFile(file, FIREFIGHTER_COLUMNS);
    if (problem) return this.$import.set({ fileName: file.name, rows: [], report: null, problem });
    const required = missing.filter((m) => ['rut', 'name', 'fatherLastName', 'company'].includes(m));
    if (required.length) return this.$import.set({ fileName: file.name, rows: [], report: null, problem: `Faltan columnas: ${required.map(fieldLabel).join(', ')}. Mínimo: RUT, Nombre, Apellido paterno y Compañía.` });
    if (!rows.length) return this.$import.set({ fileName: file.name, rows: [], report: null, problem: 'La planilla no tiene filas.' });
    if (rows.length > IMPORT_MAX_ROWS) return this.$import.set({ fileName: file.name, rows: [], report: null, problem: `Máximo ${IMPORT_MAX_ROWS} filas por importación.` });
    const importRows: FirefighterImportRow[] = rows.map(({ row, values }) => ({
      row,
      rut: normalizeRut(values['rut']),
      name: values['name'] ?? '',
      fatherLastName: values['fatherLastName'] ?? '',
      motherLastName: values['motherLastName'] || undefined,
      phone: normalizePhone(values['phone']),
      email: values['email']?.toLowerCase() || undefined,
      company: normalizeCompany(values['company']),
      // Tal como viene: la calidad es obligatoria y el backend acepta Activo, Honorario o el código.
      membershipType: values['membershipType'] ?? '',
      licenseClass: values['licenseClass'] || undefined,
      licenseExpiresOn: values['licenseExpiresOn'] || undefined,
      joinedOn: values['joinedOn'] || undefined,
      registryNumber: values['registryNumber'] || undefined,
      // Se suman a las que ya tiene (nunca se quitan).
      specialties: values['specialties'] ? values['specialties'].split(/[,;]/).map((c) => c.trim()).filter(Boolean) : undefined,
    }));
    this.$import.set({ fileName: file.name, rows: importRows, report: null, problem: null });
    this.#review(importRows);
  }

  /** Revisa en el backend sin guardar (`dryRun`). */
  #review(rows: FirefighterImportRow[]) {
    this.#firefighters.import(true, rows).subscribe({
      next: (report) => this.$import.update((state) => state && { ...state, report }),
      error: (error) => this.$import.update((state) => state && { ...state, problem: setupErrorMessage(error, 'No pudimos revisar la planilla.') }),
    });
  }

  /** «Corregir» en la revisión: cambia la celda y vuelve a revisar toda la planilla. */
  fixRow({ row, fieldKey, value }: ImportReviewFix) {
    const state = this.$import();
    if (!state) return;
    const clean = fieldKey === 'rut' ? normalizeRut(value) : fieldKey === 'phone' ? normalizePhone(value) : fieldKey === 'company' ? normalizeCompany(value) : value;
    const rows = state.rows.map((r) => (r.row === row ? ({ ...r, [fieldKey]: clean || undefined } as FirefighterImportRow) : r));
    this.$import.set({ ...state, rows, report: null });
    this.#review(rows);
  }

  confirmImport() {
    const state = this.$import();
    if (!state?.report || state.report.errors.length) return;
    this.$saving.set(true);
    this.#firefighters.import(false, state.rows).subscribe({
      next: (report) => {
        this.$saving.set(false);
        this.$import.set(null);
        this.#toast.show(`Importación lista: ${report.created} nuevos y ${report.updated} actualizados.`);
        this.list.reload();
      },
      error: (error) => {
        this.$saving.set(false);
        const { code, details } = readApiError(error);
        if (code === 'IMPORT_HAS_ERRORS') this.$import.update((s) => s && { ...s, report: { dryRun: false, created: 0, updated: 0, errors: (details['errors'] as ImportReport['errors']) ?? [], warnings: (details['warnings'] as ImportReport['warnings']) ?? [] } });
        else this.$import.update((s) => s && { ...s, problem: setupErrorMessage(error) });
      },
    });
  }

  continue() {
    this.#progress.markDone('firefighters');
    this.#router.navigateByUrl(setupStepLink(nextSetupStep('firefighters')!));
  }
}
