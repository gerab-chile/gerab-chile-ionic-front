import { MyTrackingSettingsComponent } from 'src/app/shared/responder-positions';
import { MyFirstResponderComponent } from 'src/app/shared/first-responder';
import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs';
import { AccessService, PERMISSIONS } from 'src/app/core/permissions';
import { WhoamiService } from 'src/app/core/services/whoami';
import { readApiError } from 'src/app/core/utils';
import { AuthService } from 'src/app/modules/auth/pages/data-access';
import { PASSWORD_MAX, PASSWORD_MIN, passwordMatchValidator } from 'src/app/modules/auth/pages/shared/password-match.validator';
import {
  AvatarComponent,
  ButtonComponent,
  ChipComponent,
  CodeComponent,
  FieldComponent,
  HeadingComponent,
  IconComponent,
  InputComponent,
  NoticeComponent,
  PasswordFieldComponent,
  SectionLabelComponent,
  SignedImageComponent,
  SkeletonComponent,
  ToastService,
} from 'src/ui';
import { ProfileDto, ProfileService } from './data-access';
import { PersonPositions, PersonPositionsComponent, PositionsApi } from 'src/app/shared/positions';
import { AlarmTonesComponent } from './ui/alarm-tones.component';
import { userStatusLabel } from 'src/app/modules/admin/shared/user-status';

/** Ancla de la sección de contraseña (la usa el menú de la cuenta). */
const PASSWORD_SECTION = 'change-password';

/** Perfil: datos de la cuenta (GET /profile), nombre, contraseña, foto y cerrar sesión. */
@Component({
  selector: 'app-profile',
  templateUrl: './profile.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MyTrackingSettingsComponent,
    MyFirstResponderComponent,
    AlarmTonesComponent,
    PersonPositionsComponent,
    RouterLink,
    ReactiveFormsModule,
    HeadingComponent,
    AvatarComponent,
    CodeComponent,
    ChipComponent,
    ButtonComponent,
    IconComponent,
    FieldComponent,
    InputComponent,
    PasswordFieldComponent,
    NoticeComponent,
    SectionLabelComponent,
    SignedImageComponent,
    SkeletonComponent,
  ],
  host: { class: 'grid items-start gap-3.5 @4xl:grid-cols-2' },
})
export class ProfileComponent {
  readonly #auth = inject(AuthService);
  readonly #whoami = inject(WhoamiService);
  readonly #profile = inject(ProfileService);
  readonly #router = inject(Router);
  readonly #toast = inject(ToastService);
  readonly #fb = inject(FormBuilder).nonNullable;
  /** «Mis cargos» (contrato 47). Sin voluntario ligado no aparece. */
  protected readonly $positions = signal<PersonPositions | null>(null);
  readonly #positionsApi = inject(PositionsApi);

  readonly $whoami = this.#whoami.$whoami;
  readonly $profile = signal<ProfileDto | null>(null);
  readonly $profileError = signal<string | null>(null);
  readonly #access = inject(AccessService);
  readonly $canEditName = computed(() => (this.$whoami(), this.#access.can(PERMISSIONS.USERS.UPDATE)));
  readonly $editingName = signal(false);
  readonly $savingName = signal(false);
  readonly $passwordError = signal<string | null>(null);
  readonly $isLoading = this.#auth.$isLoading;
  readonly statusLabel = userStatusLabel;

  readonly $user = computed(() => {
    const profile = this.$profile();
    const user = this.$whoami()?.user;
    return profile ?? user ?? null;
  });
  readonly $fullName = computed(() => {
    const user = this.$user();
    return user ? [user.name, user.fatherLastName, user.motherLastName].filter(Boolean).join(' ') : '';
  });
  readonly $statusCode = computed(() => this.$profile()?.statusCode ?? this.$whoami()?.user.statusCode ?? '');
  readonly $imageUrl = computed(() => this.$profile()?.profileImageUrl ?? this.$whoami()?.user.profileImageUrl ?? null);
  readonly $imageExpiresAt = computed(() => this.$profile()?.profileImageUrlExpiresAt ?? this.$whoami()?.user.profileImageUrlExpiresAt ?? null);
  readonly $hasContact = computed(() => {
    const p = this.$profile();
    return !!(p && (p.address || p.cellphone || p.phone || p.city || p.communeName));
  });

  readonly nameForm = this.#fb.group({
    name: ['', [Validators.required, Validators.maxLength(100)]],
    fatherLastName: ['', [Validators.required, Validators.maxLength(100)]],
    motherLastName: ['', Validators.maxLength(100)],
  });

