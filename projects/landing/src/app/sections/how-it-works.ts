import { ChangeDetectionStrategy, Component } from '@angular/core';
import { CHIP_STATES, UI } from '../ui/classes';

const LABEL = 'font-mono text-micro tracking-wider text-night-muted uppercase';
const FIELD = 'border-night-line bg-paper/5 rounded-lg border px-2.5 py-2';
const BIG = 'rounded-xl p-2 text-center text-xs font-bold lg:p-3.5 lg:text-body';
const VROW = 'border-night-line bg-paper/5 flex items-center gap-2.5 rounded-lg border px-2.5 py-2';
const TKEY = 'border-night-line flex flex-col items-center justify-center gap-0.5 rounded-2xl border-2 p-2 text-center';

/**
 * Cómo funciona: seis pasos; al bajar, el script marca el paso activo (`data-active`), cambia la forma del equipo
 * (`data-form`: central, celular o tablet) y muestra su pantalla (`data-on`).
 */
@Component({
  selector: 'lnd-how-it-works',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    <section
      id="como-funciona"
      [class]="ui.section + ' ' + ui.night + ' pb-0 sm:pb-0 lg:pb-0'"
      aria-labelledby="como-title">
      <div [class]="ui.wrap">
        <div [class]="ui.head">
          <span [class]="ui.eyebrowDark" data-reveal>Cómo funciona</span>
          <h2 id="como-title" [class]="ui.h2" data-split>Una emergencia, de punta a punta.</h2>
          <p [class]="ui.leadDark" data-reveal style="--d: 0.1s">
            Lo que se registra una vez alimenta todo lo demás: bitácora, parte, estadísticas y hoja de vida del carro.
          </p>
        </div>
        <div class="lg:gap-22 flex flex-col lg:grid lg:grid-cols-2">
          <div class="story-steps relative pl-9">
            <div class="bg-night-line absolute top-2 bottom-2 left-2 w-0.5" aria-hidden="true">
              <i id="rail" class="lnd-rail from-alarm to-primary bg-linear-to-b absolute inset-x-0 top-0 h-full"></i>
            </div>
            @for (step of steps; track step.num; let i = $index) {
            <article
              class="lnd-step before:border-night-line before:bg-night data-active:before:border-alarm data-active:before:bg-alarm data-active:before:ring-alarm/15 before:-mt-2.25 before:size-4.5 data-active:opacity-100 data-active:before:scale-115 data-active:before:ring-6 relative flex flex-col justify-center gap-3.5 opacity-30 transition-opacity duration-300 before:absolute before:top-1/2 before:-left-9 before:rounded-full before:border-2 before:transition"
              [attr.data-step]="i"
              [attr.data-form]="step.form"
              [attr.data-label]="step.label">
              <span class="text-caption text-alarm font-mono tracking-widest">{{ step.num }}</span>
              <h3 class="font-display text-3xl font-bold leading-none lg:text-5xl">{{ step.title }}</h3>
              <p class="text-night-muted max-w-md">{{ step.text }}</p>
              @if (step.chips.length) {
              <div class="flex flex-wrap gap-2">
                @for (chip of step.chips; track chip) { <span [class]="chips.base">{{ chip }}</span> }
              </div>
              }
            </article>
            }
          </div>

          <div
            class="story-stage bg-night h-107.5 lg:h-svh sticky top-0 z-10 order-first grid place-items-center py-3.5 shadow-xl lg:order-none lg:bg-transparent lg:py-0 lg:shadow-none">
            <div
              id="device"
              class="lnd-device bg-night border-night-line relative rounded-2xl border p-3 shadow-2xl"
              data-form="desk">
              <div
                id="deviceLabel"
                class="text-micro text-night-muted -top-8.5 absolute inset-x-0 hidden text-center font-mono uppercase tracking-wider lg:block">
                Central · escritorio
              </div>
              <div class="lnd-screen bg-night-2 size-full relative overflow-hidden rounded-xl">
                <!-- 01 Llamado -->
                <div [class]="scr" data-scr="0" data-on>
                  <span [class]="label">Nueva emergencia</span>
                  <div [class]="field + ' border-alarm'">
                    <span [class]="label">Dirección</span
                    ><b class="lnd-typing block font-normal" data-type="Los Aromos 1450, Valle Alto"></b>
                  </div>
                  <div class="flex flex-wrap gap-1.5">
                    <span [class]="chips.yellow">Humo visible</span><span [class]="chips.yellow">Personas adentro</span
                    ><span [class]="chips.base">Llamas</span><span [class]="chips.base">Vehículo</span>
                  </div>
                  <div [class]="field">
                    <span [class]="label">Clave sugerida</span
                    ><b class="block font-normal">10-0-1-2 · Casa de más de 1 piso</b>
                  </div>
                  <div class="flex flex-wrap gap-1.5">
                    <span [class]="chips.red">Riesgo vital</span
                    ><span [class]="chips.green">Sin duplicados a 150 m</span>
                  </div>
                </div>
                <!-- 02 Despacho -->
                <div [class]="scr" data-scr="1">
                  <span [class]="label">Material sugerido · 10-0-1-2</span>
                  @for (truck of trucks; track truck.tag) {
                  <div [class]="vrow" [class.border-alarm]="truck.selected">
                    <span class="font-display w-10 text-2xl">{{ truck.tag }}</span>
                    <span class="text-micro text-night-muted flex-1">{{ truck.meta }}</span>
                    <span
                      class="size-5 grid place-items-center rounded-md border-2"
                      [class]="truck.selected ? 'lnd-check border-alarm bg-alarm' : 'border-night-line'"></span>
                  </div>
                  }
                  <div [class]="big + ' bg-primary text-primary-foreground'">Despachar 2 carros</div>
                  <div
                    class="bg-success text-success-muted text-micro mt-auto self-center rounded-lg px-3 py-2 font-mono">
                    Despacho enviado a 2 compañías · 15:03:40
                  </div>
                </div>
                <!-- 03 Alarma -->
                <div
                  [class]="
                    scr +
                    ' bg-primary text-primary-foreground justify-between px-2.5 py-3.5 text-center lg:px-4.5 lg:py-6.5'
                  "
                  data-scr="2">
                  <div
                    class="lnd-pulse bg-night/20 size-13.5 lg:size-24 relative mx-auto mt-2 grid place-items-center rounded-full">
                    <img class="lg:h-14.5 lg:w-11.5 h-8 w-6" src="assets/brand/gerab-simbolo-color.svg" alt="" />
                  </div>
                  <div>
                    <span [class]="label + ' text-primary-foreground opacity-80'">Alarma · 3ª Compañía</span>
                    <h4 class="font-display text-2xl font-bold leading-none lg:text-4xl">10-0-1-2</h4>
                    <p>Los Aromos 1450</p>
                  </div>
                  <div class="grid gap-2">
                    <div [class]="big + ' bg-alarm text-night'">Voy al cuartel</div>
                    <div [class]="big + ' border-paper/50 border-2'">Voy directo</div>
                    <div [class]="big + ' border-paper/50 border-2'">No puedo</div>
                  </div>
                </div>
                <!-- 04 Tablet -->
                <div [class]="scr" data-scr="3">
                  <div class="flex items-center justify-between">
                    <h4 class="font-display text-xl font-bold leading-none lg:text-2xl">B-3</h4>
                    <span [class]="chips.green">GPS · en ruta 4 min</span>
                  </div>
                  <div class="grid flex-1 grid-cols-3 gap-2.5">
                    @for (key of tabletKeys; track key[0]) {
                    <div [class]="key[2] ? tkey + ' bg-alarm border-alarm text-night animate-press' : tkey">
                      <b class="font-display text-2xl leading-none lg:text-4xl">{{ key[0] }}</b>
                      <span class="text-micro" [class]="key[2] ? 'text-night' : 'text-night-muted'">{{ key[1] }}</span>
                    </div>
                    }
                  </div>
                </div>
                <!-- 05 Oficial -->
                <div [class]="scr" data-scr="4">
                  <span [class]="label">Teniente 1° · a cargo</span>
                  <h4 class="font-display text-xl font-bold leading-none lg:text-2xl">Mando</h4>
                  <div class="grid gap-1.5">
                    @for (check of checks; track check[0]) {
                    <div class="bg-paper/5 text-micro flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 lg:py-2">
                      <i class="border-success size-4 shrink-0 rounded-full border-2" [class.bg-success]="check[1]"></i
                      >{{ check[0] }}
                    </div>
                    }
                  </div>
                  <div [class]="big + ' bg-alarm text-night mt-auto'">6-7 Situación controlada</div>
                </div>
                <!-- 06 Parte -->
                <div [class]="scr" data-scr="5">
                  <div class="bg-card text-night text-micro lg:p-4.5 flex flex-1 flex-col gap-2.5 rounded-md p-2.5">
                    <div class="border-night flex items-center gap-3 border-b-2 pb-2.5">
                      <span
                        class="border-inactive text-inactive size-10.5 text-micro grid shrink-0 place-items-center rounded-full border-2 border-dashed text-center font-mono leading-none"
                        >INSIG-<br />NIA</span
                      >
                      <div>
                        <b class="font-display text-lg">Cuerpo de Bomberos de Valle Alto</b><br /><span
                          class="text-micro font-mono"
                          >Parte de emergencia N° 0412</span
                        >
                      </div>
                    </div>
                    <table class="w-full border-collapse font-mono">
                      <tbody>
                        @for (row of parte; track row[0]) {
                        <tr>
                          <td class="border-border border-b py-1">{{ row[0] }}</td>
                          <td class="border-border border-b py-1 text-right">{{ row[1] }}</td>
                        </tr>
                        }
                      </tbody>
                    </table>
                    <div class="text-inactive text-micro mt-auto text-right">Generado con GERAB</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
      <div class="h-15 lg:h-30 sm:h-24"></div>
    </section>
  `,
})
export class HowItWorks {
  protected readonly ui = UI;
  protected readonly chips = CHIP_STATES;
  protected readonly label = LABEL;
  protected readonly field = FIELD;
  protected readonly big = BIG;
  protected readonly vrow = VROW;
  protected readonly tkey = TKEY;
  protected readonly scr =
    'absolute inset-0 flex translate-y-2.5 scale-98 flex-col gap-2.5 p-3 text-xs opacity-0 transition duration-300 pointer-events-none data-on:translate-y-0 data-on:scale-100 data-on:opacity-100 lg:p-4.5 lg:text-caption';
  protected readonly steps = [
    {
      num: '01 · LLAMADO',
      form: 'desk',
      label: 'Central · escritorio',
      title: 'Solo la dirección es obligatoria.',
      text: 'La central marca los hechos con un toque. GERAB sugiere la clave y la prioridad, y avisa si ya hay una emergencia a menos de 150 metros.',
      chips: [],
    },
    {
      num: '02 · DESPACHO',
      form: 'desk',
      label: 'Central · escritorio',
      title: 'Despacho por central o salida libre.',
      text: 'Propone el material según la clave y muestra qué carros pueden salir de verdad: con maquinista habilitado y dotación mínima.',
      chips: [],
    },
    {
      num: '03 · ALARMA',
      form: 'phone',
      label: 'Celular del voluntario',
      title: 'El voluntario responde en un toque.',
      text: 'Alarma a pantalla completa con tono según la clave. Si no confirma en 20 segundos, sale un SMS de respaldo.',
      chips: ['Voy al cuartel', 'Voy directo', 'No puedo'],
    },
    {
      num: '04 · EN RUTA',
      form: 'tablet',
      label: 'Tablet del carro',
      title: 'La tablet del carro habla en claves.',
      text: 'Salida, 6-3, 6-9 y 6-10 con botones grandes. Sin señal, guarda todo y lo envía al recuperarla.',
      chips: ['6-3', '6-9', '6-10'],
    },
    {
      num: '05 · MANDO',
      form: 'phone',
      label: 'Celular del oficial',
      title: 'El oficial a cargo confirma en terreno.',
      text: '7-0, subclave confirmada, toma de datos con fotos y 6-7. Cada hito queda en la bitácora con su hora.',
      chips: [],
    },
    {
      num: '06 · PARTE',
      form: 'tablet',
      label: 'Parte de emergencia',
      title: 'El parte se arma solo.',
      text: 'Con la insignia del cuerpo, los tiempos clave y la asistencia. El oficial revisa, firma y queda listo.',
      chips: [],
    },
  ];
  protected readonly trucks = [
    { tag: 'B-3', meta: 'Bomba · 3ª Cía. · maquinista habilitado · 6 a bordo', selected: true },
    { tag: 'R-1', meta: 'Rescate · 1ª Cía. · 4 a bordo', selected: true },
    { tag: 'B-1', meta: 'Sin maquinista habilitado · no puede salir', selected: false },
  ];
  protected readonly tabletKeys: [string, string, boolean][] = [
    ['Salida', '15:05', false],
    ['6-3', 'En el lugar', true],
    ['6-9', 'Se retira', false],
    ['6-10', 'En cuartel', false],
    ['Grifo', 'Armado', false],
    ['Waze', 'Ruta', false],
  ];
  protected readonly checks: [string, boolean][] = [
    ['7-0 Puesto de mando · 15:10', true],
    ['Subclave confirmada 10-0-1-2', true],
    ['Toma de datos · 4 fotos', true],
    ['Validar bitácoras de B-3 y R-1', false],
  ];
  protected readonly parte = [
    ['Llamado', '15:02:11'],
    ['Despacho', '15:03:40'],
    ['B-3 en 6-3', '15:09:27'],
    ['6-7 Controlado', '15:31:05'],
    ['B-3 en 6-10', '16:12:48'],
  ];
}
