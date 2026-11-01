import { ChangeDetectionStrategy, Component } from '@angular/core';

/**
 * Botón de opción de la marca, aplicado sobre el input nativo: <input app-radio type="radio" formControlName="…" />.
 * Marcado: aro rojo con centro claro. Anula el anillo azul de @tailwindcss/forms; el foco de teclado es un contorno carbón.
 */
@Component({
  selector: 'input[app-radio]',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class:
      'border-field-border bg-card checked:border-primary size-6 shrink-0 cursor-pointer appearance-none rounded-full border-2 checked:border-8 checked:bg-card checked:bg-none focus:ring-0 focus:ring-offset-0 focus-visible:outline-foreground outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid',
  },
  template: ``,
})
export class RadioComponent {}
