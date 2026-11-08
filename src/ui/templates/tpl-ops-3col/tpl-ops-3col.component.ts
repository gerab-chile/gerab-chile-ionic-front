import { ChangeDetectionStrategy, Component } from '@angular/core';
import { IonContent } from '@ionic/angular';

/**
 * Central de alarmas en escritorio (docs/diseno/pantallas/escritorio/escritorio-0*). Sigue el modo claro o noche
 * elegido, como todas las pantallas (el mockup está en noche). Espacios: [tplHeader] (app-central-header), [tplList] (columna izquierda,
 * opcional), contenido al centro y [tplDetail] a la derecha. Bajo xl las columnas se apilan.
 */
@Component({
  selector: 'app-tpl-ops-3col',
  imports: [IonContent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'ion-page bg-background text-foreground' },
  template: `
    <ng-content select="[tplHeader]" />
    <ion-content>
      <div class="flex min-h-full flex-col gap-5 p-5 xl:flex-row xl:items-stretch">
        <aside class="flex min-w-0 flex-col gap-4 empty:hidden xl:flex-2"><ng-content select="[tplList]" /></aside>
        <main class="flex min-w-0 flex-col gap-4 xl:flex-5"><ng-content /></main>
        <aside class="flex min-w-0 flex-col gap-3.5 xl:flex-4"><ng-content select="[tplDetail]" /></aside>
      </div>
    </ion-content>
  `,
})
export class TplOps3colComponent {}
