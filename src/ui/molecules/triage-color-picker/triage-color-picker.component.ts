import { ChangeDetectionStrategy, Component, input, model } from '@angular/core';
import { IconComponent } from '../../atoms/icon';
import type { TriageTone } from '../../atoms/triage-chip';

export type TriageColorOption<T extends string = string> = Readonly<{ value: T; tone: Exclude<TriageTone, 'transported'>; label: string }>;

const TONE: Readonly<Record<Exclude<TriageTone, 'transported'>, string>> = {
  red: 'bg-triage-red text-triage-red-foreground',
  yellow: 'bg-triage-yellow text-triage-yellow-foreground',
  green: 'bg-triage-green text-triage-green-foreground',
  black: 'bg-triage-black text-triage-black-foreground',
};

/**
 * Elegir el color a mano (lámina VictimasTriage): los cuatro con su nombre, en una fila. El elegido lleva un check y un
 * borde grueso, no solo el color.
 */
@Component({
  selector: 'app-triage-color-picker',
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'grid grid-cols-4 gap-2', role: 'radiogroup', '[attr.aria-label]': '$label()' },
  template: `
    @for (option of $options(); track option.value) {
      <button
        type="button"
        role="radio"
        class="rounded-tile text-body flex min-h-14 items-center justify-center gap-1 border-2 px-1 font-bold"
        [class]="tone[option.tone] + (option.value === $value() ? ' border-foreground ring-foreground ring-2' : ' border-border')"
        [attr.aria-checked]="option.value === $value()"
        (click)="$value.set(option.value)">
        @if (option.value === $value()) {
          <app-icon name="check" [size]="16" [strokeWidth]="2.6" />
        }
        {{ option.label }}
      </button>
    }
  `,
})
export class TriageColorPickerComponent<T extends string = string> {
  readonly $options = input.required<readonly TriageColorOption<T>[]>({ alias: 'options' });
  readonly $value = model<T | null>(null, { alias: 'value' });
  readonly $label = input('Color', { alias: 'label' });
  protected readonly tone = TONE;
}
