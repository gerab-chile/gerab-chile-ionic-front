import { booleanAttribute, ChangeDetectionStrategy, Component, input } from '@angular/core';
import { LucideDynamicIcon } from '@lucide/angular';

/**
 * Ícono de trazo (Lucide). Decorativo por defecto (aria-hidden); si comunica algo por sí solo, pasa `label`.
 * El color sale de `currentColor`: se pinta con clases de texto del contenedor (text-accent, text-success…).
 */
@Component({
  selector: 'app-icon',
  imports: [LucideDynamicIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'inline-flex shrink-0' },
  template: `
    <svg
      [lucideIcon]="$name()"
      [size]="$size()"
      [strokeWidth]="$strokeWidth()"
      [title]="$label()"
      [class.fill-current]="$filled()"></svg>
  `,
})
export class IconComponent {
  /** Nombre del ícono en kebab-case (registrado en icons.ts). */
  readonly $name = input.required<string>({ alias: 'name' });
  /** 16 a 36 px. */
  readonly $size = input<number>(24, { alias: 'size' });
  readonly $strokeWidth = input<number>(1.8, { alias: 'strokeWidth' });
  /** Relleno (pestaña activa de la barra inferior). */
  readonly $filled = input(false, { alias: 'filled', transform: booleanAttribute });
  readonly $label = input<string | null>(null, { alias: 'label' });
}
