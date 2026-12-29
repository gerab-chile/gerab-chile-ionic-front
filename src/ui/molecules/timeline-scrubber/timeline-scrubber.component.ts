import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

/** Una marca de la barra: un hito en su momento. `alarm` lo pinta en rojo (acento), y su `label` lo nombra (no solo el color). */
export type TimelineMark = Readonly<{ at: number; label: string; alarm?: boolean }>;

/**
 * La barra de tiempo de una repetición (T-155): un control deslizante nativo (teclado y lector de pantalla gratis) con
 * lo recorrido en color y las marcas de los hitos encima. `min`, `max` y `value` en milisegundos.
 *
 * <app-timeline-scrubber label="Momento de la emergencia" [min]="from" [max]="to" [value]="t" [marks]="marks" [valueText]="'03:33'" (valueChange)="seek($event)" />
 */
@Component({
  selector: 'app-timeline-scrubber',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'relative block h-11 w-full' },
  template: `
    <div class="bg-muted pointer-events-none absolute inset-x-0 top-1/2 h-2.5 -translate-y-1/2 rounded-full" aria-hidden="true">
      <div class="bg-primary absolute inset-y-0 left-0 rounded-full" [style.width.%]="$percent()"></div>
      @for (mark of $positioned(); track mark.at) {
        <span class="absolute -top-1 h-4.5 w-1 -translate-x-1/2 rounded-sm" [class]="mark.alarm ? 'bg-accent' : 'bg-foreground'" [style.left.%]="mark.left" [title]="mark.label"></span>
      }
    </div>
    <input
      type="range"
      class="timeline-scrubber absolute inset-0 h-full w-full cursor-pointer appearance-none bg-transparent"
      [attr.aria-label]="$label()"
      [attr.aria-valuetext]="$valueText()"
      [min]="$min()"
      [max]="$max()"
      [step]="$step()"
      [value]="$value()"
      (input)="valueChange.emit(+$any($event.target).value)" />
  `,
  styles: `
    .timeline-scrubber::-webkit-slider-thumb {
      appearance: none;
      width: 1.5rem;
      height: 1.5rem;
      border-radius: 9999px;
      background: var(--color-primary);
      border: 3px solid var(--color-background);
      box-shadow: 0 0 0 1px var(--color-border);
    }
    .timeline-scrubber::-moz-range-thumb {
      width: 1.5rem;
      height: 1.5rem;
      border-radius: 9999px;
      background: var(--color-primary);
      border: 3px solid var(--color-background);
    }
    .timeline-scrubber:focus-visible {
      outline: 2px solid var(--color-foreground);
      outline-offset: 2px;
      border-radius: 9999px;
    }
  `,
})
export class TimelineScrubberComponent {
  readonly $label = input.required<string>({ alias: 'label' });
  readonly $min = input.required<number>({ alias: 'min' });
  readonly $max = input.required<number>({ alias: 'max' });
  readonly $value = input.required<number>({ alias: 'value' });
  /** Lo que lee el lector de pantalla: la hora, no los milisegundos. */
  readonly $valueText = input<string>('', { alias: 'valueText' });
  readonly $step = input(1000, { alias: 'step' });
  readonly $marks = input<readonly TimelineMark[]>([], { alias: 'marks' });
  readonly valueChange = output<number>();

  readonly #span = computed(() => Math.max(1, this.$max() - this.$min()));
  protected readonly $percent = computed(() => Math.min(100, Math.max(0, ((this.$value() - this.$min()) / this.#span()) * 100)));
  protected readonly $positioned = computed(() => this.$marks().map((mark) => ({ ...mark, left: Math.min(100, Math.max(0, ((mark.at - this.$min()) / this.#span()) * 100)) })));
}
