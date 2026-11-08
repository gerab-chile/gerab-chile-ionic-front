import { ChangeDetectionStrategy, Component } from '@angular/core';

/**
 * Central de alarmas en escritorio (docs/diseno/pantallas/escritorio/escritorio-0*). Sigue el modo claro o noche
 * elegido, como todas las pantallas (el mockup está en noche). Espacios: [tplHeader] (app-central-header), [tplList] (columna izquierda,
 * opcional), contenido al centro y [tplDetail] a la derecha.
 * Desde xl la pantalla no se alarga: cada columna tiene su propio scroll y el centro (el mapa) ocupa el alto disponible.
 * Bajo xl las columnas se apilan y la página entera hace scroll.
 */
@Component({
  selector: 'app-tpl-ops-3col',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'ion-page bg-background text-foreground' },
  template: `
    <ng-content select="[tplHeader]" />
    <div class="min-h-0 flex-1 overflow-y-auto xl:overflow-hidden">
      <div class="flex min-h-full flex-col gap-5 p-5 xl:h-full xl:flex-row xl:items-stretch">
        <aside class="flex min-w-0 flex-col gap-4 empty:hidden xl:flex-2 xl:overflow-y-auto"><ng-content select="[tplList]" /></aside>
        <main class="flex min-w-0 flex-col gap-4 xl:flex-5 xl:overflow-y-auto"><ng-content /></main>
        <aside class="flex min-w-0 flex-col gap-3.5 xl:flex-4 xl:overflow-y-auto"><ng-content select="[tplDetail]" /></aside>
      </div>
    </div>
  `,
})
export class TplOps3colComponent {}
