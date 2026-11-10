import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { SkeletonSize, SkeletonSizeClass } from './enums';

export type SkeletonShape = 'field' | 'pill' | 'card' | 'tile';

const SHAPES: Record<SkeletonShape, string> = {
  field: 'rounded-field',
  pill: 'rounded-full',
  card: 'rounded-card',
  tile: 'rounded-tile',
};

/**
 * Bloque gris que late mientras carga (sin latido con «reducir movimiento»). El ancho lo da la clase del host
 * (`class="w-1/2"`); el alto, `size` (`text` es una línea de texto). Las piezas de `molecules/skeletons` lo combinan con
 * la forma de cada vista.
 */
@Component({
  selector: 'app-skeleton',
  template: `<div [class]="'bg-muted animate-pulse motion-reduce:animate-none ' + $shapeClass() + ' ' + $sizeClass()"></div>`,
  host: { class: 'block min-w-0', 'aria-hidden': 'true' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SkeletonComponent {
  readonly $size = input<SkeletonSize>(SkeletonSize.XS, {
    alias: 'size',
  });
  readonly $shape = input<SkeletonShape>('field', { alias: 'shape' });

  protected readonly $sizeClass = computed<SkeletonSizeClass>(() => SkeletonSizeClass[this.$size()]);
  protected readonly $shapeClass = computed(() => SHAPES[this.$shape()]);
}
