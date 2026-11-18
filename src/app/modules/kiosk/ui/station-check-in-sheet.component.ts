import { ChangeDetectionStrategy, Component, effect, input, output, signal, inject, untracked } from '@angular/core';
import { finalize } from 'rxjs';
import { QrScannerService } from 'src/app/core/services/qr-scanner';
import { readApiError } from 'src/app/core/utils';
import { ButtonComponent, FieldComponent, FormSheetComponent, IconComponent, InputComponent } from 'src/ui';
import { CheckInDirection } from 'src/app/core/api/operations/models';
import { CheckInResult, checkInErrorText, readGerabQr, StationCheckInApi } from '../data-access';

/**
 * Marcar en el cuartel desde el celular (contrato 09). En la app se abre la cámara apenas se abre la hoja y se lee el QR
 * del marcador (cambia cada 30 s); si se cancela o no se puede, se escribe el código corto que muestra el marcador. En el
 * navegador, solo el código.
 */
@Component({
  selector: 'app-station-check-in-sheet',
  imports: [FormSheetComponent, FieldComponent, InputComponent, ButtonComponent, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-form-sheet
      [open]="$open()"
      title="Marcar en el cuartel"
      [description]="
        scanner.available
          ? 'Escanea el QR del marcador del cuartel o escribe su código. Al entrar quedas 0-9 en el cuartel; si ya estabas, marca tu salida.'
          : 'Escribe el código que muestra el marcador del cuartel. Al entrar quedas 0-9 en el cuartel; si ya estabas, marca tu salida.'
      "
      (dismiss)="$dismiss.emit()">
      <form id="check-in-form" class="flex flex-col gap-4" (submit)="$event.preventDefault(); submit()">
        @if (scanner.available) {
          <button app-button type="button" variant="tonal" size="lg" [loading]="$scanning()" (click)="scan()">
            <app-icon name="qr-code" [size]="22" />
            Escanear el QR
          </button>
        }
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
  protected readonly scanner = inject(QrScannerService);
  readonly $open = input(false, { alias: 'open' });
  /** `IN`: solo entrada («Llegué al cuartel»); si ya estaba, el backend responde `alreadyIn`. Sin dirección, alterna. */
  readonly $direction = input<CheckInDirection | null>(null, { alias: 'direction' });
  readonly $dismiss = output<void>({ alias: 'dismiss' });
  readonly $marked = output<CheckInResult>({ alias: 'marked' });

  protected readonly $code = signal('');
  protected readonly $error = signal<string | null>(null);
  protected readonly $sending = signal(false);
  protected readonly $scanning = signal(false);
  /** El mismo id si se reintenta el mismo código (mala señal): el backend no marca dos veces. */
  #pending: { id: string; code: string } | null = null;

  constructor() {
    effect(() => {
      if (!this.$open()) return;
      this.$code.set('');
      this.$error.set(null);
      this.#pending = null;
      // En la app, la cámara se abre sola: es lo más rápido.
      if (this.scanner.available) untracked(() => void this.scan());
    });
  }

  protected async scan() {
    if (this.$scanning()) return;
    this.$scanning.set(true);
    this.$error.set(null);
    const result = await this.scanner.scan('Apunta al QR del marcador del cuartel');
    this.$scanning.set(false);
    if (result.value === null) {
      if (result.reason === 'NO_CAMERA') this.$error.set('La app no tiene permiso para usar la cámara. Escribe el código o actívalo en los ajustes del teléfono.');
      return;
    }
    const qr = readGerabQr(result.value);
    if (qr?.kind === 'VEHICLE') return this.$error.set('Ese QR es de un carro: escanéalo con «Escanear», en la barra de abajo.');
    if (qr?.kind === 'SEARCH') return this.$error.set('Ese QR es de una búsqueda: escanéalo con «Escanear», en la barra de abajo.');
    if (!qr) return this.$error.set('Ese QR no es del marcador del cuartel. Escanea el que muestra la pantalla o escribe el código.');
    this.#send(qr.code);
  }

  protected type(value: string) {
    this.$code.set(value.toUpperCase());
    this.$error.set(null);
  }

  protected submit() {
    const code = this.$code().replace(/[^A-Z0-9]/g, '');
    if (code.length < 4) return this.$error.set('Escribe los 4 caracteres del código.');
    this.#send(code);
  }

  #send(code: string) {
    this.$error.set(null);
    this.$sending.set(true);
    if (this.#pending?.code !== code) this.#pending = { id: crypto.randomUUID(), code };
    this.#api
      .checkIn(this.#pending.id, code, this.$direction())
      .pipe(finalize(() => this.$sending.set(false)))
      .subscribe({
        next: (result) => {
          this.#pending = null;
          this.$marked.emit(result);
        },
        error: (error) => {
          const { status, code: apiCode } = readApiError(error);
          if (status > 0 && status < 500) this.#pending = null;
          this.$error.set(checkInErrorText(apiCode, status));
        },
      });
  }
}
