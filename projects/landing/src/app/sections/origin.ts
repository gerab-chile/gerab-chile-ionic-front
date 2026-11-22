import { ChangeDetectionStrategy, Component } from '@angular/core';
import { UI } from '../ui/classes';

/** El nombre: Siempre 0-9. El símbolo es el archivo original de la marca (respira con el scroll). */
@Component({
  selector: 'lnd-origin',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    <section [class]="ui.section + ' ' + ui.night" aria-labelledby="origin-title">
      <div [class]="ui.wrap + ' flex flex-col items-start gap-6 sm:flex-row sm:items-center sm:gap-16'">
        <div class="w-30 lg:w-50 shrink-0 sm:w-40" data-reveal="scale" aria-hidden="true">
          <img
            id="originMark"
            class="h-auto w-full"
            src="assets/brand/gerab-simbolo-color.svg"
            alt=""
            width="200"
            height="257" />
        </div>
        <div class="min-w-0">
          <span [class]="ui.eyebrowDark" data-reveal>El nombre</span>
          <blockquote
            id="origin-title"
            class="font-display mt-4.5 text-4xl font-bold leading-none lg:text-6xl"
            data-split>
            Siempre 0-9. <em class="text-alarm not-italic">En servicio.</em>
          </blockquote>
          <p class="text-night-muted mt-4.5 max-w-2xl" data-reveal style="--d: 0.15s">
            GERAB es la sigla de Gestión de Emergencias, Rescate y Alarmas de Bomberos. Su eslogan es una clave radial:
            0-9, en servicio, como está la central de tu cuerpo a cualquier hora.
          </p>
        </div>
      </div>
    </section>
  `,
})
export class Origin {
  protected readonly ui = UI;
}
