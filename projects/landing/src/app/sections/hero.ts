import { ChangeDetectionStrategy, Component } from '@angular/core';
import { APP_LINKS } from '../ui/links';

/** Provisorio: se rediseña cuando llegue el diseño. */
@Component({
  selector: 'lnd-hero',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section id="inicio" class="mx-auto max-w-6xl px-4 py-24 text-center">
      <h1 class="text-4xl font-bold tracking-tight sm:text-5xl">Gerab</h1>
      <p class="text-muted-foreground mx-auto mt-4 max-w-xl">Próximamente.</p>
      <a [href]="links.signUp" class="bg-primary text-primary-foreground mt-8 inline-block rounded-lg px-5 py-2.5">Comenzar</a>
    </section>
  `,
})
export class Hero {
  readonly links = APP_LINKS;
}
