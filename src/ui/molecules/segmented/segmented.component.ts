import { ChangeDetectionStrategy, Component, input, model } from '@angular/core';
import { IconComponent } from '../../atoms';

export type SegmentedTone = 'neutral' | 'success';
export type SegmentedOption<T extends string = string> = Readonly<{ value: T; label: string; tone?: SegmentedTone }>;

/**
 * Elegir entre 2 a 4 opciones (0-9 / 0-8, modo de despacho, combustible).
 * iOS: control segmentado con la opción elegida en blanco. Android y web: botones segmentados con check.
 */
@Component({
  selector: 'app-segmented',
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    role: 'radiogroup',
    '[attr.aria-label]': '$label()',
    class:
      'flex shrink-0 overflow-hidden rounded-full border border-muted-foreground ios:rounded-lg ios:border-0 ios:bg-muted ios:p-0.5',
  },
  template: `
    @for (option of $options(); track option.value; let first = $first) {
      <button
        type="button"
        role="radio"
        [attr.aria-checked]="option.value === $value()"
        class="text-body flex min-h-11 flex-1 items-center justify-center gap-1.5 px-2 ios:min-h-10 ios:rounded-md"
        [class]="classes(option, first)"
        (click)="$value.set(option.value)">
        @if (option.value === $value()) {
          <app-icon class="ios:hidden" name="check" [size]="18" [strokeWidth]="2.2" />
        }
        {{ option.label }}
      </button>
    }
  `,
})
export class SegmentedComponent<T extends string = string> {
  readonly $options = input.required<SegmentedOption<T>[]>({ alias: 'options' });
  readonly $value = model.required<T>({ alias: 'value' });
  readonly $label = input.required<string>({ alias: 'label' });

  protected classes(option: SegmentedOption<T>, first: boolean): string {
    const selected = option.value === this.$value();
    const divider = first ? '' : 'border-l border-muted-foreground ios:border-0';
    if (!selected) return `${divider} text-muted-foreground`;
    const tone = option.tone === 'success' ? 'bg-success-muted text-success-muted-foreground' : 'bg-primary-muted text-primary-muted-foreground';
    return `${divider} font-bold ${tone} ios:bg-card ios:text-foreground ios:shadow-sm`;
  }
}
