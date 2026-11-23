import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { AED_HEART, AED_SHAPES, AedMarkState } from './aed-shapes';

const FILLS: Record<string, string> = { success: 'fill-success', card: 'fill-card', inactive: 'fill-inactive' };
const INK_FILLS: Record<string, string> = { card: 'fill-card', 'muted-foreground': 'fill-muted-foreground' };
const STROKES: Record<string, string> = { card: 'stroke-card', 'muted-foreground': 'stroke-muted-foreground' };

/**
 * Marca de un desfibrilador (contrato 31): un corazón, relleno si se puede usar, vacío si está cerrado ahora y gris
 * tachado si está fuera de servicio; la misma que en el mapa. Acompáñala siempre del texto.
 */
@Component({
  selector: 'app-aed-mark',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'inline-flex shrink-0', 'aria-hidden': 'true' },
  template: `
    <svg viewBox="0 0 24 24" [attr.width]="$size()" [attr.height]="$size()">
      <path [attr.d]="heart" [class]="$fill() + ' ' + $outline()" stroke-width="2" stroke-linejoin="round" />
      @if ($shape().solid) {
        <path [attr.d]="$shape().inner" [class]="$inkFill()" stroke="none" />
      } @else {
        <path [attr.d]="$shape().inner" fill="none" [class]="$ink()" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" />
      }
    </svg>
  `,
})
export class AedMarkComponent {
  readonly $state = input.required<AedMarkState>({ alias: 'state' });
  readonly $size = input<number>(20, { alias: 'size' });

  protected readonly heart = AED_HEART;
  protected readonly $shape = computed(() => AED_SHAPES[this.$state()]);
  protected readonly $fill = computed(() => FILLS[this.$shape().fill]);
  protected readonly $outline = computed(() => STROKES[this.$shape().outline]);
  protected readonly $ink = computed(() => STROKES[this.$shape().ink]);
  protected readonly $inkFill = computed(() => INK_FILLS[this.$shape().ink]);
}
