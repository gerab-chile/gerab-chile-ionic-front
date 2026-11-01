import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/**
 * Campo de formulario: etiqueta + control + ayuda o error.
 * <app-field label="RUT" for="rut" [error]="…"><input app-input id="rut" … /></app-field>
 * El control recibe `invalid` desde la página; aquí solo se muestra el mensaje.
 * [suffix]: ícono decorativo a la derecha · [fieldAction]: botón dentro del campo (deja espacio con pr-24 en el input).
 */
@Component({
  selector: 'app-field',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-1.5' },
  template: `
    <label class="text-body text-muted-foreground" [attr.for]="$for()">{{ $label() }}</label>
    <div class="relative flex items-center">
      <ng-content />
      <span class="pointer-events-none absolute right-4 flex"><ng-content select="[suffix]" /></span>
      <!-- Acción dentro del campo («Mostrar» contraseña). -->
      <span class="absolute right-2 flex empty:hidden"><ng-content select="[fieldAction]" /></span>
    </div>
    @if ($error()) {
      <span class="text-caption text-destructive" [id]="$for() + '-error'" role="alert">{{ $error() }}</span>
    } @else if ($hint()) {
      <span class="text-caption text-muted-foreground" [id]="$for() + '-hint'">{{ $hint() }}</span>
    }
  `,
})
export class FieldComponent {
  readonly $label = input.required<string>({ alias: 'label' });
  /** id del control, para asociar la etiqueta. */
  readonly $for = input.required<string>({ alias: 'for' });
  readonly $hint = input<string | null>(null, { alias: 'hint' });
  readonly $error = input<string | null>(null, { alias: 'error' });
}
