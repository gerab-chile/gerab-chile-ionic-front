import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

export type StatTone = 'default' | 'success' | 'info' | 'warning' | 'accent';

const TONES: Record<StatTone, string> = {
  default: 'text-foreground',
  success: 'text-success',
  info: 'text-info',
  warning: 'text-warning',
  accent: 'text-accent',
};

/** Cifra en mono + etiqueta (mi compañía, hoja de vida). */
@Component({
  selector: 'app-stat',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'bg-background flex flex-col gap-0.5 rounded-xl p-2.5' },
  template: `
    <span class="text-card-title font-mono" [class]="$toneClass()">{{ $value() }}</span>
    <span class="text-micro text-muted-foreground"><ng-content /></span>
  `,
})
export class StatComponent {
  readonly $value = input.required<string | number>({ alias: 'value' });
  readonly $tone = input<StatTone>('default', { alias: 'tone' });

  protected readonly $toneClass = computed(() => TONES[this.$tone()]);
}
