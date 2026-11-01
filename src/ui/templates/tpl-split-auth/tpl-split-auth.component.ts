import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { IonContent } from '@ionic/angular';
import { BrandComponent, DispatchMapComponent, TypewriterComponent } from '../../atoms';

/**
 * Ingreso de escritorio y tablet (docs/diseno/pantallas/ingreso/escritorio-*): panel de marca rojo con el logo vertical
 * blanco sobre un mapa de despacho animado (app-dispatch-map) + formulario. En el celular el panel se reduce a una franja roja con el logo.
 * `brandText`: texto bajo el logo (se escribe letra a letra). Espacios: [tplBrandFooter], contenido (formulario).
 */
@Component({
  selector: 'app-tpl-split-auth',
  imports: [IonContent, BrandComponent, DispatchMapComponent, TypewriterComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'ion-page bg-background' },
  template: `
    <ion-content>
      <div class="flex min-h-full flex-col lg:flex-row">
        <section class="bg-primary text-primary-foreground pt-safe relative flex shrink-0 flex-col overflow-hidden lg:w-2/5 lg:max-w-150">
          <app-dispatch-map [avoid]="brandBlock" />
          <div class="relative flex flex-col items-center px-6 pt-8 pb-6 text-center lg:grow lg:items-start lg:justify-center lg:px-16 lg:text-left">
            <div #brandBlock class="flex flex-col items-center gap-3 lg:items-start lg:gap-5">
              <span class="lg:hidden"><app-brand variant="vertical-blanco" [width]="120" /></span>
              <span class="hidden lg:flex"><app-brand variant="vertical-blanco" [width]="240" /></span>
              <app-typewriter class="text-body max-w-md lg:text-body-lg" [text]="$brandText()" />
            </div>
          </div>
          <div class="text-caption relative hidden items-center gap-2.5 px-16 pb-7 lg:flex"><ng-content select="[tplBrandFooter]" /></div>
        </section>

        <main class="pb-safe flex grow justify-center px-5 py-8 md:px-10 lg:items-center lg:px-16 xl:px-28">
          <div class="@container flex w-full max-w-xl flex-col gap-5.5"><ng-content /></div>
        </main>
      </div>
    </ion-content>
  `,
})
export class TplSplitAuthComponent {
  readonly $brandText = input<string>('', { alias: 'brandText' });
}
