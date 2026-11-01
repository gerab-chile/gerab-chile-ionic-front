import { ChangeDetectionStrategy, Component, input, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { InputComponent } from '../../atoms';
import { FieldComponent } from '../field';

let nextId = 0;

/** Campo de contraseña con «Mostrar / Ocultar» (escritorio-01: «Ingresa a la central»). */
@Component({
  selector: 'app-password-field',
  imports: [ReactiveFormsModule, FieldComponent, InputComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <app-field [label]="$label()" [for]="$id()" [error]="$error()" [hint]="$hint()">
      <input
        app-input
        class="pr-24"
        [id]="$id()"
        [type]="$visible() ? 'text' : 'password'"
        [formControl]="$control()"
        [attr.autocomplete]="$autocomplete()"
        [invalid]="!!$error()" />
      <button
        fieldAction
        type="button"
        class="text-body text-accent min-h-touch rounded-field px-3 font-bold"
        [attr.aria-pressed]="$visible()"
        [attr.aria-controls]="$id()"
        (click)="$visible.update((visible) => !visible)">
        {{ $visible() ? 'Ocultar' : 'Mostrar' }}
      </button>
    </app-field>
  `,
})
export class PasswordFieldComponent {
  readonly $control = input.required<FormControl<string>>({ alias: 'control' });
  readonly $label = input<string>('Contraseña', { alias: 'label' });
  /** Único en el documento: Ionic mantiene en el DOM las páginas anteriores (ocultas). */
  readonly $id = input<string>(`password-${++nextId}`, { alias: 'inputId' });
  readonly $autocomplete = input<'current-password' | 'new-password'>('current-password', { alias: 'autocomplete' });
  readonly $error = input<string | null>(null, { alias: 'error' });
  readonly $hint = input<string | null>(null, { alias: 'hint' });

  protected readonly $visible = signal(false);
}
