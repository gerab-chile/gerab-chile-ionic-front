import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { finalize } from 'rxjs';
import { AuthService } from 'src/app/modules/auth/pages/data-access';
import {
  ButtonComponent,
  FieldComponent,
  HeadingComponent,
  InputComponent,
  NoticeComponent,
  OptionCardComponent,
  RadioComponent,
  SectionLabelComponent,
  SelectComponent,
  ToastService,
  TplSetupWizardComponent,
} from 'src/ui';
import { DispatchMode, nextSetupStep, SetupProgressService, setupStepLink, TenantService, tenantErrorKind, tenantErrorMessage } from '../../data-access';

const NAME_MAX = 150;

/** Zonas horarias de Chile (IANA). */
const TIME_ZONES = [
  { value: 'America/Santiago', label: 'Chile continental (Santiago)' },
  { value: 'America/Punta_Arenas', label: 'Magallanes (Punta Arenas)' },
  { value: 'Pacific/Easter', label: 'Isla de Pascua' },
];

/**
 * «Configura tu cuerpo», paso 1 (POST /tenants): la cuenta recién creada da de alta su cuerpo y queda como
 * administradora. Después sigue con los demás pasos (ver setup-steps.ts).
 */
@Component({
  selector: 'app-create-tenant',
  templateUrl: './create-tenant.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TplSetupWizardComponent,
    HeadingComponent,
    FieldComponent,
    InputComponent,
    SelectComponent,
    OptionCardComponent,
    RadioComponent,
    SectionLabelComponent,
    NoticeComponent,
    ButtonComponent,
  ],
})
export class CreateTenantComponent {
  readonly #tenants = inject(TenantService);
  readonly #auth = inject(AuthService);
  readonly #router = inject(Router);
  readonly #toast = inject(ToastService);
  readonly #progress = inject(SetupProgressService);

  readonly timeZones = TIME_ZONES;
  readonly nameMax = NAME_MAX;
  readonly $isLoading = this.#tenants.$isLoading;
  readonly $error = signal<string | null>(null);
  /** El backend dice que la cuenta ya tiene cuerpo: hay que volver a ingresar para traer la sesión con él. */
  readonly $needsSignIn = signal(false);

  readonly form = inject(FormBuilder).nonNullable.group({
    name: ['', [Validators.required, Validators.maxLength(NAME_MAX)]],
    timeZone: ['America/Santiago'],
    dispatchMode: ['CENTRAL_DISPATCH' as DispatchMode],
  });

  readonly #name = toSignal(this.form.controls.name.valueChanges, { initialValue: '' });

  readonly $steps = computed(() => this.#progress.steps('details'));
  readonly $substeps = computed(() => this.#progress.substeps('details'));
  readonly $subtitle = this.#progress.$subtitle;

  submit() {
    if (this.form.invalid) return this.form.markAllAsTouched();
    const { name, timeZone, dispatchMode } = this.form.getRawValue();
    this.$error.set(null);
    this.$needsSignIn.set(false);
    this.#tenants.create({ name: name.trim(), timeZone, dispatchMode }).subscribe({
      next: ({ tenant }) => {
        this.#toast.show(`${tenant.name} quedó creado. Eres su administrador.`);
        // Sigue la configuración; los pasos que el backend aún no tiene se pueden saltar.
        this.#router.navigateByUrl(setupStepLink(nextSetupStep('details')!), { replaceUrl: true });
      },
      error: (error) => {
        const kind = tenantErrorKind(error);
        this.$needsSignIn.set(kind === 'already-in-tenant' || kind === 'already-created');
        this.$error.set(tenantErrorMessage(error));
      },
    });
  }

  signOut() {
    this.#auth
      .logout()
      .pipe(finalize(() => this.#router.navigate(['/auth/sign-in'], { replaceUrl: true })))
      .subscribe({ error: () => undefined });
  }

  nameError(): string | null {
    const control = this.form.controls.name;
    if (!control.touched) return null;
    if (control.hasError('required') || !control.value.trim()) return 'Escribe el nombre del cuerpo.';
    if (control.hasError('maxlength')) return `Usa como máximo ${NAME_MAX} caracteres.`;
    return null;
  }
}
