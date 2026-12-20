import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { rxResource, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { catchError, debounceTime, distinctUntilChanged, forkJoin, map, of, startWith, switchMap } from 'rxjs';
import type { AddressCandidateResponseDto } from 'src/app/core/api/operations';
import { readApiError } from 'src/app/core/utils';
import {
  AutocompleteComponent,
  AutocompleteOption,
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
  SpecialtiesService,
  SpecialtySelection,
  StationDto,
  TenantStructureService,
} from '../../data-access';
import { SpecialtiesCatalogComponent, SpecialtyPickerComponent, specialtyNames, specialtySelection, StepHeaderComponent, TenantCrestComponent, StepAssigneeComponent } from '../../ui';

type AddressSearch = Readonly<{ results: AddressCandidateResponseDto[]; searching: boolean; message: string | null }>;
const NO_SEARCH: AddressSearch = { results: [], searching: false, message: null };

/** Paso 2 · Compañías y cuarteles (contrato 02, etapa A). Un cuartel puede alojar varias compañías (cuartel compartido). */
@Component({
  selector: 'app-companies-step',
  templateUrl: './companies-step.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    StepAssigneeComponent,
    TenantCrestComponent,
    ReactiveFormsModule,
    TplSetupWizardComponent,
    StepHeaderComponent,
    SpecialtiesCatalogComponent,
    SpecialtyPickerComponent,
    ButtonComponent,
    IconComponent,
    ChipComponent,
    CheckboxComponent,
    FieldComponent,
    InputComponent,
    AutocompleteComponent,
    NoticeComponent,
    SectionLabelComponent,
    SkeletonComponent,
    FormSheetComponent,
    ...DATA_TABLE,
  ],
})
export class CompaniesStepComponent {
  readonly #structure = inject(TenantStructureService);
  readonly #specialties = inject(SpecialtiesService);
  readonly #progress = inject(SetupProgressService);
  readonly #router = inject(Router);
  readonly #toast = inject(ToastService);
  readonly #confirm = inject(ConfirmService);
  readonly #fb = inject(FormBuilder).nonNullable;

  readonly companyLabel = companyLabel;
  readonly specialtyNames = specialtyNames;
  /** Cuarteles sin punto en el mapa: la central no calcula distancias desde ellos. */
  readonly $withoutLocation = computed(() => this.$stations().filter((s) => !s.location).length);
  readonly canManage = inject(SetupAccess).canManageSettings();
  readonly $steps = computed(() => this.#progress.steps('companies'));
  readonly $substeps = computed(() => this.#progress.substeps('companies'));
  readonly $subtitle = this.#progress.$subtitle;

  readonly data = rxResource({ stream: () => forkJoin({ companies: this.#structure.companies(), stations: this.#structure.stations() }) });
  /** Contrato 16 · las especialidades que se ofrecen al asignar (sin las archivadas). */
  readonly specialties = rxResource({ stream: () => this.#specialties.list() });
  readonly $catalog = computed(() => this.specialties.value() ?? []);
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
  });
  readonly $companySpecialties = signal<SpecialtySelection>(specialtySelection([]));

  /** El catálogo cambió (renombrar, archivar): se recargan las compañías para ver los nombres nuevos. */
  catalogChanged() {
    this.specialties.reload();
    this.data.reload();
  }

  openCompany(company: CompanyDto | null) {
    if (!this.canManage) return;
    const next = Math.max(0, ...this.$companies().map((c) => c.number)) + 1;
    this.companyForm.reset({ number: company?.number ?? next, name: company?.name ?? '' });
    this.$companySpecialties.set(specialtySelection(company?.specialties));
    this.$companyError.set(null);
    this.$companySheet.set({ company });
  }

  saveCompany() {
    if (this.companyForm.invalid) return this.companyForm.markAllAsTouched();
    const company = this.$companySheet()?.company;
    const { number, name } = this.companyForm.getRawValue();
    const input = { number: Number(number), name, ...this.$companySpecialties() };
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

  companyError(name: 'number' | 'name'): string | null {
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

  // Dirección del cuartel con su punto: la central mide distancias y ordena los carros desde aquí (contrato 06).
  readonly $stationLocation = signal<{ lat: number; lng: number } | null>(null);
  readonly $stationCommuneId = signal<number | null>(null);
  readonly $stationQuery = signal('');
  readonly $addressSearch = toSignal(
    toObservable(this.$stationQuery).pipe(
      debounceTime(300),
      map((query) => query.trim()),
      distinctUntilChanged(),
      switchMap((query) => {
        if (query.length < 3) return of(NO_SEARCH);
        return this.#structure.searchAddress(query).pipe(
          map(({ results, providerAvailable }): AddressSearch => ({
            results,
            searching: false,
            message: !providerAvailable
              ? 'El servicio de mapas no responde. Guarda la dirección escrita y vuelve después a marcar el punto.'
              : results.length
                ? null
                : 'No encontramos esa dirección. Revisa cómo está escrita.',
          })),
          catchError((error) =>
            of<AddressSearch>({
              results: [],
              searching: false,
              message:
                readApiError(error).status === 403
                  ? 'Tu cargo no puede buscar direcciones en el mapa. Se guarda la dirección escrita.'
                  : 'No pudimos buscar la dirección. Se guarda tal como está escrita.',
            }),
          ),
          startWith<AddressSearch>({ results: [], searching: true, message: null }),
        );
      }),
    ),
    { initialValue: NO_SEARCH },
  );
  readonly $addressOptions = computed<AutocompleteOption[]>(() => this.$addressSearch().results.map(({ id, label }) => ({ id, label })));

  /** Escribir encima de la dirección borra el punto: ya no corresponde a lo escrito. */
  typeStationAddress(text: string) {
    this.stationForm.controls.address.setValue(text);
    this.stationForm.controls.address.markAsTouched();
    this.$stationQuery.set(text);
    this.$stationLocation.set(null);
    this.$stationCommuneId.set(null);
  }

  pickStationAddress(option: AutocompleteOption) {
    const candidate = this.$addressSearch().results.find((r) => r.id === option.id);
    if (!candidate) return;
    this.stationForm.controls.address.setValue(candidate.label);
    this.$stationCommuneId.set(candidate.communeId);
    this.$stationLocation.set(candidate.location);
    if (!candidate.location) {
      this.#structure.addressPlace(candidate.id).subscribe({
        next: (place) => this.stationForm.controls.address.value === candidate.label && this.$stationLocation.set(place.location),
        error: () => undefined,
      });
    }
  }

  openStation(station: StationDto | null) {
    if (!this.canManage) return;
    this.stationForm.reset({ name: station?.name ?? '', address: station?.address ?? '' });
    this.$stationLocation.set(station?.location ?? null);
    this.$stationCommuneId.set(station?.communeId ?? null);
    this.$stationQuery.set('');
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
    const input = {
      ...this.stationForm.getRawValue(),
      companyIds: [...this.$stationCompanies()],
      location: this.$stationLocation(),
      communeId: this.$stationCommuneId(),
    };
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
