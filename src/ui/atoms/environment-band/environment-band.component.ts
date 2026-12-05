import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/**
 * Banda de ambiente (Anexo A del manual de marca · A5): develop y local se reconocen en un segundo, en todas las
 * pantallas. Carbón sobre diagonales amarillas, sin botón para cerrarla. Va fija arriba de todo, en la raíz de la app;
 * los estilos de html.has-env-band (src/styles.css) hacen que la app parta bajo ella. En producción no se usa.
 */
@Component({
  selector: 'app-environment-band',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class:
      'bg-hazard text-env-hazard-ink h-env-band fixed inset-x-0 top-0 z-50 flex items-center justify-center font-sans text-micro leading-none font-bold tracking-widest uppercase select-none',
    role: 'note',
    '[attr.aria-label]': '$long()',
  },
  template: `
    <span class="md:hidden" aria-hidden="true">{{ $short() }}</span>
    <span class="hidden md:inline" aria-hidden="true">{{ $long() }}</span>
  `,
})
export class EnvironmentBandComponent {
  readonly $env = input.required<'local' | 'develop'>({ alias: 'env' });
  protected readonly $short = computed(() => (this.$env() === 'local' ? 'Local' : 'Develop'));
  protected readonly $long = computed(() => `Ambiente ${this.$short()} · Datos de prueba`);
}
