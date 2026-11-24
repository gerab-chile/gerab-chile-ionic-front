import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

export type ProgressTone = 'primary' | 'alarm' | 'success' | 'info' | 'warning' | 'accent';

const TONES: Record<ProgressTone, string> = {
  primary: 'bg-primary',
  alarm: 'bg-alarm',
  success: 'bg-success',
  info: 'bg-info',
  warning: 'bg-warning',
  accent: 'bg-accent',
};

/** Barra de progreso. Sin `value` es indeterminada (carga). */
@Component({
  selector: 'app-progress-bar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'bg-muted relative block h-1.5 w-full overflow-hidden rounded-full',
    role: 'progressbar',
    'aria-valuemin': '0',
    'aria-valuemax': '100',
    '[attr.aria-valuenow]': '$value()',
    '[attr.aria-label]': '$label()',
  },
  template: `
    @if ($value() === null) {
      <span class="absolute inset-y-0 w-1/3 animate-progress rounded-full" [class]="$tone()"></span>
    } @else {
      <span class="block h-full rounded-full transition-all" [class]="$tone()" [style.width.%]="$value()"></span>
    }
  `,
})
export class ProgressBarComponent {
  /** 0 a 100. */
  readonly $value = input<number | null>(null, { alias: 'value' });
  readonly $color = input<ProgressTone>('primary', { alias: 'tone' });
  readonly $label = input<string | null>(null, { alias: 'label' });

  protected readonly $tone = computed(() => TONES[this.$color()]);
}
