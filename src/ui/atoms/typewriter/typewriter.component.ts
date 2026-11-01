import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, input, signal } from '@angular/core';

/**
 * Texto que se escribe letra a letra, como un mensaje que entra a la central, con cursor que parpadea.
 * El lector de pantalla recibe el texto completo de una vez; cada letra aparece en su lugar definitivo (sin saltos).
 * Con «reducir movimiento» el texto aparece completo.
 */
@Component({
  selector: 'app-typewriter',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <span class="sr-only">{{ $text() }}</span>
    <!-- En una sola línea: un salto agregaría espacios. Lo pendiente queda invisible en su lugar (sin saltos ni recortes). -->
    <span aria-hidden="true">{{ $typed() }}@if ($caret()) {<span class="animate-caret -mr-0.5 inline-block h-4 w-0.5 bg-current align-middle"></span>}<span class="invisible">{{ $pending() }}</span></span>
  `,
})
export class TypewriterComponent {
  readonly $text = input.required<string>({ alias: 'text' });
  /** Espera antes de empezar (ms). */
  readonly $delay = input<number>(500, { alias: 'delay' });
  /** Tiempo por letra (ms). */
  readonly $speed = input<number>(28, { alias: 'speed' });

  private readonly count = signal(0);
  private readonly typing = signal(true);
  protected readonly $typed = computed(() => this.$text().slice(0, this.count()));
  protected readonly $pending = computed(() => this.$text().slice(this.count()));
  protected readonly $caret = computed(() => this.typing());

  constructor() {
    let timer: ReturnType<typeof setTimeout> | undefined;
    inject(DestroyRef).onDestroy(() => clearTimeout(timer));

    effect(() => {
      const text = this.$text();
      clearTimeout(timer);
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        this.count.set(text.length);
        this.typing.set(false);
        return;
      }
      this.count.set(0);
      this.typing.set(true);
      const tick = (): void => {
        const next = this.count() + 1;
        this.count.set(next);
        if (next >= text.length) {
          // El cursor queda un momento y se apaga.
          timer = setTimeout(() => this.typing.set(false), 1600);
          return;
        }
        // Pausa breve tras comas y puntos, como al dictar.
        const pause = /[,.]/.test(text[next - 1]) ? this.$speed() * 7 : this.$speed();
        timer = setTimeout(tick, pause);
      };
      timer = setTimeout(tick, this.$delay());
    });
  }
}
