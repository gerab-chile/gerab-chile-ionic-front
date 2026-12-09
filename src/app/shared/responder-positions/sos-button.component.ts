import { ChangeDetectionStrategy, Component, DestroyRef, inject, input, signal } from '@angular/core';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { ButtonComponent, ButtonVariant, IconComponent } from 'src/ui';
import { ResponderSafetyService } from './responder-safety.service';

/** Mantener 3 s para que no se active en el bolsillo. */
const HOLD_MS = 3_000;

/**
 * «SOS» del voluntario (contrato 58): se mantiene apretado 3 segundos, con la cuenta y una vibración por segundo;
 * soltarlo antes no hace nada. Al cumplirse, la pantalla del SOS da 5 s para cancelar. También con el teclado
 * (mantener Enter o Espacio).
 */
@Component({
  selector: 'app-sos-button',
  imports: [ButtonComponent, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    <button
      app-button
      type="button"
      [variant]="$variant()"
      [size]="$size()"
      class="touch-none select-none"
      [attr.aria-label]="'SOS: mantén apretado 3 segundos para declarar un MAYDAY'"
      (pointerdown)="start($event)"
      (pointerup)="stop()"
      (pointerleave)="stop()"
      (pointercancel)="stop()"
      (contextmenu)="$event.preventDefault()"
      (keydown.enter)="key($event)"
      (keydown.space)="key($event)"
      (keyup.enter)="stop()"
      (keyup.space)="stop()">
      <app-icon name="siren" [size]="20" [strokeWidth]="2.4" />
      {{ $left() === null ? 'SOS' : 'Mantén ' + $left() + ' s' }}
    </button>
  `,
})
export class SosButtonComponent {
  readonly #safety = inject(ResponderSafetyService);
  readonly $variant = input<ButtonVariant>('destructive', { alias: 'variant' });
  readonly $size = input<'md' | 'lg' | 'xl'>('md', { alias: 'size' });

  /** Segundos que faltan mientras se mantiene; `null` suelto. */
  protected readonly $left = signal<number | null>(null);
  #timer: ReturnType<typeof setInterval> | null = null;
  #startedAt = 0;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.stop());
  }

  protected start(event: PointerEvent) {
    if (event.button !== 0) return;
    (event.target as HTMLElement).setPointerCapture?.(event.pointerId);
    this.#begin();
  }

  protected key(event: Event) {
    event.preventDefault();
    if ((event as KeyboardEvent).repeat || this.#timer) return;
    this.#begin();
  }

  protected stop() {
    if (this.#timer) clearInterval(this.#timer);
    this.#timer = null;
    this.$left.set(null);
  }

  #begin() {
    this.stop();
    this.#startedAt = Date.now();
    this.$left.set(HOLD_MS / 1000);
    void buzz();
    this.#timer = setInterval(() => {
      const elapsed = Date.now() - this.#startedAt;
      if (elapsed >= HOLD_MS) {
        this.stop();
        void buzz(ImpactStyle.Heavy);
        this.#safety.armSos();
        return;
      }
      const left = Math.ceil((HOLD_MS - elapsed) / 1000);
      if (left !== this.$left()) void buzz();
      this.$left.set(left);
    }, 100);
  }
}

async function buzz(style = ImpactStyle.Medium) {
  try {
    await Haptics.impact({ style });
  } catch {
    // Sin vibración (navegador de escritorio).
  }
}
