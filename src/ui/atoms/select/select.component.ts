import { booleanAttribute, ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { cx } from 'src/app/shared/utils/ckassnames';

/**
 * Lista desplegable de la marca sobre el <select> nativo (selector del sistema en iOS y Android):
 * <select app-select id="role" formControlName="roleId"><option …></select>
 */
@Component({
  selector: 'select[app-select]',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class]': '$classes()', '[attr.aria-invalid]': '$invalid() || null' },
  template: `<ng-content />`,
})
export class SelectComponent {
  readonly $invalid = input(false, { alias: 'invalid', transform: booleanAttribute });

  protected readonly $classes = computed(() =>
    cx(
      'rounded-field bg-card text-card-foreground block min-h-14 w-full border border-field-border py-0 pr-10 pl-4 text-body-lg',
      'focus:border-foreground focus:ring-1 focus:ring-foreground focus:outline-none',
      'disabled:bg-muted disabled:text-muted-foreground',
      'aria-invalid:border-destructive aria-invalid:ring-1 aria-invalid:ring-destructive',
    ),
  );
}
