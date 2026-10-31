import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** Logo de Gerab. Provisorio: se reemplaza por el SVG de marca cuando llegue el diseño. */
@Component({
  selector: 'app-gerab-logo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'inline-flex items-center gap-2' },
  template: `
    <span class="bg-primary text-primary-foreground grid size-8 place-items-center rounded-lg font-bold">G</span>
    @if ($withWordmark()) {
      <span class="text-foreground text-lg font-semibold tracking-tight">Gerab</span>
    }
  `,
})
export class GerabLogoComponent {
  readonly $withWordmark = input(true, { alias: 'withWordmark' });
}
