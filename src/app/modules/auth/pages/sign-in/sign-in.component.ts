import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { WhoamiService } from 'src/app/core/services/whoami';
import {
  ButtonComponent,
  FieldComponent,
  HeadingComponent,
  IconComponent,
  InputComponent,
  NoticeComponent,
  PasswordFieldComponent,
  ToastService,
  TplSplitAuthComponent,
} from 'src/ui';
import { AuthService, authErrorKind, authErrorMessage } from '../data-access';
import { AUTH_BRAND_TEXT } from '../shared/auth-brand-text';

/** 1. Ingreso a la central (docs/diseno/pantallas/ingreso/escritorio-01-ingreso.jpg). */
@Component({
  selector: 'app-sign-in',
  templateUrl: './sign-in.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    RouterLink,
    TplSplitAuthComponent,
    HeadingComponent,
    FieldComponent,
    InputComponent,
    PasswordFieldComponent,
    NoticeComponent,
    ButtonComponent,
    IconComponent,
  ],
})
export class SignInComponent {
  readonly #auth = inject(AuthService);
  readonly #whoami = inject(WhoamiService);
  readonly #router = inject(Router);
  readonly #toast = inject(ToastService);

  readonly brandText = AUTH_BRAND_TEXT;
  readonly $isLoading = this.#auth.$isLoading;
  readonly $error = signal<string | null>(null);
  /** La cuenta existe pero falta crear la contraseña (invitación o recuperación pendiente). */
  readonly $needsPassword = signal(false);

  readonly form = inject(FormBuilder).nonNullable.group({
    email: [inject(ActivatedRoute).snapshot.queryParamMap.get('email') ?? '', [Validators.required, Validators.email]],
    password: ['', Validators.required],
  });

  submit() {
    if (this.form.invalid) return this.form.markAllAsTouched();
    const { email, password } = this.form.getRawValue();
    this.$error.set(null);
    this.$needsPassword.set(false);
    this.#auth.login(email, password).subscribe({
      next: async (session) => {
        await this.#whoami.load();
        this.#toast.show(`Hola, ${session.userData.name}.`, 'success');
        this.#router.navigate(['/'], { replaceUrl: true });
      },
      error: (error) => {
        const kind = authErrorKind(error);
        if (kind === 'email-not-verified') {
          this.#auth.resendVerificationEmail(email.trim().toLowerCase()).subscribe({ error: () => undefined });
          this.#toast.show(authErrorMessage(error), 'warning');
          this.#router.navigate(['/auth/verify-email'], { queryParams: { email: email.trim().toLowerCase() } });
          return;
        }
        this.$needsPassword.set(kind === 'not-active');
        this.$error.set(authErrorMessage(error));
      },
    });
  }

  emailError(): string | null {
    const control = this.form.controls.email;
    if (!control.touched || control.valid) return null;
    return control.hasError('required') ? 'Escribe tu correo.' : 'Revisa el correo: falta algo (ejemplo: nombre@cuerpo.cl).';
  }

  passwordError(): string | null {
    const control = this.form.controls.password;
    return control.touched && control.hasError('required') ? 'Escribe tu contraseña.' : null;
  }
}
