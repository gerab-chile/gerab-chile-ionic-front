import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { IconButtonComponent } from '../icon-button';
import { FullscreenDirective } from './fullscreen.directive';

/**
 * El ícono «Ver mapa en pantalla completa» / «Salir de pantalla completa» del bloque `appFullscreen` que lo contiene
 * (el mapa, o el mapa con sus controles). Va arriba a la derecha, bajo los botones de zoom del mapa; no se imprime.
 */
@Component({
  selector: 'app-fullscreen-toggle',
  imports: [IconButtonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'absolute top-20 right-2.5 print:hidden' },
  template: `
    <button
      app-icon-button
      type="button"
      class="shadow"
      [icon]="full.$active() ? 'minimize-2' : 'maximize-2'"
      [label]="full.$active() ? 'Salir de pantalla completa' : 'Ver mapa en pantalla completa'"
      [title]="full.$active() ? 'Salir de pantalla completa' : 'Ver mapa en pantalla completa'"
      [attr.aria-pressed]="full.$active()"
      (click)="full.toggle()"></button>
  `,
})
export class FullscreenToggleComponent {
  protected readonly full = inject(FullscreenDirective);
}
