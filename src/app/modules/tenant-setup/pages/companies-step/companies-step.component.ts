import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { forkJoin } from 'rxjs';
import {
  ButtonComponent,
  CheckboxComponent,
  ChipComponent,
  ConfirmService,
  DATA_TABLE,
  FieldComponent,
  FormSheetComponent,
  IconComponent,
  InputComponent,
  NoticeComponent,
  SectionLabelComponent,
  SkeletonComponent,
  ToastService,
  TplSetupWizardComponent,
} from 'src/ui';
import {
  CompanyDto,
  companyLabel,
  nextSetupStep,
  SetupAccess,
  SetupProgressService,
  setupErrorMessage,
  setupStepLink,
  SETUP_STEPS,
  StationDto,
  TenantStructureService,
} from '../../data-access';
import { StepHeaderComponent } from '../../ui';

/** Paso 2 · Compañías y cuarteles (contrato 02, etapa A). Un cuartel puede alojar varias compañías (cuartel compartido). */
@Component({
  selector: 'app-companies-step',
  templateUrl: './companies-step.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TplSetupWizardComponent,
    StepHeaderComponent,
    ButtonComponent,
    IconComponent,
    ChipComponent,
    CheckboxComponent,
    FieldComponent,
    InputComponent,
    NoticeComponent,
    SectionLabelComponent,
    SkeletonComponent,
    FormSheetComponent,
    ...DATA_TABLE,
  ],
})
export class CompaniesStepComponent {
  readonly #structure = inject(TenantStructureService);
  readonly #progress = inject(SetupProgressService);
  readonly #router = inject(Router);
  readonly #toast = inject(ToastService);
  readonly #confirm = inject(ConfirmService);
  readonly #fb = inject(FormBuilder).nonNullable;

