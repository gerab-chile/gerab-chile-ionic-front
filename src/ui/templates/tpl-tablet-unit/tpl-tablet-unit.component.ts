import { ChangeDetectionStrategy, Component } from '@angular/core';

/**
 * Tablet del carro (docs/diseno/componentes.md: app-tpl-tablet-unit · `tablet-carro-02..04`, `ingreso/tablet-02..03`):
 * encabezado del carro ([tplHeader]), contenido con su propio scroll y, si hay, una barra de acción abajo ([tplActions])
 * al alcance de la mano.
 */
@Component({
  selector: 'app-tpl-tablet-unit',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'ion-page bg-background text-foreground' },
  template: `
    <ng-content select="[tplHeader]" />
    <div class="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-5"><ng-content /></div>
    <ng-content select="[tplActions]" />
  `,
})
export class TplTabletUnitComponent {}
