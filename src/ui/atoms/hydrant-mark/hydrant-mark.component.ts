import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { HYDRANT_SHAPES, HydrantMarkStatus } from './hydrant-shapes';

const FILLS: Record<string, string> = { success: 'fill-success', warning: 'fill-warning', accent: 'fill-accent', inactive: 'fill-inactive', card: 'fill-card' };

/**
 * Marca de un grifo según su disponibilidad (contrato 20): una forma por estado, la misma que en el mapa. Acompáñala
 * siempre del texto del estado.
 */
@Component({
  selector: 'app-hydrant-mark',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'inline-flex shrink-0', 'aria-hidden': 'true' },
  template: `
    <svg viewBox="0 0 24 24" [attr.width]="$size()" [attr.height]="$size()">
      @for (d of $shape().paths; track d) {
        <path [attr.d]="d" [class]="$fill()" [class.stroke-card]="!$shape().ring" [class.stroke-muted-foreground]="$shape().ring" [attr.stroke-width]="$shape().ring ? 3.5 : 2" stroke-linejoin="round" />
      }
      @if ($shape().inner; as inner) {
        <path [attr.d]="inner" class="stroke-card" stroke-width="2.5" stroke-linecap="round" />
      }
    </svg>
  `,
})
export class HydrantMarkComponent {
  readonly $status = input.required<HydrantMarkStatus>({ alias: 'status' });
  readonly $size = input<number>(20, { alias: 'size' });

  protected readonly $shape = computed(() => HYDRANT_SHAPES[this.$status()]);
  protected readonly $fill = computed(() => FILLS[this.$shape().fill]);
}
