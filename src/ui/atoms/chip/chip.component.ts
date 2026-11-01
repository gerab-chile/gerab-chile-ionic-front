import { booleanAttribute, ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { cx } from 'src/app/shared/utils/ckassnames';

export type ChipVariant = 'neutral' | 'success' | 'warning' | 'info' | 'critical' | 'on-primary';

const VARIANTS: Record<ChipVariant, string> = {
  neutral: 'bg-muted text-foreground',
  success: 'bg-success-muted text-success-muted-foreground',
  warning: 'bg-warning-muted text-warning',
  info: 'bg-info-muted text-info',
  critical: 'bg-primary-muted text-primary-muted-foreground',
  'on-primary': 'bg-primary-muted-foreground text-primary-foreground',
};

const DOTS: Record<ChipVariant, string> = {
  neutral: 'bg-inactive',
  success: 'bg-success',
  warning: 'bg-warning',
  info: 'bg-info',
  critical: 'bg-accent',
  'on-primary': 'bg-alarm',
};

/** Etiqueta de estado (carros, hechos clave, avisos, filtros). El estado nunca va solo por color: siempre hay texto. */
@Component({
  selector: 'app-chip',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class]': '$classes()' },
  template: `
    @if ($dot()) {
      <span class="size-2 shrink-0 rounded-full" [class]="$dotClass()" aria-hidden="true"></span>
    }
    <ng-content />
  `,
})
export class ChipComponent {
  readonly $variant = input<ChipVariant>('neutral', { alias: 'variant' });
  readonly $dot = input(false, { alias: 'dot', transform: booleanAttribute });
  /** Claves y carros (B-2, Q-2) en IBM Plex Mono. */
  readonly $mono = input(false, { alias: 'mono', transform: booleanAttribute });

  protected readonly $dotClass = computed(() => DOTS[this.$variant()]);
  protected readonly $classes = computed(() =>
    cx(
      'text-caption inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 whitespace-nowrap',
      this.$mono() ? 'font-mono font-bold' : 'font-bold',
      VARIANTS[this.$variant()],
    ),
  );
}
