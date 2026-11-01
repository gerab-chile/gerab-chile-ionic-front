import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { cx } from 'src/app/shared/utils/ckassnames';
import { IconComponent } from '../icon';

export type IconButtonVariant = 'tonal' | 'on-primary' | 'ghost';

const VARIANTS: Record<IconButtonVariant, string> = {
  tonal: 'bg-card text-foreground border border-border material:bg-muted material:border-0',
  'on-primary': 'bg-primary-muted-foreground text-primary-foreground',
  ghost: 'text-foreground active:bg-muted',
};

/**
 * Botón de solo ícono (campana, silenciar alarma, cámara). `label` es obligatorio: lo lee el lector de pantalla.
 * <button app-icon-button icon="bell" label="Notificaciones" [badge]="2"></button>
 */
@Component({
  selector: 'button[app-icon-button], a[app-icon-button]',
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class]': '$classes()', '[attr.aria-label]': '$label()' },
  template: `
    <app-icon [name]="$icon()" [size]="22" />
    @if ($badge()) {
      <span
        class="bg-primary text-primary-foreground text-micro border-card absolute top-1 right-1 flex h-4.5 min-w-4.5 items-center justify-center rounded-full border-2 px-1 font-bold"
        aria-hidden="true">
        {{ $badge() }}
      </span>
    }
  `,
})
export class IconButtonComponent {
  readonly $icon = input.required<string>({ alias: 'icon' });
  readonly $label = input.required<string>({ alias: 'label' });
  readonly $variant = input<IconButtonVariant>('tonal', { alias: 'variant' });
  readonly $badge = input<number | null>(null, { alias: 'badge' });

  protected readonly $classes = computed(() =>
    cx(
      'relative inline-flex size-touch shrink-0 items-center justify-center rounded-full transition',
      'focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-foreground disabled:opacity-40',
      VARIANTS[this.$variant()],
    ),
  );
}
