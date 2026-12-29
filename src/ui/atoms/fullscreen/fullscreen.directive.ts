import { Directive, signal } from '@angular/core';

/**
 * Pantalla completa para un bloque (el mapa del tablero, el de las víctimas): con `active`, el bloque cubre toda la
 * pantalla con fondo propio, sin bordes ni esquinas, hasta que se cierra con el mismo botón o con Escape. Las hojas
 * (`app-form-sheet`) siguen abriéndose encima. El botón lo pone quien lo usa:
 * <section appFullscreen #full="appFullscreen"> … <button app-icon-button [icon]="full.$active() ? 'minimize-2' : 'maximize-2'" (click)="full.toggle()"> </section>
 */
@Directive({
  selector: '[appFullscreen]',
  exportAs: 'appFullscreen',
  host: {
    '[class.fixed!]': '$active()',
    '[class.inset-0!]': '$active()',
    '[class.z-50]': '$active()',
    '[class.h-auto!]': '$active()',
    '[class.min-h-0!]': '$active()',
    '[class.rounded-none!]': '$active()',
    '[class.border-0!]': '$active()',
    '[class.bg-background]': '$active()',
    '(document:keydown.escape)': 'close()',
  },
})
export class FullscreenDirective {
  readonly $active = signal(false);

  toggle() {
    this.$active.update((active) => !active);
  }

  close() {
    // Con una hoja abierta encima, Escape cierra solo la hoja.
    if (document.querySelector('dialog[open], ion-modal.show-modal')) return;
    this.$active.set(false);
  }
}
