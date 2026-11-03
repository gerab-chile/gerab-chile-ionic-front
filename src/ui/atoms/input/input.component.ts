import { booleanAttribute, ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { cx } from 'src/app/shared/utils/classnames';

/**
 * Campo de texto de la marca, aplicado sobre el elemento nativo:
 * <input app-input mono inputmode="numeric" /> · <textarea app-input></textarea>.
 * El estado de error lo pone `app-field` (o `invalid`); el borde de foco es carbón de 2 px.
 */
@Component({
  selector: 'input[app-input], textarea[app-input]',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class]': '$classes()', '[attr.aria-invalid]': '$invalid() || null' },
  template: ``,
})
export class InputComponent {
  /** RUT, kilometraje, números: IBM Plex Mono. */
  readonly $mono = input(false, { alias: 'mono', transform: booleanAttribute });
  readonly $invalid = input(false, { alias: 'invalid', transform: booleanAttribute });

  protected readonly $classes = computed(() =>
    cx(
      'rounded-field bg-card text-card-foreground block min-h-14 w-full border border-field-border px-4 text-body-lg',
      'placeholder:text-inactive focus:border-foreground focus:ring-1 focus:ring-foreground focus:outline-none',
      'disabled:bg-muted disabled:text-muted-foreground',
      'aria-invalid:border-destructive aria-invalid:ring-1 aria-invalid:ring-destructive',
      this.$mono() ? 'font-mono tracking-wide' : '',
    ),
  );
}
