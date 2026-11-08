import { booleanAttribute, ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { cx } from 'src/app/shared/utils/classnames';

export type ButtonVariant = 'primary' | 'alarm' | 'success' | 'tonal' | 'outline' | 'text' | 'inverse' | 'outline-inverse' | 'destructive';
export type ButtonSize = 'md' | 'lg' | 'xl';

const VARIANTS: Record<ButtonVariant, string> = {
  primary: 'bg-primary text-primary-foreground active:brightness-90',
  // Acción irreversible (eliminar). En modo noche usa el rojo claro del token.
  destructive: 'bg-destructive text-destructive-foreground active:brightness-90',
  alarm: 'bg-alarm text-alarm-foreground active:brightness-95',
  // Confirmar un estado positivo (reportar 0-9 disponible, celular *-05).
  success: 'bg-success text-background active:brightness-90',
  tonal: 'bg-muted text-foreground border border-border active:brightness-95',
  outline: 'border-2 border-foreground text-foreground active:bg-muted',
  text: 'text-accent active:bg-primary-muted',
  // Sobre fondo rojo (bienvenida, alarma a pantalla completa).
  inverse: 'bg-card text-card-foreground active:brightness-95',
  'outline-inverse': 'border-2 border-primary-foreground text-primary-foreground active:bg-primary-muted-foreground',
};

const SIZES: Record<ButtonSize, string> = {
  md: 'min-h-touch px-4.5 text-body',
  lg: 'min-h-14 px-5 text-body-lg',
  xl: 'min-h-17 px-6 text-body-lg uppercase',
};

/**
 * Botón de la marca. Se aplica como atributo para conservar la accesibilidad del elemento nativo:
 * <button app-button variant="alarm">Voy en camino</button> · <a app-button routerLink="…">.
 * Los íconos van como contenido (<app-icon name="check" />).
 */
@Component({
  selector: 'button[app-button], a[app-button]',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class]': '$classes()',
    '[attr.aria-busy]': '$loading() || null',
    '[attr.disabled]': '$loading() || $disabled() ? "" : null',
    '[attr.aria-disabled]': '$disabled() || null',
  },
  template: `
    @if ($loading()) {
      <span class="size-5 animate-spin rounded-full border-2 border-current border-r-transparent" aria-hidden="true"></span>
      <span class="sr-only">Cargando</span>
    } @else {
      <ng-content />
    }
  `,
})
export class ButtonComponent {
  readonly $variant = input<ButtonVariant>('primary', { alias: 'variant' });
  readonly $size = input<ButtonSize>('md', { alias: 'size' });
  readonly $full = input(false, { alias: 'full', transform: booleanAttribute });
  readonly $loading = input(false, { alias: 'loading', transform: booleanAttribute });
  readonly $disabled = input(false, { alias: 'disabled', transform: booleanAttribute });

  protected readonly $classes = computed(() =>
    cx(
      'rounded-button inline-flex select-none items-center justify-center gap-2 font-bold whitespace-nowrap transition',
      'focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-foreground',
      'disabled:pointer-events-none disabled:opacity-40 aria-disabled:pointer-events-none aria-disabled:opacity-40',
      VARIANTS[this.$variant()],
      SIZES[this.$size()],
      this.$full() ? 'w-full' : '',
    ),
  );
}
