import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { IconComponent } from '../icon';

/**
 * Interruptor con la forma de cada plataforma: verde en iOS; rojo con check en Android y web.
 * Es un checkbox nativo con role="switch" (teclado y lector de pantalla incluidos).
 */
@Component({
  selector: 'app-toggle',
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'inline-flex shrink-0' },
  template: `
    <label class="relative inline-flex cursor-pointer items-center has-disabled:cursor-not-allowed has-disabled:opacity-40">
      <input
        type="checkbox"
        role="switch"
        class="peer sr-only"
        [checked]="$checked()"
        [disabled]="$disabled()"
        [attr.aria-label]="$ariaLabel()"
        (change)="onChange($event)" />
      <span
        class="peer-focus-visible:outline-foreground relative block h-8 w-13 rounded-full border-2 border-muted-foreground bg-muted transition-colors peer-checked:border-primary peer-checked:bg-primary peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 ios:h-7.75 ios:w-12.75 ios:border-0 ios:bg-field-border ios:peer-checked:bg-success"></span>
      <!-- Perilla -->
      <span
        class="bg-muted-foreground text-primary pointer-events-none absolute top-1.5 left-1.5 flex size-4 items-center justify-center rounded-full transition-all peer-checked:top-1 peer-checked:left-6 peer-checked:size-6 peer-checked:bg-primary-foreground ios:top-0.5 ios:left-0.5 ios:size-6.75 ios:bg-card ios:shadow-sm ios:peer-checked:top-0.5 ios:peer-checked:left-5.5 ios:peer-checked:size-6.75 ios:peer-checked:bg-card">
        @if ($checked()) {
          <app-icon class="ios:hidden" name="check" [size]="14" [strokeWidth]="2.6" />
        }
      </span>
    </label>
  `,
})
export class ToggleComponent {
  readonly $checked = input<boolean>(false, { alias: 'checked' });
  readonly $disabled = input<boolean>(false, { alias: 'disabled' });
  /** Nombre accesible cuando no hay un texto visible asociado. */
  readonly $ariaLabel = input<string | null>(null, { alias: 'ariaLabel' });

  readonly $changed = output<boolean>({ alias: 'changed' });

  onChange(event: Event) {
    this.$changed.emit((event.target as HTMLInputElement).checked);
  }
}
