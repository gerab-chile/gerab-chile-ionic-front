import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { cx } from 'src/app/shared/utils/classnames';
import { IconComponent } from '../icon/icon.component';
import { TACTICAL_SHAPES, TacticalSymbol } from './tactical-shapes';

const FILLS: Record<string, string> = {
  accent: 'bg-accent',
  warning: 'bg-warning',
  card: 'bg-card',
  success: 'bg-success',
  info: 'bg-info',
  foreground: 'bg-foreground',
  inactive: 'bg-inactive',
};
const INKS: Record<string, string> = { background: 'text-background', accent: 'text-accent', foreground: 'text-foreground' };
const BORDERS: Record<string, string> = { accent: 'border-accent', foreground: 'border-foreground' };

/**
 * Placa de una marca del mapa táctico (contrato 32): la misma que en el mapa. Acompáñala siempre del texto del tipo.
 */
@Component({
  selector: 'app-tactical-mark',
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'aria-hidden': 'true', '[class]': '$classes()' },
  template: `<app-icon [name]="$shape().icon" [size]="$iconSize()" [strokeWidth]="2.2" />`,
})
export class TacticalMarkComponent {
  readonly $symbol = input.required<TacticalSymbol>({ alias: 'symbol' });
  /** Lado de la placa: 24 a 44 px. */
  readonly $size = input<'sm' | 'md' | 'lg'>('md', { alias: 'size' });

  protected readonly $shape = computed(() => TACTICAL_SHAPES[this.$symbol()]);
  protected readonly $iconSize = computed(() => ({ sm: 16, md: 20, lg: 26 })[this.$size()]);
  protected readonly $classes = computed(() => {
    const shape = this.$shape();
    return cx(
      'inline-flex shrink-0 items-center justify-center rounded-lg border-2',
      { sm: 'size-6', md: 'size-8', lg: 'size-11' }[this.$size()],
      FILLS[shape.fill],
      INKS[shape.ink],
      shape.dashed ? cx('border-dashed', BORDERS[shape.ink]) : 'border-card',
    );
  });
}
