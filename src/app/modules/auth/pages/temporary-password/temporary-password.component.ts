import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { switchMap } from 'rxjs';
import { WhoamiService } from 'src/app/core/services/whoami';
import { readApiError } from 'src/app/core/utils';
import {
  ButtonComponent,
  FieldComponent,
  HeadingComponent,
  InputComponent,
  NoticeComponent,
  PasswordFieldComponent,
  ToastService,
  TplSplitAuthComponent,
} from 'src/ui';
import { AuthService, authErrorMessage } from '../data-access';
import { AUTH_BRAND_TEXT } from '../shared/auth-brand-text';
import { PASSWORD_MAX, PASSWORD_MIN, passwordMatchValidator } from '../shared/password-match.validator';

/**
 * Crear contraseña con el código temporal del correo. Sirve para la invitación de un administrador
 * (POST /internal-user), para el restablecimiento que pide un administrador y para «¿Olvidaste tu contraseña?».
 * Revisa el código (new-password-validate), guarda la contraseña (reset-password) e inicia sesión.
 */
@Component({
  selector: 'app-temporary-password',
  templateUrl: './temporary-password.component.html',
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
  ],
})
export class TemporaryPasswordComponent {
  readonly #auth = inject(AuthService);
  readonly #whoami = inject(WhoamiService);
  readonly #router = inject(Router);
  readonly #toast = inject(ToastService);

  readonly brandText = AUTH_BRAND_TEXT;
  readonly $isLoading = this.#auth.$isLoading;
  readonly $error = signal<string | null>(null);

  readonly #query = inject(ActivatedRoute).snapshot.queryParamMap;
  readonly form = inject(FormBuilder).nonNullable.group(
    {
      email: [this.#query.get('email') ?? '', [Validators.required, Validators.email]],
      code: [this.#query.get('code') ?? '', Validators.required],
      password: ['', [Validators.required, Validators.minLength(PASSWORD_MIN), Validators.maxLength(PASSWORD_MAX)]],
      confirmPassword: ['', Validators.required],
    },
    { validators: passwordMatchValidator() },
  );

  submit() {
    if (this.form.invalid) return this.form.markAllAsTouched();
    const { email: rawEmail, code: rawCode, password } = this.form.getRawValue();
    const email = rawEmail.trim().toLowerCase();
    const code = rawCode.trim();
    this.$error.set(null);
    this.#auth
      .validateTemporaryPassword(email, code)
      .pipe(switchMap(() => this.#auth.resetPasswordAndLogin({ email, currentPassword: code, newPassword: password })))
      .subscribe({
        next: async (session) => {
          await this.#whoami.load();
          this.#toast.show(`Contraseña creada. Hola, ${session.userData.name}.`, 'success');
          this.#router.navigate(['/'], { replaceUrl: true });
        },
        error: (error) => {
          const { status, message } = readApiError(error);
          if (status === 401) return this.$error.set('El código no coincide. Revísalo en el correo o pide uno nuevo.');
          if (status === 409 && /not found/i.test(message)) return this.$error.set('No hay un código vigente para ese correo. Pide uno nuevo.');
          this.$error.set(authErrorMessage(error));
        },
      });
  }

  error(name: keyof typeof this.form.controls): string | null {
    const control = this.form.controls[name];
    if (!control.touched) return null;
    if (control.hasError('required')) return 'Este dato es obligatorio.';
    if (control.hasError('email')) return 'Revisa el correo (ejemplo: nombre@cuerpo.cl).';
    if (control.hasError('minlength')) return `Usa al menos ${PASSWORD_MIN} caracteres.`;
    if (control.hasError('maxlength')) return 'Es demasiado largo.';
    if (name === 'confirmPassword' && this.form.hasError('passwordMismatch')) return 'Las contraseñas no coinciden.';
    return null;
  }
}
