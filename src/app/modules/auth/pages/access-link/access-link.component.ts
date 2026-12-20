import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { switchMap } from 'rxjs';
import { WhoamiService } from 'src/app/core/services/whoami';
import { readApiError } from 'src/app/core/utils';
import {
  ButtonComponent,
  CrestComponent,
  FieldComponent,
  HeadingComponent,
  InputComponent,
  NoticeComponent,
  PasswordFieldComponent,
  SkeletonComponent,
  ToastService,
  TplSplitAuthComponent,
} from 'src/ui';
import { AuthService, authErrorMessage } from '../data-access';
import { AUTH_BRAND_TEXT } from '../shared/auth-brand-text';

/**
 * Enlace personal de acceso (T-157, contrato 67): `/acceso/{token}`, sin sesión. El voluntario importado crea su
 * contraseña y entra con la cuenta ligada a su ficha, sin esperar un correo. «Ya tengo cuenta»: entra con la suya y
 * la liga a la ficha. El enlace sirve una vez.
 */
@Component({
  selector: 'app-access-link',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, TplSplitAuthComponent, HeadingComponent, FieldComponent, InputComponent, PasswordFieldComponent, NoticeComponent, ButtonComponent, CrestComponent, SkeletonComponent],
  template: `
    <app-tpl-split-auth [brandText]="brandText">
      @if (link.error()) {
        <div class="flex flex-col gap-2">
          <h1 app-heading level="alarm-title">Este enlace ya no sirve</h1>
          <p class="text-body-lg text-muted-foreground">{{ $linkProblem() }}</p>
        </div>
        <button app-button variant="tonal" size="lg" type="button" (click)="goSignIn()">Ir a ingresar</button>
      } @else if (link.value(); as view) {
        <div class="flex flex-col gap-3">
          <div class="flex items-center gap-3">
            <app-crest [src]="view.crestUrl" [name]="view.tenantName" [size]="48" />
            <p class="text-body-lg font-bold">{{ view.tenantName }}</p>
          </div>
          <h1 app-heading level="alarm-title">Hola, {{ firstName(view.firefighterName) }}</h1>
          <p class="text-body-lg text-muted-foreground">
            Tu cuerpo ya usa GERAB para las alarmas. {{ $hasAccount() ? 'Entra con tu cuenta para ligarla a tu ficha.' : 'Crea tu contraseña y entra.' }}
          </p>
        </div>

        @if ($signedIn()) {
          <button app-button size="lg" type="button" [loading]="$isLoading()" (click)="linkCurrent()">Ligar mi cuenta a mi ficha</button>
        } @else {
          <form class="flex flex-col gap-5" [formGroup]="form" (ngSubmit)="submit()" novalidate>
            <app-field label="Correo" for="access-email" [error]="emailError()" [hint]="$hasAccount() ? null : 'Con este correo entrarás a GERAB.'">
              <input app-input id="access-email" type="email" formControlName="email" autocomplete="username" inputmode="email" enterkeyhint="next" [invalid]="!!emailError()" />
            </app-field>
            <app-password-field
              inputId="access-password"
              [label]="$hasAccount() ? 'Contraseña' : 'Crea tu contraseña'"
              [autocomplete]="$hasAccount() ? 'current-password' : 'new-password'"
              [control]="form.controls.password"
              [error]="passwordError()" />
            @if ($error()) {
              <app-notice variant="critical">{{ $error() }}</app-notice>
            }
            <button app-button size="lg" type="submit" [loading]="$isLoading()">{{ $hasAccount() ? 'Entrar y ligar mi ficha' : 'Crear mi cuenta' }}</button>
          </form>
          <button app-button variant="text" type="button" (click)="toggleAccount()">
            {{ $hasAccount() ? 'No tengo cuenta: crear una' : 'Ya tengo cuenta en GERAB' }}
          </button>
        }
        <p class="text-caption text-muted-foreground">Este enlace es solo tuyo y sirve una vez. Vence el {{ day(view.expiresAt) }}.</p>
      } @else {
        <app-skeleton class="h-64" />
      }
    </app-tpl-split-auth>
  `,
})
export class AccessLinkComponent {
  readonly #auth = inject(AuthService);
  readonly #whoami = inject(WhoamiService);
  readonly #router = inject(Router);
  readonly #toast = inject(ToastService);
  readonly #token = inject(ActivatedRoute).snapshot.paramMap.get('token') ?? '';

