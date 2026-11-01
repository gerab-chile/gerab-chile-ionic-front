import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { rutValidator } from 'src/app/shared/validators';
import {
  ButtonComponent,
  FieldComponent,
  HeadingComponent,
  InputComponent,
  NoticeComponent,
  PasswordFieldComponent,
  RutFormatDirective,
  TplSplitAuthComponent,
} from 'src/ui';
import { AuthService, authErrorMessage } from '../data-access';
import { AUTH_BRAND_TEXT } from '../shared/auth-brand-text';
import { PASSWORD_MAX, PASSWORD_MIN, passwordMatchValidator } from '../shared/password-match.validator';

/** Crear cuenta (POST /login/register). Después se confirma el correo con un código. */
@Component({
  selector: 'app-register',
  templateUrl: './register.component.html',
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
    RutFormatDirective,
  ],
})
export class RegisterComponent {
  readonly #auth = inject(AuthService);
  readonly #router = inject(Router);

  readonly brandText = AUTH_BRAND_TEXT;
  readonly $isLoading = this.#auth.$isLoading;
  readonly $error = signal<string | null>(null);

  readonly form = inject(FormBuilder).nonNullable.group(
    {
      name: ['', [Validators.required, Validators.maxLength(100)]],
      fatherLastName: ['', [Validators.required, Validators.maxLength(100)]],
      motherLastName: ['', Validators.maxLength(100)],
      rut: ['', rutValidator],
      email: ['', [Validators.required, Validators.email]],
      password: ['', [Validators.required, Validators.minLength(PASSWORD_MIN), Validators.maxLength(PASSWORD_MAX)]],
      confirmPassword: ['', Validators.required],
    },
    { validators: passwordMatchValidator() },
  );

  submit() {
    if (this.form.invalid) return this.form.markAllAsTouched();
    const { confirmPassword: _, motherLastName, rut, email, ...rest } = this.form.getRawValue();
    const input = {
      ...rest,
      email: email.trim().toLowerCase(),
      ...(motherLastName.trim() ? { motherLastName: motherLastName.trim() } : {}),
      ...(rut ? { rut } : {}),
    };
    this.$error.set(null);
    this.#auth.register(input).subscribe({
      next: () => this.#router.navigate(['/auth/verify-email'], { queryParams: { email: input.email } }),
      error: (error) => this.$error.set(authErrorMessage(error)),
    });
  }

  error(name: keyof typeof this.form.controls): string | null {
    const control = this.form.controls[name];
    if (!control.touched) return null;
    if (control.hasError('required')) return 'Este dato es obligatorio.';
    if (control.hasError('email')) return 'Revisa el correo (ejemplo: nombre@cuerpo.cl).';
    if (control.hasError('rut')) return 'Revisa el RUT: el dígito verificador no coincide.';
    if (control.hasError('minlength')) return `Usa al menos ${PASSWORD_MIN} caracteres.`;
    if (control.hasError('maxlength')) return 'Es demasiado largo.';
    if (name === 'confirmPassword' && this.form.hasError('passwordMismatch')) return 'Las contraseñas no coinciden.';
    return null;
  }
}
