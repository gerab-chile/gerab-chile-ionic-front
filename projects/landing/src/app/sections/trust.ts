import { ChangeDetectionStrategy, Component } from '@angular/core';
import { UI } from '../ui/classes';

const CREST =
  'border-inactive text-inactive font-mono grid size-10.5 shrink-0 place-items-center rounded-full border-2 border-dashed text-center text-micro leading-none';
const DOC = 'bg-card border-border absolute w-4/5 rounded-xl border p-4.5 shadow-2xl transition duration-700 sm:p-6';

/** El cuerpo primero, datos y seguridad, y el precio por cuerpo. */
@Component({
  selector: 'lnd-trust',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    <section [class]="ui.section" aria-labelledby="first-title">
      <div [class]="ui.wrap + ' group grid items-center gap-8 lg:grid-cols-2 lg:gap-22'">
        <div class="min-w-0">
          <span [class]="ui.eyebrow" data-reveal>El cuerpo primero</span>
          <h2 id="first-title" [class]="ui.h2 + ' mt-4.5'" data-split>
            GERAB es la herramienta. La institución es tu cuerpo.
          </h2>
          <div class="mt-7 grid gap-3.5">
            @for (rule of rules; track rule; let i = $index) {
            <div class="flex gap-3.5" data-reveal [style.--d]="0.05 + i * 0.07 + 's'">
              <b class="text-caption text-primary w-7 shrink-0 pt-0.5 font-mono">0{{ i + 1 }}</b>
              <p>{{ rule }}</p>
            </div>
            }
          </div>
        </div>
        <div class="h-90 sm:h-100 lg:h-110 relative" data-reveal="scale" aria-hidden="true">
          @for (doc of docs; track doc.title; let i = $index) {
          <div
            [class]="
              doc_ +
              ' ' +
              (i === 0
                ? 'top-7.5 left-0 -rotate-5 group-hover:-translate-x-3.5 group-hover:translate-y-2.5 group-hover:-rotate-8'
                : 'top-0 right-0 rotate-3 group-hover:translate-x-2.5 group-hover:-translate-y-1.5 group-hover:rotate-5')
            ">
            <div class="border-night flex items-center gap-3 border-b-2 pb-2.5">
              <span [class]="crest">INSIG-<br />NIA</span>
              <div>
                <b class="font-display text-xl">Cuerpo de Bomberos</b><br /><span class="text-micro font-mono">{{
                  doc.title
                }}</span>
              </div>
            </div>
            @for (line of doc.lines; track $index) {
            <i
              class="bg-paper mt-2.5 block h-2 rounded"
              [class]="$index % 3 === 2 ? 'w-3/5' : $index % 2 === 1 ? 'w-4/5' : 'w-full'"></i>
            }
            <div class="text-inactive mt-6.5 text-micro text-right">Generado con GERAB</div>
          </div>
          }
        </div>
      </div>
    </section>

    <section [class]="ui.section + ' pt-0 sm:pt-0 lg:pt-0'" aria-labelledby="sec-title">
      <div [class]="ui.wrap">
        <div [class]="ui.head">
          <span [class]="ui.eyebrow" data-reveal>Datos y seguridad</span>
          <h2 id="sec-title" [class]="ui.h2" data-split>Lo que pasa en la emergencia queda registrado.</h2>
        </div>
        <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          @for (item of security; track item.title; let i = $index) {
          <div class="border-night border-t-3 grid content-start gap-2.5 pt-5" data-reveal [style.--d]="i * 0.08 + 's'">
            <svg
              class="text-primary size-7.5"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true">
              @for (d of item.icon; track d) {
              <path [attr.d]="d" />
              }
            </svg>
            <h3 class="font-display text-2xl font-bold leading-tight">{{ item.title }}</h3>
            <p class="text-body text-muted-foreground">{{ item.text }}</p>
          </div>
          }
        </div>
      </div>
    </section>

    <section [class]="ui.section + ' pt-0 sm:pt-0 lg:pt-0'" aria-labelledby="price-title">
      <div [class]="ui.wrap">
        <div
          class="lnd-price-glow bg-primary text-primary-foreground relative grid items-center gap-8 overflow-hidden rounded-3xl p-7 sm:p-10 lg:grid-cols-2 lg:p-14"
          data-reveal="scale">
          <div>
            <h2 id="price-title" class="font-display text-4xl font-bold leading-none sm:text-5xl lg:text-6xl">
              Un precio por cuerpo.
            </h2>
            <p class="mt-3.5 max-w-lg opacity-90">
              No cobramos por usuario: todos los voluntarios, oficiales y centralistas del cuerpo usan GERAB sin costo
              adicional.
            </p>
          </div>
          <ul class="relative z-10 m-0 grid list-none gap-2.5 p-0">
            @for (item of price; track item) {
            <li
              class="bg-night/20 before:bg-alarm before:size-2 flex items-center gap-2.5 rounded-lg px-3.5 py-3 before:block before:shrink-0 before:rounded-full">
              {{ item }}
            </li>
            }
          </ul>
        </div>
      </div>
    </section>
  `,
})
export class Trust {
  protected readonly ui = UI;
  protected readonly crest = CREST;
  protected readonly doc_ = DOC;
  protected readonly rules = [
    'Partes, reportes y certificados llevan la insignia y el nombre de tu cuerpo en el encabezado.',
    'GERAB aparece solo al pie, como «Generado con GERAB».',
    'Se respeta la jerarquía del cuerpo y el carácter voluntario del servicio.',
  ];
  protected readonly docs = [
    { title: 'Certificado de asistencia', lines: [0, 1, 2, 3] },
    { title: 'Parte de emergencia N° 0412', lines: [0, 1, 2, 3, 4, 5] },
  ];
  protected readonly security = [
    {
      title: 'Cada cuerpo, aislado',
      text: 'Los datos de un cuerpo no se cruzan con los de otro. Al pedir apoyo, el otro cuerpo ve solo lo de esa emergencia. Una prueba automática lo revisa en cada cambio.',
      icon: ['M12 3 4.5 6v5.5c0 4.6 3.2 8.3 7.5 9.5 4.3-1.2 7.5-4.9 7.5-9.5V6Z'],
    },
    {
      title: 'Hora y autor',
      text: 'Nada se borra. Una corrección es una enmienda nueva, con quién la hizo y cuándo.',
      icon: ['M3 12a9 9 0 1 0 18 0a9 9 0 1 0-18 0', 'M12 7v5l3 2'],
    },
    {
      title: 'Archivos privados',
      text: 'Partes, fotos y firmas se abren con enlaces de corta duración, solo para quien tiene permiso.',
      icon: ['M7 11h10a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-6a2 2 0 0 1 2-2Z', 'M8 11V7a4 4 0 0 1 8 0v4'],
    },
    {
      title: 'Funciona sin señal',
      text: 'La tablet y el celular del oficial guardan cada evento y lo envían al recuperar la conexión.',
      icon: [
        'M2 2l20 20M8.5 16.4a5 5 0 0 1 7 0M5 12.9a10 10 0 0 1 5.2-2.8M19 12.9a10 10 0 0 0-2.3-1.6M2 8.8a15 15 0 0 1 4.2-2.6M22 8.8A15 15 0 0 0 10.7 5M12 20h.01',
      ],
    },
  ];
  protected readonly price = [
    'Celulares Android e iOS, tablets y computador',
    'Claves y tipos de emergencia de tu cuerpo',
    'Acompañamiento en la puesta en marcha',
  ];
}
