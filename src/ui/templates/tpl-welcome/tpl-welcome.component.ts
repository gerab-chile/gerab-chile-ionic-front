import { ChangeDetectionStrategy, Component } from '@angular/core';

/**
 * Bienvenida sobre rojo (celular): [tplBrand] centrado con su texto + [tplFooter] con las acciones.
 * El logo es siempre la versión vertical blanca (docs/diseno/marca.md).
 */
@Component({
  selector: 'app-tpl-welcome',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'ion-page bg-primary text-primary-foreground' },
  template: `
    <main class="pt-safe flex grow flex-col items-center justify-center gap-5.5 px-8 text-center">
      <ng-content select="[tplBrand]" />
    </main>
    <footer class="pb-safe mx-auto w-full max-w-md shrink-0 px-5">
      <div class="flex flex-col gap-3 pb-8"><ng-content select="[tplFooter]" /></div>
    </footer>
  `,
})
export class TplWelcomeComponent {}
