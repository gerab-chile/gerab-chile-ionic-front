import { ChangeDetectionStrategy, Component } from '@angular/core';
import { UI } from '../ui/classes';

/** Claves radiales: una pantalla de radio y un teclado por grupo (las teclas las arma el script). */
@Component({
  selector: 'lnd-codes',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    <section id="claves" [class]="ui.section + ' ' + ui.night" aria-labelledby="claves-title">
      <div [class]="ui.wrap">
        <div [class]="ui.head">
          <span [class]="ui.eyebrowDark" data-reveal>Habla el idioma de tu central</span>
          <h2 id="claves-title" [class]="ui.h2" data-split>Cada clave hace algo.</h2>
          <p [class]="ui.leadDark" data-reveal style="--d: 0.1s">
            GERAB no inventa un lenguaje nuevo: usa las claves radiales de tu cuerpo. Toca una para ver qué pasa en el
            sistema.
          </p>
        </div>
        <div class="grid items-start gap-6 lg:grid-cols-2 lg:gap-14">
          <div
            id="radioScreen"
            class="lnd-scanlines bg-night border-night-line min-h-82.5 gap-4.5 p-6.5 relative flex min-w-0 flex-col overflow-hidden rounded-2xl border shadow-2xl"
            data-reveal="scale"
            aria-live="polite">
            <div class="text-micro text-night-muted flex justify-between font-mono tracking-wide">
              <span>CANAL 5-1 · CENTRAL</span>
              <span class="lnd-wave h-5.5 gap-0.75 flex items-end" aria-hidden="true">
                @for (bar of bars; track bar) { <i class="bg-alarm w-0.75 rounded-xs opacity-70"></i> }
              </span>
            </div>
            <div
              id="radioCode"
              class="font-display text-alarm text-8xl font-bold leading-none drop-shadow-lg lg:text-9xl">
              6-3
            </div>
            <div id="radioName" class="text-paper min-h-7 font-mono text-base sm:text-xl">
              Material mayor en el lugar
            </div>
            <div class="border-night-line text-body text-night-muted min-h-14 mt-auto border-t border-dashed pt-4">
              <b class="text-micro text-alarm mb-1 block font-mono font-normal tracking-wider">EN GERAB</b>
              <span id="radioDoes"
                >Registra la llegada del carro con hora y ubicación, y el tiempo de respuesta queda listo para el
                parte.</span
              >
            </div>
          </div>
          <div class="min-w-0" data-reveal="right">
            <div
              id="keypadTabs"
              class="mb-3.5 flex flex-wrap gap-1.5"
              role="tablist"
              aria-label="Grupos de claves"></div>
            <div id="keypad" class="grid grid-cols-2 gap-2.5 sm:grid-cols-3" role="tabpanel"></div>
            <p class="text-night-muted mt-4.5 text-sm">
              Plantilla inicial del Consejo de Comandantes de la Región Metropolitana. Cada cuerpo ajusta sus claves,
              subclaves y lo que hace cada una.
            </p>
          </div>
        </div>
      </div>
    </section>
  `,
})
export class Codes {
  protected readonly ui = UI;
  protected readonly bars = [0, 1, 2, 3, 4, 5, 6, 7];
}
