import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { WhoamiService } from 'src/app/core/services/whoami';
import { ButtonComponent, CodeComponent, HeadingComponent, OtpInputComponent, ToastService, TplSplitAuthComponent } from 'src/ui';
import { AuthService, authErrorMessage } from '../data-access';
import { AUTH_BRAND_TEXT } from '../shared/auth-brand-text';

const RESEND_SECONDS = 60;

/** Confirmar el correo con el código de 6 dígitos (POST /login/verify-email). Al confirmar, la sesión queda iniciada. */
@Component({
  selector: 'app-verify-email',
  templateUrl: './verify-email.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, TplSplitAuthComponent, HeadingComponent, OtpInputComponent, CodeComponent, ButtonComponent],
})
export class VerifyEmailComponent {
  readonly #auth = inject(AuthService);
  readonly #whoami = inject(WhoamiService);
  readonly #router = inject(Router);
  readonly #toast = inject(ToastService);

  readonly brandText = AUTH_BRAND_TEXT;
  readonly email = inject(ActivatedRoute).snapshot.queryParamMap.get('email') ?? '';
  readonly $isLoading = this.#auth.$isLoading;
  readonly $code = signal('');
  readonly $error = signal<string | null>(null);
  readonly $resendIn = signal(RESEND_SECONDS);
  readonly $resendLabel = computed(() => `0:${String(this.$resendIn()).padStart(2, '0')}`);

  constructor() {
    if (!this.email) this.#router.navigate(['/auth/register'], { replaceUrl: true });
    const timer = setInterval(() => this.$resendIn.update((seconds) => Math.max(0, seconds - 1)), 1000);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  onCodeChange(code: string) {
    this.$code.set(code);
    this.$error.set(null);
  }

  verify() {
    if (this.$code().length !== 6 || this.$isLoading()) return;
    this.#auth.verifyEmail(this.email, this.$code()).subscribe({
      next: async (session) => {
        await this.#whoami.load();
        this.#toast.show(`Correo confirmado. Hola, ${session.userData.name}.`, 'success');
        this.#router.navigate(['/'], { replaceUrl: true });
      },
      error: (error) => this.$error.set(authErrorMessage(error)),
    });
  }

  resend() {
    if (this.$resendIn() > 0) return;
    this.#auth.resendVerificationEmail(this.email).subscribe({
      next: () => {
        this.$resendIn.set(RESEND_SECONDS);
        this.#toast.show('Te enviamos un código nuevo.', 'success');
      },
      error: (error) => this.#toast.show(authErrorMessage(error), 'error'),
    });
  }
}
