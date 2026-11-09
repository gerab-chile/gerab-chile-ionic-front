import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { ButtonComponent, IconComponent } from '../../atoms';

/** El PIN de marcaje es de 4 dígitos (contrato 09): marcador del cuartel y tablet del carro. */
const MAX = 4;

/**
 * Teclado del PIN de marcaje (4 dígitos): marcador del cuartel y tablet del carro. Teclas grandes para el dedo y también
 * el teclado físico. Los dígitos no se muestran: solo los puntos.
 */
@Component({
  selector: 'app-pin-pad',
  imports: [ButtonComponent, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col items-center gap-4', '(window:keydown)': 'onKey($event)' },
  template: `
    <div class="flex h-6 items-center gap-3" role="status" [attr.aria-label]="$pin().length + ' dígitos escritos'">
      @for (slot of slots; track slot) {
        <span class="size-4 rounded-full border-2" [class]="slot < $pin().length ? 'bg-foreground border-foreground' : 'border-inactive'"></span>
      }
    </div>
    <div class="grid w-full max-w-80 grid-cols-3 gap-2.5">
      @for (digit of digits; track digit) {
        <button
          type="button"
          class="bg-muted text-foreground font-display text-status-code rounded-tile active:bg-border flex min-h-16 items-center justify-center font-bold disabled:opacity-40"
          [disabled]="$busy()"
          (click)="press(digit)">
          {{ digit }}
        </button>
      }
      <button
        type="button"
        class="text-muted-foreground rounded-tile active:bg-muted flex min-h-16 items-center justify-center disabled:opacity-40"
        aria-label="Borrar"
        [disabled]="$busy() || !$pin().length"
        (click)="erase()">
        <app-icon name="delete" [size]="28" />
      </button>
      <button
        type="button"
        class="bg-muted text-foreground font-display text-status-code rounded-tile active:bg-border flex min-h-16 items-center justify-center font-bold disabled:opacity-40"
        [disabled]="$busy()"
        (click)="press('0')">
        0
      </button>
      <button app-button type="button" variant="success" class="min-h-16!" [loading]="$busy()" [disabled]="!$ready()" (click)="submit()">{{ $action() }}</button>
    </div>
  `,
})
export class PinPadComponent {
  readonly $busy = input(false, { alias: 'busy' });
  /** Texto del botón: «Marcar» en el marcador, «Confirmar» o «Firmar» en la tablet. */
  readonly $action = input('Marcar', { alias: 'action' });
  readonly $entered = output<string>({ alias: 'entered' });
  /** Cada tecla: el marcador reinicia la espera. */
  readonly $typed = output<void>({ alias: 'typed' });
  readonly $dismiss = output<void>({ alias: 'dismiss' });

  protected readonly digits = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];
  protected readonly slots = Array.from({ length: MAX }, (_, i) => i);
  protected readonly $pin = signal('');
  protected readonly $ready = computed(() => this.$pin().length === MAX && !this.$busy());

  clear() {
    this.$pin.set('');
  }

  protected press(digit: string) {
    if (this.$busy()) return;
    this.$pin.update((pin) => (pin.length < MAX ? pin + digit : pin));
    this.$typed.emit();
  }

  protected erase() {
    this.$pin.update((pin) => pin.slice(0, -1));
    this.$typed.emit();
  }

  protected submit() {
    if (this.$ready()) this.$entered.emit(this.$pin());
  }

  protected onKey(event: KeyboardEvent) {
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
    if (/^\d$/.test(event.key)) this.press(event.key);
    else if (event.key === 'Backspace') this.erase();
    else if (event.key === 'Enter') this.submit();
    else if (event.key === 'Escape') this.$dismiss.emit();
  }
}
