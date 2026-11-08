import { booleanAttribute, ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { cx } from 'src/app/shared/utils/classnames';
import { IconComponent } from '../icon';

/**
 * Chip seleccionable de un toque (hechos clave de la nueva emergencia, filtros). Se aplica sobre el botón nativo:
 * <button app-choice-chip [selected]="…" (click)="…">Humo visible</button>. Marcado: claro sobre carbón y con check,
 * así el estado no va solo por color; `aria-pressed` lo anuncia al lector de pantalla.
 */
@Component({
  selector: 'button[app-choice-chip]',
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { type: 'button', '[attr.aria-pressed]': '$selected()', '[class]': '$classes()' },
  template: `
    @if ($selected()) {
      <app-icon name="check" [size]="16" [strokeWidth]="2.6" />
    }
    <ng-content />
  `,
})
export class ChoiceChipComponent {
  readonly $selected = input(false, { alias: 'selected', transform: booleanAttribute });

  protected readonly $classes = computed(() =>
    cx(
      'text-body min-h-touch inline-flex select-none items-center gap-1.5 rounded-full border px-3.5 whitespace-nowrap transition',
      'focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-foreground disabled:opacity-40',
      this.$selected() ? 'border-foreground bg-foreground text-background font-bold' : 'border-border text-foreground active:bg-muted',
    ),
  );
}
