import { ChangeDetectionStrategy, Component } from '@angular/core';
import { UI } from '../ui/classes';

type Module = Readonly<{
  code: string;
  name: string;
  title: string;
  text: string;
  icon: readonly string[];
  wide?: boolean;
}>;

/** Cifras y módulos de la primera versión. Las tarjetas se inclinan y se iluminan con el puntero (script). */
@Component({
  selector: 'lnd-modules',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    <section class="py-15 relative sm:py-20 lg:py-28" aria-label="GERAB en cifras">
      <div [class]="ui.wrap">
        <div class="border-border grid grid-cols-2 border-y lg:grid-cols-4">
          @for (stat of stats; track stat.unit; let i = $index) {
          <div
            class="border-border grid content-start gap-2 px-4 py-7 sm:px-6 sm:py-10 lg:border-t-0 lg:border-l lg:first:border-l-0"
            [class.border-l]="i % 2 === 1"
            [class.border-t]="i > 1"
            data-reveal
            [style.--d]="i * 0.08 + 's'">
            <b class="font-display text-night text-6xl font-bold leading-none lg:text-8xl">
              <span [attr.data-count]="stat.value">{{ stat.value }}</span
              ><small class="text-primary ml-1 text-2xl lg:text-4xl">{{ stat.unit }}</small>
            </b>
            <span class="text-body text-muted-foreground max-w-56">{{ stat.text }}</span>
          </div>
          }
        </div>
      </div>
    </section>

    <section id="modulos" [class]="ui.section + ' pt-0 sm:pt-0 lg:pt-0'" aria-labelledby="mod-title">
      <div [class]="ui.wrap">
        <div [class]="ui.head">
          <span [class]="ui.eyebrow" data-reveal>Módulos</span>
          <h2 id="mod-title" [class]="ui.h2" data-split>Todo lo que pasa en una emergencia, en un solo lugar.</h2>
        </div>
        <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3" data-stagger>
          @for (mod of modules; track mod.code) {
          <article
            class="lnd-spot min-h-62.5 p-6.5 transform-3d group relative flex flex-col gap-3 overflow-hidden rounded-2xl border transition duration-500 hover:shadow-2xl"
            [class]="
              mod.wide
                ? 'bg-night text-paper border-night sm:col-span-2'
                : 'bg-card border-border hover:border-primary/35'
            "
            data-reveal
            data-tilt>
            <span class="text-micro text-primary flex justify-between font-mono tracking-wider"
              >{{ mod.code }}
              <em class="not-italic" [class]="mod.wide ? 'text-night-muted' : 'text-muted-foreground'">{{
                mod.name
              }}</em></span
            >
            <span
              class="group-hover:bg-primary group-hover:text-primary-foreground size-13 grid place-items-center rounded-xl transition duration-500 group-hover:-rotate-6"
              [class]="mod.wide ? 'bg-alarm text-night' : 'bg-night text-alarm'">
              <svg
                class="size-6.5"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true">
                @for (d of mod.icon; track d) {
                <path [attr.d]="d" />
                }
              </svg>
            </span>
            <h3 class="font-display text-3xl font-bold leading-tight">{{ mod.title }}</h3>
            <p class="text-body" [class]="mod.wide ? 'text-night-muted' : 'text-muted-foreground'">{{ mod.text }}</p>
          </article>
          }
        </div>
      </div>
    </section>
  `,
})
export class Modules {
  protected readonly ui = UI;
  protected readonly stats = [
    { value: 1, unit: 'toque', text: 'para salir a una emergencia, en el celular o en la tablet.' },
    { value: 20, unit: 's', text: 'para el SMS de respaldo si el voluntario no confirma la alarma.' },
    { value: 150, unit: 'm', text: 'radio para avisar de un llamado duplicado en la última hora.' },
    {
      value: 20,
      unit: 'módulos',
      text: 'de la configuración del cuerpo al parte, los incendios forestales, el apoyo entre cuerpos y la tesorería.',
    },
  ];
  /** Íconos de trazo (Lucide), como trazados SVG. */
  protected readonly modules: readonly Module[] = [
    {
      code: 'M3',
      name: 'Central de alarmas',
      wide: true,
      title: 'Varias emergencias a la vista',
      text: 'Mapa con carros y grifos, bitácora en tiempo real, quién viene a cada carro y cuándo puede salir, con reemplazo sugerido si se demora, avisos a Carabineros y SAMU (1-x), contingencia con llamado general y un enlace seguro para las instituciones, en una pantalla pensada para la noche.',
      icon: [
        'M4 4h16a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z',
        'M8 21h8M12 17v4M6 13l3-3 3 2 5-5',
      ],
    },
    {
      code: 'M2',
      name: 'Llamado',
      title: 'Recepción del llamado',
      text: 'Dirección, hechos en un toque, clave sugerida, prioridad y aviso de duplicados.',
      icon: [
        'M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2Z',
      ],
    },
    {
      code: 'M4',
      name: 'Voluntarios',
      title: 'Alarma y disponibilidad',
      text: 'Alarma nativa, respuesta en un toque con su hora estimada de llegada, reporte 0-9 / 0-8 con motivo y llegada al cuartel con un toque.',
      icon: ['M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9', 'M10.3 21a1.9 1.9 0 0 0 3.4 0'],
    },
    {
      code: 'M5',
      name: 'Cuartel',
      title: 'Marcador del cuartel',
      text: 'Kiosko con PIN o QR, guardia nocturna y pantalla de quién puede sacar cada carro.',
      icon: ['M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3z', 'M14 14h3v3h-3zM20 14v.01M14 20h.01M17 20h4v-3'],
    },
    {
      code: 'M6',
      name: 'Carro',
      title: 'Tablet del carro',
      text: 'Salida, claves 6-x, GPS, ruta, grifos y desfibriladores cercanos, ficha del lugar y bitácora que funciona sin señal.',
      icon: ['M3 17V7h11v10M14 10h4l3 4v3h-7', 'M5 17a2 2 0 1 0 4 0a2 2 0 1 0-4 0M15 17a2 2 0 1 0 4 0a2 2 0 1 0-4 0'],
    },
    {
      code: 'M7 · M8',
      name: 'Mando y parte',
      title: 'Puesto de mando y parte en PDF',
      text: 'Tablero de mando, mapa táctico, control de personal y de ERA, MAYDAY, y el parte firmado con su revisión posterior.',
      icon: ['M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z'],
    },
    {
      code: 'M1',
      name: 'Configuración',
      title: 'Tu cuerpo, tus reglas',
      text: 'Operando en un día: voluntarios y carros desde tu Excel, claves por región, tablets vinculadas con un solo código y una alarma de prueba a todo el cuerpo. Compañías, cuarteles compartidos, habilitaciones y grifos.',
      icon: ['M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6'],
    },
    {
      code: 'M9',
      name: 'Material mayor',
      title: 'Hoja de vida del carro',
      text: 'Kilómetros y horas de bomba desde la bitácora, órdenes por falla y vencimientos.',
      icon: [
        'M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.8-3.8a6 6 0 0 1-7.9 7.9l-6.9 6.9a2.1 2.1 0 0 1-3-3l6.9-6.9a6 6 0 0 1 7.9-7.9Z',
      ],
    },
    {
      code: 'M10',
      name: 'Búsqueda',
      wide: true,
      title: 'Búsqueda de personas',
      text: 'Reportes de un toque, indicios con foto y GPS, cobertura por sector con mapa de calor, sugerencia de dónde buscar según el perfil y el terreno, drones con su material revisado por sector y una vista para la familia.',
      icon: ['M4 11a7 7 0 1 0 14 0a7 7 0 1 0-14 0', 'm21 21-4.3-4.3'],
    },
    {
      code: 'M4 · M7',
      name: 'Seguridad',
      title: 'Seguridad del voluntario',
      text: 'Su posición y su rastro en el mapa del mando durante la emergencia, «¿Estás bien?» si no se mueve, aviso si sale de su sector y SOS que declara el MAYDAY.',
      icon: [
        'M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z',
        'M12 8v4M12 16h.01',
      ],
    },
    {
      code: 'M3 · M7',
      name: 'Forestal',
      wide: true,
      title: 'Incendios forestales',
      text: 'Modo forestal con perímetro y evacuación, prealerta por la regla 30-30-30 y focos satelitales cerca de la interfaz, y después del incendio el catastro de daños, la salud de la dotación y el informe con costos.',
      icon: [
        'M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.07-2.14-.22-4.05 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.15.43-2.29 1-3a2.5 2.5 0 0 0 2.5 2.5z',
      ],
    },
    {
      code: 'M4',
      name: 'Primer respondedor',
      title: 'Primer respondedor con DEA',
      text: 'En un paro, avisa a los voluntarios habilitados que están cerca con el desfibrilador en su camino. Nadie comparte dónde está hasta que dice «Voy».',
      icon: [
        'M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z',
        'M3.22 12H9.5l.5-1 2 4.5 2-7 1.5 3.5h5.27',
      ],
    },
    {
      code: 'M3 · M7',
      name: 'Fuerza de tarea',
      title: 'Relevos y logística',
      text: 'Sectores con su jefe, relevos y apoyos de otros cuerpos, y la logística de agua, alimentación, combustible y donaciones con su responsable.',
      icon: [
        'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2',
        'M5 7a4 4 0 1 0 8 0a4 4 0 1 0-8 0',
        'M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75',
      ],
    },
    {
      code: 'M3 · M10',
      name: 'Red entre cuerpos',
      wide: true,
      title: 'Apoyo entre cuerpos',
      text: 'Pide apoyo a otro cuerpo desde la central, con sus claves traducidas a las tuyas, y busquen juntos: sus equipos reciben el sector, sus indicios llegan a tu tablero y cada cuerpo ve solo lo de esa emergencia.',
      icon: [
        'm11 17 2 2a1 1 0 1 0 3-3',
        'm14 14 2.5 2.5a1 1 0 1 0 3-3l-3.88-3.88a3 3 0 0 0-4.24 0l-.88.88a1 1 0 1 1-3-3l2.81-2.81a5.79 5.79 0 0 1 7.06-.87l.47.28a2 2 0 0 0 1.42.25L21 4',
        'm21 3 1 11h-2',
        'M3 3 2 14l6.5 6.5a1 1 0 1 0 3-3',
        'M3 4h8',
      ],
    },
    {
      code: 'M7',
      name: 'Rehabilitación',
      title: 'Salud del bombero',
      text: 'Tiempo de trabajo y aviso de rotación, signos en la zona de rehabilitación con la regla para volver a la línea y, después de una emergencia grave, apoyo con discreción.',
      icon: [
        'M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z',
        'M12 5 9.04 7.96a2.17 2.17 0 0 0 0 3.08c.82.82 2.13.85 3 .07l2.07-1.9a2.82 2.82 0 0 1 3.79 0l2.96 2.66',
        'm18 15-2-2M15 18l-2-2',
      ],
    },
    {
      code: 'M7 · M8',
      name: 'Repetición',
      title: 'La emergencia, otra vez en el mapa',
      text: 'Carros, voluntarios, zonas, viento y bitácora en su momento, con saltos al despacho, al mando o al MAYDAY, comentarios para la revisión y un registro con huella.',
      icon: ['M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8', 'M3 3v5h5', 'M12 7v5l4 2'],
    },
    {
      code: 'M3 · M7',
      name: 'Comunidad',
      title: 'Aviso a los vecinos',
      text: 'Desde la zona dibujada, una página con «Quédese adentro» o «Evacúe ahora» y el punto de encuentro, que se actualiza sola y se comparte con un toque.',
      icon: ['m3 11 18-5v12L3 14v-3z', 'M11.6 16.8a3 3 0 1 1-5.8-1.6'],
    },
  ];
}
