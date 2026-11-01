import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { cx } from 'src/app/shared/utils/ckassnames';

export type CodeSize = 's' | 'm' | 'l' | 'xl';
export type CodeTone = 'default' | 'success' | 'warning' | 'info' | 'accent' | 'muted';

const SIZES: Record<CodeSize, string> = {
  s: 'text-caption',
  m: 'text-body',
  l: 'text-card-title',
  xl: 'text-status-code',
};

const TONES: Record<CodeTone, string> = {
  default: '',
  success: 'text-success',
  warning: 'text-warning',
  info: 'text-info',
  accent: 'text-accent',
  muted: 'text-muted-foreground',
};

/** Clave radial, carro o número de parte en IBM Plex Mono, sin cortes: 0-9, 10-0, B-2. */
@Component({
  selector: 'app-code',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class]': '$classes()' },
  template: `<ng-content />`,
})
export class CodeComponent {
  readonly $size = input<CodeSize>('m', { alias: 'size' });
  readonly $tone = input<CodeTone>('default', { alias: 'tone' });

  protected readonly $classes = computed(() => cx('font-mono whitespace-nowrap', SIZES[this.$size()], TONES[this.$tone()]));
}