  readonly companyLabel = companyLabel;
  readonly preview = SETUP_STEPS.find((s) => s.slug === 'companies')!.preview;
  readonly canManage = inject(SetupAccess).canManageSettings();
  readonly $steps = computed(() => this.#progress.steps('companies'));
  readonly $title = computed(() => `Configura ${this.#progress.$tenantName() ?? 'tu cuerpo'}`);

  readonly data = rxResource({ stream: () => forkJoin({ companies: this.#structure.companies(), stations: this.#structure.stations() }) });
  readonly $companies = computed(() => this.data.value()?.companies ?? []);
  readonly $stations = computed(() => this.data.value()?.stations ?? []);
  readonly $summary = computed(() => {
    const c = this.$companies().length;
    const s = this.$stations().length;
    return `${c} ${c === 1 ? 'compañía' : 'compañías'} y ${s} ${s === 1 ? 'cuartel' : 'cuarteles'} · puedes volver a este paso cuando quieras`;
  });

  stationNames(company: CompanyDto): string {
    return this.$stations().filter((s) => company.stationIds.includes(s.id)).map((s) => s.name).join(', ') || 'Sin cuartel';
  }

  companyNumbers(station: StationDto): string[] {
    return this.$companies().filter((c) => station.companyIds.includes(c.id)).map((c) => companyLabel(c.number));
  }

  // ---------- Compañía ----------
  readonly $companySheet = signal<{ company: CompanyDto | null } | null>(null);
  readonly $companyError = signal<string | null>(null);
  readonly $saving = signal(false);
  readonly companyForm = this.#fb.group({
    number: [1, [Validators.required, Validators.min(1), Validators.max(99)]],
    name: ['', [Validators.required, Validators.maxLength(100)]],
    specialty: ['', Validators.maxLength(50)],
  });

  openCompany(company: CompanyDto | null) {
    if (!this.canManage) return;
    const next = Math.max(0, ...this.$companies().map((c) => c.number)) + 1;
    this.companyForm.reset({ number: company?.number ?? next, name: company?.name ?? '', specialty: company?.specialty ?? '' });
    this.$companyError.set(null);
    this.$companySheet.set({ company });
  }

  saveCompany() {
    if (this.companyForm.invalid) return this.companyForm.markAllAsTouched();
    const company = this.$companySheet()?.company;
    const { number, name, specialty } = this.companyForm.getRawValue();
    const input = { number: Number(number), name, specialty: specialty.trim() || null };
    this.$saving.set(true);
    (company ? this.#structure.updateCompany(company.id, input) : this.#structure.createCompany(input)).subscribe({
      next: (saved) => {
        this.$saving.set(false);
        this.$companySheet.set(null);
        this.#toast.show(company ? `${companyLabel(saved.number)} actualizada.` : `${companyLabel(saved.number)} agregada.`);
        this.data.reload();
      },
      error: (error) => {
        this.$saving.set(false);
        this.$companyError.set(setupErrorMessage(error));
      },
    });
  }

  async deleteCompany(company: CompanyDto) {
    const confirmed = await this.#confirm.ask({
      title: `Eliminar la ${companyLabel(company.number)}`,
      message: `Se elimina «${company.name}». Si ya se usó en emergencias, su historia queda.`,
      confirmText: 'Eliminar',
      destructive: true,
    });
    if (!confirmed) return;
    this.#structure.deleteCompany(company.id).subscribe({
      next: () => {
        this.$companySheet.set(null);
        this.#toast.show(`${companyLabel(company.number)} eliminada.`);
        this.data.reload();
      },
      error: (error) => this.$companyError.set(setupErrorMessage(error)),
    });
  }

  companyError(name: 'number' | 'name' | 'specialty'): string | null {
    const control = this.companyForm.controls[name];
    if (!control.touched) return null;
    if (control.hasError('required')) return 'Este dato es obligatorio.';
    if (control.hasError('min') || control.hasError('max')) return 'Usa un número entre 1 y 99.';
    if (control.hasError('maxlength')) return 'Es demasiado largo.';
    return null;
  }

  // ---------- Cuartel ----------
  readonly $stationSheet = signal<{ station: StationDto | null } | null>(null);
  readonly $stationError = signal<string | null>(null);
  readonly $stationCompanies = signal(new Set<string>());
  readonly stationForm = this.#fb.group({
    name: ['', [Validators.required, Validators.maxLength(100)]],
    address: ['', [Validators.required, Validators.maxLength(200)]],
  });

  openStation(station: StationDto | null) {
    if (!this.canManage) return;
    this.stationForm.reset({ name: station?.name ?? '', address: station?.address ?? '' });
    this.$stationCompanies.set(new Set(station?.companyIds ?? []));
    this.$stationError.set(null);
    this.$stationSheet.set({ station });
  }

  toggleStationCompany(companyId: string, checked: boolean) {
    this.$stationCompanies.update((set) => {
      const next = new Set(set);
      if (checked) next.add(companyId);
      else next.delete(companyId);
      return next;
    });
  }

  saveStation() {
    if (this.stationForm.invalid) return this.stationForm.markAllAsTouched();
    const station = this.$stationSheet()?.station;
    const input = { ...this.stationForm.getRawValue(), companyIds: [...this.$stationCompanies()] };
    this.$saving.set(true);
    (station ? this.#structure.updateStation(station.id, input) : this.#structure.createStation(input)).subscribe({
      next: (saved) => {
        this.$saving.set(false);
        this.$stationSheet.set(null);
        this.#toast.show(station ? `${saved.name} actualizado.` : `${saved.name} agregado.`);
        this.data.reload();
      },
      error: (error) => {
        this.$saving.set(false);
        this.$stationError.set(setupErrorMessage(error));
      },
    });
  }

  async deleteStation(station: StationDto) {
    const confirmed = await this.#confirm.ask({
      title: `Eliminar ${station.name}`,
      message: 'Las compañías que se guardan ahí quedan sin este cuartel.',
      confirmText: 'Eliminar',
      destructive: true,
    });
    if (!confirmed) return;
    this.#structure.deleteStation(station.id).subscribe({
      next: () => {
        this.$stationSheet.set(null);
        this.#toast.show(`${station.name} eliminado.`);
        this.data.reload();
      },
      error: (error) => this.$stationError.set(setupErrorMessage(error)),
    });
  }

  stationError(name: 'name' | 'address'): string | null {
    const control = this.stationForm.controls[name];
    if (!control.touched) return null;
    if (control.hasError('required')) return 'Este dato es obligatorio.';
    if (control.hasError('maxlength')) return 'Es demasiado largo.';
    return null;
  }

  continue() {
    this.#progress.markDone('companies');
    this.#router.navigateByUrl(setupStepLink(nextSetupStep('companies')!));
  }
}
