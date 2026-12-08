import { ChangeDetectionStrategy, Component, effect, inject, input, signal } from '@angular/core';
import { IconComponent } from 'src/ui';
import { Exposure } from './after-fire';
import { AfterFireApi } from './after-fire.api';

/**
 * «32 horas de exposición al humo en 2026» (contrato 56): la suma del año en incendios forestales, sin simulacros. Sin
 * exposición no se muestra.
 */
@Component({
  selector: 'app-my-exposure',
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    @if ($exposure(); as e) {
      @if (e.minutes > 0) {
        <section class="bg-card border-border rounded-card material:border-0 material:shadow-xs flex items-start gap-3 border p-4" aria-label="Exposición al humo">
          <app-icon name="wind" [size]="22" class="text-muted-foreground shrink-0" />
          <div class="flex flex-col gap-0.5">
            <p class="text-body-lg font-bold">{{ e.text }}</p>
            <p class="text-body text-muted-foreground">{{ e.incidents }} {{ e.incidents === 1 ? 'incendio' : 'incendios' }}{{ e.withEra ? ' · ' + e.withEra + ' con ERA' : '' }}</p>
          </div>
        </section>
      }
    }
  `,
})
export class MyExposureComponent {
  readonly #api = inject(AfterFireApi);
  readonly year = input(new Date().getFullYear());
  protected readonly $exposure = signal<Exposure | null>(null);

  constructor() {
    effect(() => {
      const year = this.year();
      this.#api.myExposure(year).subscribe({ next: (e) => this.$exposure.set(e), error: () => this.$exposure.set(null) });
    });
  }
}