  readonly brandText = AUTH_BRAND_TEXT;
  readonly $isLoading = this.#auth.$isLoading;
  readonly $error = signal<string | null>(null);
  /** «Ya tengo cuenta»: el mismo formulario entra con la cuenta y la liga. */
  readonly $hasAccount = signal(false);
  readonly $signedIn = signal(this.#auth.isLogin());

  readonly link = rxResource({ stream: () => this.#auth.accessLink(this.#token) });
  readonly $linkProblem = computed(() => {
    const { status, code } = readApiError(this.link.error());
    if (code === 'RATE_LIMITED') return 'Hubo muchos intentos. Espera unos minutos y vuelve a abrir el enlace.';
    if (status === 0) return 'No hay conexión. Revisa tu internet y vuelve a abrir el enlace.';
    return 'Se usó, venció o lo reemplazaron. Pide uno nuevo a quien administra tu cuerpo.';
  });

  readonly form = inject(FormBuilder).nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(8), Validators.maxLength(72)]],
  });

  constructor() {
    // El correo de la ficha, si lo tiene, queda sugerido.
    effect(() => {
      const suggested = this.link.value()?.suggestedEmail;
      if (suggested && !this.form.controls.email.value) untracked(() => this.form.controls.email.setValue(suggested));
    });
  }

  firstName(name: string): string {
    return name.trim().split(/\s+/)[0] ?? name;
  }

  day(iso: string): string {
    return new Date(iso).toLocaleDateString('es-CL', { day: 'numeric', month: 'long' });
  }

  toggleAccount() {
    this.$hasAccount.update((has) => !has);
    this.$error.set(null);
    this.form.controls.password.reset('');
  }

  submit() {
    if (this.form.invalid) return this.form.markAllAsTouched();
    const { email, password } = this.form.getRawValue();
    this.$error.set(null);
    const request = this.$hasAccount()
      ? this.#auth.login(email, password).pipe(switchMap(() => this.#auth.linkAccessLink(this.#token)))
      : this.#auth.claimAccessLink(this.#token, email, password);
    request.subscribe({ next: () => this.#done(), error: (error) => this.$error.set(this.#message(error)) });
  }

  linkCurrent() {
    this.$error.set(null);
    this.#auth.linkAccessLink(this.#token).subscribe({ next: () => this.#done(), error: (error) => this.#toast.show(this.#message(error), 'error') });
  }

  goSignIn() {
    this.#router.navigate(['/auth/sign-in']);
  }

  async #done() {
    await this.#whoami.load();
    this.#toast.show('Listo. Ya estás en GERAB con tu ficha.', 'success');
    this.#router.navigate(['/'], { replaceUrl: true });
  }

  #message(error: unknown): string {
    const { code } = readApiError(error);
    switch (code) {
      case 'ACCESS_LINK_INVALID':
        return 'Este enlace ya no sirve: se usó, venció o lo reemplazaron. Pide uno nuevo a quien administra tu cuerpo.';
      case 'EMAIL_IN_USE':
        return 'Ese correo ya tiene una cuenta. Toca «Ya tengo cuenta en GERAB» y entra con ella.';
      case 'ACCOUNT_OF_ANOTHER_TENANT':
        return 'Esa cuenta es de otro cuerpo. Usa otro correo para crear tu cuenta en este.';
      case 'ACCOUNT_ALREADY_LINKED':
        return 'Esa cuenta ya está ligada a otra ficha. Pide ayuda a quien administra tu cuerpo.';
      case 'RATE_LIMITED':
        return 'Hubo muchos intentos. Espera unos minutos y vuelve a intentarlo.';
    }
    return authErrorMessage(error);
  }

  emailError(): string | null {
    const control = this.form.controls.email;
    if (!control.touched || control.valid) return null;
    return control.hasError('required') ? 'Escribe tu correo.' : 'Revisa el correo: falta algo (ejemplo: nombre@gmail.com).';
  }

  passwordError(): string | null {
    const control = this.form.controls.password;
    if (!control.touched || control.valid) return null;
    if (control.hasError('required')) return 'Escribe tu contraseña.';
    if (control.hasError('minlength')) return 'Usa al menos 8 caracteres.';
    return 'Usa como máximo 72 caracteres.';
  }
}
