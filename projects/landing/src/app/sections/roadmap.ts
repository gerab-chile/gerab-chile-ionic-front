import { ChangeDetectionStrategy, Component } from '@angular/core';
import { UI } from '../ui/classes';

type Phase = Readonly<{
  tag: string;
  title: string;
  text: string;
  items: readonly (readonly [string, boolean])[];
  done?: number;
  total?: number;
  planned?: number;
  pct: number;
}>;

/** Hoja de ruta por fases, con su avance (la barra se llena al aparecer). */
@Component({
  selector: 'lnd-roadmap',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    <section id="hoja-de-ruta" [class]="ui.section + ' ' + ui.night" aria-labelledby="road-title">
      <div [class]="ui.wrap">
        <div [class]="ui.head">
          <span [class]="ui.eyebrowDark" data-reveal>Hoja de ruta</span>
          <h2 id="road-title" [class]="ui.h2" data-split>En qué va el proyecto.</h2>
          <p [class]="ui.leadDark" data-reveal style="--d: 0.1s">
            GERAB se construye por fases. La base, casi todo el núcleo operativo y la mayor parte de los diferenciadores
            ya están hechos; lo que sigue es el piloto con un cuerpo real.
          </p>
        </div>
        <div class="grid gap-4">
          @for (phase of phases; track phase.tag; let i = $index) {
          <article
            class="border-night-line bg-night-2 hover:border-alarm/50 sm:p-6.5 flex flex-wrap items-center gap-x-6 gap-y-4 rounded-2xl border p-5 transition duration-500 hover:translate-x-1.5"
            [class.border-dashed]="!phase.done"
            data-reveal
            [attr.data-pct]="phase.pct"
            [style.--d]="i * 0.08 + 's'">
            <div class="min-w-0 flex-1 lg:w-52 lg:flex-none">
              <span class="text-micro text-alarm font-mono tracking-wider">{{ phase.tag }}</span>
              <h3 class="font-display mt-1 text-3xl font-bold leading-none sm:text-4xl">{{ phase.title }}</h3>
            </div>
            <div class="order-last basis-full lg:order-none lg:flex-1 lg:basis-0">
              <p class="text-body text-night-muted">{{ phase.text }}</p>
              <ul class="m-0 mt-3 flex list-none flex-wrap gap-1.5 p-0">
                @for (item of phase.items; track item[0]) {
                <li class="bg-night-3 text-paper rounded-md px-2.5 py-1 text-xs">
                  @if (item[1]) {<span class="text-signal">✓ </span>}{{ item[0] }}
                </li>
                }
              </ul>
            </div>
            <div class="text-right lg:w-36">
              @if (phase.done) {
              <b class="font-display block text-5xl leading-none lg:text-6xl"
                ><span [attr.data-count]="phase.done">{{ phase.done }}</span
                >/{{ phase.total }}</b
              >
              <span class="text-micro text-night-muted font-mono">tareas hechas</span>
              } @else {
              <b class="font-display block text-5xl leading-none lg:text-6xl">{{ phase.planned }}</b>
              <span class="text-micro text-night-muted font-mono">tareas planificadas</span>
              }
            </div>
            <div class="bg-night-3 order-last h-1.5 basis-full overflow-hidden rounded">
              <i
                data-bar
                class="from-primary to-alarm bg-linear-to-r duration-1500 block h-full w-0 transition-all delay-200 ease-out"></i>
            </div>
          </article>
          }
        </div>
        <p class="text-micro text-night-muted mt-4.5 font-mono" data-reveal>Avance al 28 de diciembre de 2026.</p>
      </div>
    </section>
  `,
})
export class Roadmap {
  protected readonly ui = UI;
  protected readonly phases: readonly Phase[] = [
    {
      tag: 'FASE 0',
      title: 'Base',
      text: 'Plataforma, aislamiento por cuerpo, cargos con alcance y archivos seguros.',
      done: 28,
      total: 28,
      pct: 100,
      items: [
        ['App en Android, iOS y web', true],
        ['Cada cuerpo aislado', true],
        ['Cargos y subrogancias', true],
        ['Correos con la marca', true],
      ],
    },
    {
      tag: 'FASE 1',
      title: 'Núcleo operativo',
      text: 'De la recepción del llamado al parte firmado, más la búsqueda de personas.',
      done: 44,
      total: 50,
      pct: 88,
      items: [
        ['Central en tiempo real', true],
        ['Alarma y 0-9 / 0-8', true],
        ['Tablet sin señal', true],
        ['Parte en PDF', true],
        ['Piloto y marcha blanca', false],
      ],
    },
    {
      tag: 'FASE 2',
      title: 'Diferenciadores',
      text: 'Seguridad del bombero, mapa táctico, central inteligente y red entre cuerpos.',
      done: 31,
      total: 47,
      pct: 66,
      items: [
        ['Control de personal y ERA', true],
        ['MAYDAY', true],
        ['Modo forestal', true],
        ['Ubicación y SOS del voluntario', true],
        ['Primer respondedor con DEA', true],
        ['Apoyo entre cuerpos', true],
        ['Bitácora desde la radio con IA', false],
        ['HazMat con guía GRE compartida', false],
        ['Dotación prevista según cómo despacha cada cuerpo', true],
        ['Puesta en marcha en un día', true],
        ['Víctimas múltiples con triage START', true],
        ['Salud del bombero y apoyo después', true],
        ['Repetición de la emergencia en el mapa', true],
        ['Aviso a los vecinos desde la zona dibujada', true],
      ],
    },
    {
      tag: 'FASE 3',
      title: 'Administración e inteligencia',
      text: 'Directorio, informes para el municipio, predicción y equipos conectados al cuartel.',
      done: 12,
      total: 23,
      pct: 52,
      items: [
        ['Citaciones y actas', true],
        ['Búsqueda conjunta y vista para la familia', true],
        ['Dónde buscar y drones', true],
        ['Informe municipal con horas valorizadas', false],
        ['Mapa de riesgo para prevención', false],
        ['Focos de calor', true],
        ['Cuartel conectado', false],
      ],
    },
  ];
}
