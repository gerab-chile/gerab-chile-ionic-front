import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ButtonComponent, ToastService } from 'src/ui';
import { emailFormatValidator } from '../custom-validators';
import { AuthService } from '../data-access';

@Component({
  selector: 'app-sign-in',
  templateUrl: './sign-in.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, RouterLink, ButtonComponent],
})
export class SignInComponent {
  readonly #auth = inject(AuthService);
  readonly #router = inject(Router);
  readonly #toast = inject(ToastService);

  readonly $isLoading = this.#auth.$isLoading;

  readonly form = inject(FormBuilder).nonNullable.group({
    email: ['', [Validators.required, emailFormatValidator]],
    password: ['', Validators.required],
  });

  submit() {
    if (this.form.invalid) return this.form.markAllAsTouched();
    this.#auth.login(this.form.getRawValue()).subscribe({
      next: () => this.#router.navigate(['/']),
      error: () => this.#toast.show('Correo o contraseña incorrectos.', 'error'),
    });
  }
}
