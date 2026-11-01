import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

export type HeadingLevel = 'alarm-code' | 'alarm-title' | 'screen-title' | 'card-title';

const LEVELS: Record<HeadingLevel, string> = {
  'alarm-code': 'text-alarm-code',
  'alarm-title': 'text-alarm-title',
  'screen-title': 'text-screen-title',
  'card-title': 'text-card-title',
};

/**
 * Títulos en Big Shoulders Bold. Se aplica sobre el elemento semántico que corresponda:
 * <h1 app-heading level="screen-title">Ingresa con tu RUT</h1>
 */
@Component({
  selector: 'h1[app-heading], h2[app-heading], h3[app-heading], p[app-heading], span[app-heading]',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class]': '$classes()' },
  template: `<ng-content />`,
})
export class HeadingComponent {
  readonly $level = input<HeadingLevel>('screen-title', { alias: 'level' });

  protected readonly $classes = computed(() => `font-display font-bold text-balance ${LEVELS[this.$level()]}`);
}
