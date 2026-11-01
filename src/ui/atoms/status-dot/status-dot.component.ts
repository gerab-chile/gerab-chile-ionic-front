import { booleanAttribute, ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { cx } from 'src/app/shared/utils/ckassnames';

export type StatusDotState = 'available' | 'en-route' | 'on-scene' | 'route' | 'inactive';

const STATES: Record<StatusDotState, string> = {
  available: 'bg-success',
  'en-route': 'bg-alarm',
  'on-scene': 'bg-accent',
  route: 'bg-info',
  inactive: 'bg-inactive',
};

/** Punto de estado para listas de carros y leyendas. Acompáñalo siempre de texto. */
@Component({
  selector: 'app-status-dot',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class]': '$classes()', 'aria-hidden': 'true' },
  template: ``,
})
export class StatusDotComponent {
  readonly $state = input<StatusDotState>('available', { alias: 'state' });
  /** Halo «en vivo». */
  readonly $live = input(false, { alias: 'live', transform: booleanAttribute });

  protected readonly $classes = computed(() =>
    cx('inline-block size-2 shrink-0 rounded-full', STATES[this.$state()], this.$live() ? 'ring-4 ring-current/30 animate-pulse' : ''),
  );
}
