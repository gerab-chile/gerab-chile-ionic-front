import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ButtonComponent, FieldComponent, HeadingComponent, InputComponent, NoticeComponent, ToastService, TplSplitAuthComponent } from 'src/ui';
import { AuthService, authErrorMessage } from '../data-access';
import { AUTH_BRAND_TEXT } from '../shared/auth-brand-text';

/** Recuperar la contraseña: se envía un código temporal al correo (POST /login/forgot-password). */
@Component({
  selector: 'app-forgot-password',
  templateUrl: './forgot-password.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, RouterLink, TplSplitAuthComponent, HeadingComponent, FieldComponent, InputComponent, NoticeComponent, ButtonComponent],
})
export class ForgotPasswordComponent {
  readonly #auth = inject(AuthService);
  readonly #router = inject(Router);
  readonly #toast = inject(ToastService);

  readonly brandText = AUTH_BRAND_TEXT;
  readonly $isLoading = this.#auth.$isLoading;
  readonly $error = signal<string | null>(null);
  readonly email = new FormControl(inject(ActivatedRoute).snapshot.queryParamMap.get('email') ?? '', {
    nonNullable: true,
    validators: [Validators.required, Validators.email],
  });

  submit() {
    if (this.email.invalid) return this.email.markAsTouched();
    const email = this.email.value.trim().toLowerCase();
    this.$error.set(null);
    this.#auth.forgotPassword(email).subscribe({
      next: () => {
        // El backend responde igual exista o no la cuenta: no se revela si el correo está registrado.
        this.#toast.show('Si el correo tiene una cuenta, te enviamos un código.', 'success');
        this.#router.navigate(['/auth/temporary-password'], { queryParams: { email } });
      },
      error: (error) => this.$error.set(authErrorMessage(error)),
    });
  }

  emailError(): string | null {
    if (!this.email.touched || this.email.valid) return null;
    return this.email.hasError('required') ? 'Escribe tu correo.' : 'Revisa el correo (ejemplo: nombre@cuerpo.cl).';
  }
}
