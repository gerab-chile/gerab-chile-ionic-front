import { ChangeDetectionStrategy, Component } from '@angular/core';
import { APP_LINKS } from '../ui/links';

/** Provisorio: la landing todavía no tiene diseño en docs/diseno; usa la marca y los tokens. */
@Component({
  selector: 'lnd-hero',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section id="inicio" class="mx-auto flex max-w-3xl flex-col items-center gap-6 px-4 py-24 text-center">
      <img src="assets/brand/gerab-vertical-color.svg" alt="GERAB · Siempre 0-9" class="block h-auto w-52 dark:hidden" />
      <img src="assets/brand/gerab-vertical-negativo.svg" alt="GERAB · Siempre 0-9" class="hidden h-auto w-52 dark:block" />
      <h1 class="font-display text-alarm-title font-bold text-balance">
        Alarmas, disponibilidad y bitácora de tu cuerpo de bomberos, en tu bolsillo.
      </h1>
      <a [href]="links.welcome" class="bg-primary text-primary-foreground text-body-lg rounded-full px-6 py-4 font-bold">Ingresar a GERAB</a>
    </section>
  `,
})
export class Hero {
  readonly links = APP_LINKS;
}
