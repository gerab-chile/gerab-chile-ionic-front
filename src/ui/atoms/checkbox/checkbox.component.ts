import { ChangeDetectionStrategy, Component, input, model } from '@angular/core';
import { IconComponent } from '../icon';

/** Casilla con su texto (el texto va como contenido). Checkbox nativo: teclado y lector de pantalla incluidos. */
@Component({
  selector: 'app-checkbox',
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'inline-flex' },
  template: `
    <label class="text-body flex min-h-touch cursor-pointer items-center gap-3 has-disabled:cursor-not-allowed has-disabled:opacity-40">
      <input type="checkbox" class="peer sr-only" [checked]="$checked()" [disabled]="$disabled()" (change)="$checked.set($any($event.target).checked)" />
      <span
        class="border-muted-foreground peer-checked:border-foreground peer-checked:bg-foreground text-background peer-focus-visible:outline-foreground flex size-5.5 shrink-0 items-center justify-center rounded-md border-2 peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2"
        aria-hidden="true">
        @if ($checked()) {
          <app-icon name="check" [size]="15" [strokeWidth]="3" />
        }
      </span>
      <span><ng-content /></span>
    </label>
  `,
})
export class CheckboxComponent {
  readonly $checked = model<boolean>(false, { alias: 'checked' });
  readonly $disabled = input<boolean>(false, { alias: 'disabled' });
}