  /** PIN del marcador del cuartel: 4 dígitos, repetido para no equivocarse. No necesita ser único en el cuerpo. */
  readonly pinForm = this.#fb.group(
    {
      pin: ['', [Validators.required, Validators.pattern(/^\d{4}$/)]],
      confirmPin: ['', Validators.required],
    },
    { validators: (group) => (group.value.pin === group.value.confirmPin ? null : { pinMismatch: true }) },
  );
  readonly $savingPin = signal(false);
  readonly $hasPin = computed(() => !!this.$whoami()?.user.hasServicePin);

  readonly passwordForm = this.#fb.group(
    {
      currentPassword: ['', Validators.required],
      password: ['', [Validators.required, Validators.minLength(PASSWORD_MIN), Validators.maxLength(PASSWORD_MAX)]],
      confirmPassword: ['', Validators.required],
    },
    { validators: passwordMatchValidator() },
  );

  constructor() {
    this.#positionsApi.mine().subscribe({ next: (positions) => this.$positions.set(positions), error: () => this.$positions.set(null) });
    // «Cambiar contraseña» del menú de la cuenta: lleva a esa sección y deja el foco en la contraseña actual.
    inject(ActivatedRoute)
      .fragment.pipe(takeUntilDestroyed())
      .subscribe((fragment) => {
        if (fragment !== PASSWORD_SECTION) return;
        setTimeout(() => {
          const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
          document.getElementById(PASSWORD_SECTION)?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
          document.getElementById('profile-current')?.focus({ preventScroll: true });
        }, 300);
      });

    // Cuando se conoce el código del usuario se pide su perfil completo.
    let loadedFor: string | null = null;
    effect(() => {
      const code = this.$whoami()?.user.code ?? this.#auth.$user()?.code;
      if (!code || code === loadedFor) return;
      loadedFor = code;
      this.#profile.get(code).subscribe({
        next: (profile) => this.$profile.set(profile),
        error: (error) =>
          this.$profileError.set(
            readApiError(error).status === 403
              ? 'Tu cuenta todavía no pertenece a un cuerpo: algunos datos no están disponibles.'
              : 'No pudimos cargar todos tus datos. Inténtalo de nuevo en unos minutos.',
          ),
      });
    });
  }

  startEditName() {
    const user = this.$user();
    this.nameForm.reset({ name: user?.name ?? '', fatherLastName: user?.fatherLastName ?? '', motherLastName: user?.motherLastName ?? '' });
    this.$editingName.set(true);
  }

  saveName() {
    const code = this.$whoami()?.user.code;
    if (this.nameForm.invalid || !code) return this.nameForm.markAllAsTouched();
    const { motherLastName, ...rest } = this.nameForm.getRawValue();
    const input = { ...rest, ...(motherLastName.trim() ? { motherLastName: motherLastName.trim() } : {}) };
    this.$savingName.set(true);
    this.#profile
      .updateName(code, input)
      .pipe(finalize(() => this.$savingName.set(false)))
      .subscribe({
        next: () => {
          this.#whoami.patchUser(input);
          this.#auth.patchUser(input);
          this.$profile.update((profile) => (profile ? { ...profile, ...input } : profile));
          this.$editingName.set(false);
          this.#toast.show('Nombre actualizado.', 'success');
        },
        error: () => this.#toast.show('No pudimos guardar el nombre. Inténtalo de nuevo.', 'error'),
      });
  }

  changePassword() {
    if (this.passwordForm.invalid) return this.passwordForm.markAllAsTouched();
    const { currentPassword, password } = this.passwordForm.getRawValue();
    this.$passwordError.set(null);
    this.#auth.changePassword({ currentPassword, newPassword: password }).subscribe({
      next: () => {
        this.#toast.show('Contraseña cambiada. Ingresa de nuevo con la contraseña nueva.', 'success');
        this.#router.navigate(['/auth/sign-in'], { replaceUrl: true });
      },
      error: (error) => {
        const { code: errorCode, message } = readApiError(error);
        if (errorCode === 'CURRENT_PASSWORD_INVALID') return this.$passwordError.set('La contraseña actual no es correcta.');
        if (/no password yet/i.test(message))
          return this.$passwordError.set('Tu cuenta aún no tiene contraseña. Créala con «¿Olvidaste tu contraseña?».');
        this.$passwordError.set('No pudimos cambiar la contraseña. Inténtalo de nuevo.');
      },
    });
  }

  savePin() {
    if (this.pinForm.invalid) return this.pinForm.markAllAsTouched();
    this.$savingPin.set(true);
    this.#profile
      .setPin(this.pinForm.getRawValue().pin)
      .pipe(finalize(() => this.$savingPin.set(false)))
      .subscribe({
        next: () => {
          this.pinForm.reset();
          this.#whoami.patchUser({ hasServicePin: true });
          this.#toast.show('PIN guardado. Úsalo en el marcador del cuartel después de tocar tu nombre.', 'success');
        },
        error: () => this.#toast.show('No pudimos guardar el PIN. Inténtalo de nuevo.', 'error'),
      });
  }

  pinError(name: 'pin' | 'confirmPin'): string | null {
    const control = this.pinForm.controls[name];
    if (!control.touched) return null;
    if (control.hasError('required')) return 'Este dato es obligatorio.';
    if (control.hasError('pattern')) return 'Son 4 números.';
    if (name === 'confirmPin' && this.pinForm.hasError('pinMismatch')) return 'Los PIN no coinciden.';
    return null;
  }

  removeImage() {
    this.#profile.removeImage().subscribe({
      next: () => {
        this.$profile.update((profile) => (profile ? { ...profile, profileImageUrl: null, profileImageUrlExpiresAt: null, profileImageFileId: null } : profile));
        this.#whoami.patchUser({ profileImageUrl: null, profileImageUrlExpiresAt: null });
        this.#toast.show('Foto quitada.', 'success');
      },
      error: () => this.#toast.show('No pudimos quitar la foto. Inténtalo de nuevo.', 'error'),
    });
  }

  signOut() {
    // La sesión local se borra al terminar la llamada, responda o no el backend.
    this.#auth
      .logout()
      .pipe(finalize(() => this.#router.navigate(['/auth'], { replaceUrl: true })))
      .subscribe({ error: () => undefined });
  }

  nameError(name: keyof typeof this.nameForm.controls): string | null {
    const control = this.nameForm.controls[name];
    if (!control.touched) return null;
    if (control.hasError('required')) return 'Este dato es obligatorio.';
    if (control.hasError('maxlength')) return 'Es demasiado largo.';
    return null;
  }

  passwordFieldError(name: keyof typeof this.passwordForm.controls): string | null {
    const control = this.passwordForm.controls[name];
    if (!control.touched) return null;
    if (control.hasError('required')) return 'Este dato es obligatorio.';
    if (control.hasError('minlength')) return `Usa al menos ${PASSWORD_MIN} caracteres.`;
    if (control.hasError('maxlength')) return 'Es demasiado largo.';
    if (name === 'confirmPassword' && this.passwordForm.hasError('passwordMismatch')) return 'Las contraseñas no coinciden.';
    return null;
  }
}
