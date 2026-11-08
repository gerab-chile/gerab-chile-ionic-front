import { ChangeDetectionStrategy, Component, effect, input, output, signal, inject } from '@angular/core';
import { finalize } from 'rxjs';
import { readApiError } from 'src/app/core/utils';
import { ButtonComponent, FieldComponent, FormSheetComponent, InputComponent } from 'src/ui';
import { CheckInResult, StationCheckInApi } from '../data-access';

const MESSAGES: Record<string, string> = {
  KIOSK_CODE_EXPIRED: 'El código cambió o no es de este cuartel. Vuelve a mirarlo en el marcador.',
  TOO_MANY_ATTEMPTS: 'Demasiados códigos incorrectos. Espera unos minutos o marca con tu PIN en el marcador.',
  FIREFIGHTER_NOT_LINKED: 'Tu cuenta no está ligada a un voluntario. Avisa a tu oficial.',
};

/**
 * Marcar en el cuartel desde el celular: el voluntario escribe el código que muestra el marcador (cambia cada 30 s).
 * Con el push nativo se sumará leer el QR con la cámara.
 */
@Component({
  selector: 'app-station-check-in-sheet',
  imports: [FormSheetComponent, FieldComponent, InputComponent, ButtonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-form-sheet
      [open]="$open()"
      title="Marcar en el cuartel"
      description="Escribe el código que muestra el marcador del cuartel. Al entrar quedas 0-9 en el cuartel; si ya estabas, marca tu salida."
      (dismiss)="$dismiss.emit()">
      <form id="check-in-form" (submit)="$event.preventDefault(); submit()">
        <app-field label="Código del marcador" for="kiosk-code" [error]="$error()">
          <input
            app-input
            mono
            id="kiosk-code"
            autocomplete="off"
            autocapitalize="characters"
            placeholder="4F-K4"
            maxlength="5"
            [value]="$code()"
            [invalid]="!!$error()"
            (input)="type($any($event.target).value)" />
        </app-field>
      </form>
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$dismiss.emit()">Cancelar</button>
        <button app-button type="submit" form="check-in-form" variant="success" [loading]="$sending()">Marcar</button>
      </ng-container>
    </app-form-sheet>
  `,
})
export class StationCheckInSheetComponent {
  readonly #api = inject(StationCheckInApi);
  readonly $open = input(false, { alias: 'open' });
  readonly $dismiss = output<void>({ alias: 'dismiss' });
  readonly $marked = output<CheckInResult>({ alias: 'marked' });

  protected readonly $code = signal('');
  protected readonly $error = signal<string | null>(null);
  protected readonly $sending = signal(false);
  /** El mismo id si se reintenta el mismo código (mala señal): el backend no marca dos veces. */
  #pending: { id: string; code: string } | null = null;

  constructor() {
    effect(() => {
      if (!this.$open()) return;
      this.$code.set('');
      this.$error.set(null);
      this.#pending = null;
    });
  }

  protected type(value: string) {
    this.$code.set(value.toUpperCase());
    this.$error.set(null);
  }

  protected submit() {
    const code = this.$code().replace(/[^A-Z0-9]/g, '');
    if (code.length < 4) return this.$error.set('Escribe los 4 caracteres del código.');
    this.$error.set(null);
    this.$sending.set(true);
    if (this.#pending?.code !== code) this.#pending = { id: crypto.randomUUID(), code };
    this.#api
      .checkIn(this.#pending.id, code)
      .pipe(finalize(() => this.$sending.set(false)))
      .subscribe({
        next: (result) => {
          this.#pending = null;
          this.$marked.emit(result);
        },
        error: (error) => {
          const { status, code: apiCode } = readApiError(error);
          if (status > 0 && status < 500) this.#pending = null;
          this.$error.set(MESSAGES[apiCode ?? ''] ?? (status > 0 && status < 500 ? 'No se pudo marcar. Vuelve a intentarlo.' : 'No hay conexión. Vuelve a intentarlo.'));
        },
      });
  }
}
