import { ChangeDetectionStrategy, Component } from '@angular/core';
import { UI } from '../ui/classes';

/** Capacidad de respuesta real: marcar voluntarios en 0-9 cambia qué carros pueden salir (lo arma el script). */
@Component({
  selector: 'lnd-capacity',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    <section id="capacidad" [class]="ui.section" aria-labelledby="cap-title">
      <div [class]="ui.wrap">
        <div [class]="ui.head">
          <span [class]="ui.eyebrow" data-reveal>Capacidad de respuesta real</span>
          <h2 id="cap-title" [class]="ui.h2" data-split>Saber quién puede sacar cada carro.</h2>
          <p [class]="ui.lead" data-reveal style="--d: 0.1s">
            Marca a los voluntarios en 0-9 y mira cómo cambia lo que la 3ª Compañía puede despachar. Un carro sin
            maquinista habilitado no cuenta, aunque haya gente en el cuartel.
          </p>
        </div>
        <div class="grid items-start gap-6 lg:grid-cols-2 lg:gap-14">
          <div id="crew" class="grid min-w-0 grid-cols-1 gap-2.5 sm:grid-cols-2" data-reveal="left"></div>
          <div class="min-w-0" data-reveal="right">
            <div id="trucks" class="grid gap-3.5"></div>
            <div
              id="capSummary"
              class="border-muted-foreground mt-4.5 py-4.5 rounded-2xl border border-dashed px-5 font-mono text-sm"
              aria-live="polite"></div>
          </div>
        </div>
      </div>
    </section>
  `,
})
export class Capacity {
  protected readonly ui = UI;
}
