import { ChangeDetectionStrategy, Component } from '@angular/core';
import { UI } from '../ui/classes';

const MSG = 'bg-card max-w-4/5 rounded-xl px-3 py-2 text-sm leading-snug shadow-xs';
const WHO = 'text-micro text-inactive mb-0.5 block font-bold';
const ROW = 'border-night-line font-mono text-micro flex justify-between gap-2.5 border-t py-1.5 first:border-t-0';

/** El problema: la emergencia entre la radio, el WhatsApp y el papel, comparado con GERAB (deslizable). */
@Component({
  selector: 'lnd-problem',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    <section id="problema" [class]="ui.section" aria-labelledby="problema-title">
      <div [class]="ui.wrap + ' grid items-center gap-8 sm:gap-14 lg:grid-cols-2 lg:gap-20'">
        <div class="min-w-0">
          <span [class]="ui.eyebrow" data-reveal>El problema</span>
          <h2 id="problema-title" [class]="ui.h2 + ' mt-4.5'" data-split>
            Hoy la emergencia se arma entre la radio, el WhatsApp y el papel.
          </h2>
          <div class="mt-8 grid gap-3.5">
            @for (pain of pains; track pain.title; let i = $index) {
            <div
              class="bg-card border-border hover:border-primary flex items-start gap-3.5 rounded-xl border p-4 transition duration-300 hover:translate-x-1.5"
              data-reveal
              [style.--d]="0.05 + i * 0.07 + 's'">
              <span class="bg-paper text-primary size-10.5 grid shrink-0 place-items-center rounded-lg">
                <svg
                  class="size-5.5"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  aria-hidden="true">
                  @for (d of pain.icon; track d) {
                  <path [attr.d]="d" />
                  }
                </svg>
              </span>
              <div>
                <strong class="block text-base">{{ pain.title }}</strong
                ><span class="text-body text-muted-foreground">{{ pain.text }}</span>
              </div>
            </div>
            }
          </div>
        </div>

        <div class="min-w-0" data-reveal="right">
          <div
            id="compare"
            class="lnd-compare bg-night aspect-5/7 sm:aspect-10/11 relative select-none overflow-hidden rounded-2xl shadow-2xl">
            <div class="bg-muted p-5.5 absolute inset-0 flex flex-col gap-2.5 overflow-hidden" aria-hidden="true">
              <span
                class="bg-night text-paper text-micro self-start rounded-md px-2.5 py-1 font-mono uppercase tracking-widest"
                >Hoy</span
              >
              <div [class]="msg"><small [class]="who">Central 3ª</small>ALARMA 10-0 LOS AROMOS CON ALGO</div>
              <div [class]="msg + ' -rotate-1'"><small [class]="who">Pedro</small>¿quién está en el cuartel?</div>
              <div [class]="msg"><small [class]="who">Camila</small>voy saliendo del trabajo, 15 min</div>
              <div [class]="msg + ' bg-success-muted self-end'">yo puedo pero no tengo licencia para la B</div>
              <div [class]="msg"><small [class]="who">Jorge</small>¿salió la bomba?</div>
              <div [class]="msg + ' -rotate-1'"><small [class]="who">Pedro</small>parece que la R salió sola</div>
              <div
                class="bg-card text-muted-foreground text-micro mt-auto rotate-2 self-start rounded-sm px-3 py-2.5 font-mono leading-normal shadow-sm">
                LLAMADO 15:0? <s class="text-primary">15:05</s><br />6-3 ~15:1?<br />¿quién iba de maquinista?
              </div>
            </div>
            <div
              class="lnd-compare-after bg-night text-paper p-5.5 absolute inset-0 flex flex-col gap-2.5 overflow-hidden"
              aria-hidden="true">
              <span
                class="bg-alarm text-night text-micro self-end rounded-md px-2.5 py-1 font-mono uppercase tracking-widest"
                >Con GERAB</span
              >
              <div class="font-display text-2xl leading-tight">10-0-1-2 · Los Aromos 1450</div>
              <div class="border-night-line bg-night-2 rounded-xl border px-3.5 py-3">
                @for (row of after; track row[0]) {
                <div [class]="row_">
                  <span>{{ row[0] }}</span
                  ><b class="text-alarm font-normal">{{ row[1] }}</b>
                </div>
                }
              </div>
              <div class="border-night-line bg-night-2 rounded-xl border px-3.5 py-3">
                <div [class]="row_">
                  <span>Parte listo para firmar</span><b class="text-alarm font-normal">16:14</b>
                </div>
              </div>
            </div>
            <input
              id="compareRange"
              type="range"
              min="0"
              max="100"
              value="50"
              class="size-full peer absolute inset-0 z-40 m-0 cursor-ew-resize opacity-0"
              aria-label="Comparar hoy con GERAB: desliza para mover el divisor" />
            <div
              class="lnd-compare-handle before:bg-alarm pointer-events-none absolute inset-y-0 z-30 w-0 before:absolute before:inset-y-0 before:-left-px before:w-0.5"
              aria-hidden="true">
              <i
                class="bg-alarm text-night size-12 peer-focus-visible:outline-3 absolute top-1/2 left-0 -mt-6 -ml-6 grid place-items-center rounded-full shadow-lg transition-transform">
                <svg
                  width="22"
                  height="22"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2.4"
                  stroke-linecap="round"
                  stroke-linejoin="round">
                  <path d="M9 6l-6 6 6 6M15 6l6 6-6 6" />
                </svg>
              </i>
            </div>
          </div>
          <p class="text-micro text-muted-foreground mt-3.5 text-center font-mono">Desliza para comparar</p>
        </div>
      </div>
    </section>
  `,
})
export class Problem {
  protected readonly ui = UI;
  protected readonly msg = MSG;
  protected readonly who = WHO;
  protected readonly row_ = ROW;
  protected readonly pains = [
    {
      title: 'Grupos que no paran de sonar',
      text: 'La alarma se pierde entre mensajes y nadie sabe con certeza quién va al cuartel.',
      icon: ['M21 12a8 8 0 0 1-11.8 7L3 21l2-6A8 8 0 1 1 21 12Z'],
    },
    {
      title: 'Carros que no pueden salir',
      text: 'Sin maquinista habilitado o con dotación incompleta, y la central lo descubre tarde.',
      icon: ['M5 11h14a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-6a2 2 0 0 1 2-2Z', 'M7 11V7a5 5 0 0 1 10 0v4'],
    },
    {
      title: 'El parte se escribe de memoria',
      text: 'Las horas de la bitácora se copian a mano días después, con errores y sin respaldo.',
      icon: ['M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9Z', 'M14 3v6h6M8 13h8M8 17h5'],
    },
  ];
  protected readonly after = [
    ['Llamado', '15:02:11'],
    ['Despacho B-3 y R-1', '15:03:40'],
    ['Voy al cuartel', '9 voluntarios'],
    ['B-3 sale · maquinista habilitado', '15:05:02'],
    ['B-3 en 6-3', '15:09:27'],
    ['6-7 Situación controlada', '15:31:05'],
  ];
}
