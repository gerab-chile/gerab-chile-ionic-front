import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { UI } from '../ui/classes';

/** Preguntas frecuentes: una abierta a la vez. */
@Component({
  selector: 'lnd-faq',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    <section id="preguntas" [class]="ui.section" aria-labelledby="faq-title">
      <div [class]="ui.wrap + ' grid gap-8 lg:grid-cols-5 lg:gap-22'">
        <div class="min-w-0 lg:col-span-2">
          <span [class]="ui.eyebrow" data-reveal>Preguntas</span>
          <h2 id="faq-title" [class]="ui.h2 + ' mt-4.5'" data-split>Lo que nos preguntan los cuerpos.</h2>
        </div>
        <div class="min-w-0 lg:col-span-3" data-reveal>
          @for (item of questions; track item.q; let i = $index) {
          <div class="border-border border-t last:border-b">
            <button
              type="button"
              class="font-display py-5.5 flex w-full cursor-pointer items-center justify-between gap-5 border-0 bg-transparent text-left text-2xl font-bold leading-tight lg:text-3xl"
              [attr.aria-expanded]="open() === i"
              [attr.aria-controls]="'faq-' + i"
              (click)="open.set(open() === i ? null : i)">
              {{ item.q }}
              <i
                class="lnd-plus border-night size-8.5 relative shrink-0 rounded-full border-2 transition duration-500"
                [class]="open() === i ? 'bg-night text-paper rotate-180' : ''"
                aria-hidden="true"></i>
            </button>
            <div class="lnd-answer" [id]="'faq-' + i">
              <div class="overflow-hidden">
                <p class="text-muted-foreground pb-5.5 max-w-2xl">{{ item.a }}</p>
              </div>
            </div>
          </div>
          }
        </div>
      </div>
    </section>
  `,
})
export class Faq {
  protected readonly ui = UI;
  protected readonly open = signal<number | null>(null);
  protected readonly questions = [
    {
      q: '¿Reemplaza la radio?',
      a: 'No. La radio sigue siendo el canal de la emergencia. GERAB registra lo que pasa con las mismas claves, para que nadie tenga que reconstruirlo después.',
    },
    {
      q: '¿Qué pasa si no hay señal?',
      a: 'La tablet del carro y el celular del oficial guardan cada evento con su hora real y lo envían en cuanto vuelve la conexión. La alarma al voluntario tiene respaldo por SMS.',
    },
    {
      q: 'Nuestras claves son distintas. ¿Sirve igual?',
      a: 'Sí. Partimos de la plantilla del Consejo de Comandantes de la Región Metropolitana y cada cuerpo ajusta sus claves, subclaves y lo que hace cada una al despacharse.',
    },
    {
      q: '¿Sirve también para la administración?',
      a: 'Sí. La hoja de servicios, las citaciones y actas, los cargos, los cursos, el equipo personal y la tesorería usan los mismos datos de las emergencias, así que la asistencia y los vencimientos se calculan solos.',
    },
    {
      q: '¿Hay que comprar equipos?',
      a: 'No para empezar. Funciona en los celulares de los voluntarios, en un computador para la central y en tablets Android para los carros.',
    },
    {
      q: '¿Cuándo está disponible?',
      a: 'Estamos preparando el piloto con un primer cuerpo: carga de datos, capacitación por perfil, un simulacro y marcha blanca de 4 a 6 semanas. Si tu cuerpo quiere participar, escríbenos.',
    },
  ] as const;
}
