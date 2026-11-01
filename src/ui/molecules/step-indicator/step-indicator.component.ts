import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/** Puntos de avance + «N de M» (puesta en marcha). */
@Component({
  selector: 'app-step-indicator',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex items-center gap-1.5', role: 'img', '[attr.aria-label]': "'Paso ' + $step() + ' de ' + $total()" },
  template: `
    @for (i of $steps(); track i) {
      <span class="h-1.5 rounded-full transition-all" [class]="i === $step() ? 'bg-primary w-6.5' : i < $step() ? 'bg-primary w-1.5' : 'bg-field-border w-1.5'"></span>
    }
  `,
})
export class StepIndicatorComponent {
  readonly $step = input.required<number>({ alias: 'step' });
  readonly $total = input<number>(3, { alias: 'total' });

  protected readonly $steps = computed(() => Array.from({ length: this.$total() }, (_, i) => i + 1));
}
