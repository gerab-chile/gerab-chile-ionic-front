import { booleanAttribute, ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

export type BrandVariant =
  | 'simbolo-color'
  | 'simbolo-blanco'
  | 'simbolo-negro'
  | 'tablero-claro'
  | 'tablero-oscuro'
  | 'tablero-blanco'
  | 'tablero-negro'
  | 'vertical-color'
  | 'vertical-negativo'
  | 'vertical-blanco'
  | 'vertical-negro'
  | 'horizontal-color'
  | 'horizontal-negativo'
  | 'horizontal-blanco'
  | 'horizontal-negro'
  | 'icono-rojo'
  | 'icono-carbon';

const ALT: Record<string, string> = {
  simbolo: 'GERAB',
  tablero: 'GERAB · Siempre 0-9',
  vertical: 'GERAB · Siempre 0-9',
  horizontal: 'GERAB',
  icono: 'GERAB',
};

/**
 * Logo de GERAB con los archivos originales de la marca (src/assets/brand). Nunca se redibuja.
 * Qué variante va en cada lugar y tamaños mínimos: docs/diseno/marca.md.
 * El tamaño lo fija quien lo usa con `height` (símbolo, tablero, horizontal, ícono) o `width` (vertical).
 */
@Component({
  selector: 'app-brand',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'inline-flex shrink-0' },
  template: `
    <img
      [src]="$src()"
      [alt]="$decorative() ? '' : $alt()"
      [style.height.px]="$height()"
      [style.width.px]="$width()"
      class="block h-auto w-auto max-w-none select-none"
      draggable="false" />
  `,
})
export class BrandComponent {
  readonly $variant = input<BrandVariant>('simbolo-color', { alias: 'variant' });
  readonly $height = input<number | null>(null, { alias: 'height' });
  readonly $width = input<number | null>(null, { alias: 'width' });
  /** true cuando hay un texto visible al lado que ya nombra a GERAB. */
  readonly $decorative = input(false, { alias: 'decorative', transform: booleanAttribute });

  protected readonly $src = computed(() => `assets/brand/gerab-${this.$variant()}.svg`);
  protected readonly $alt = computed(() => ALT[this.$variant().split('-')[0]]);
}
