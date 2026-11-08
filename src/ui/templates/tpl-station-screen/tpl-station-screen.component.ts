import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/**
 * Pantalla de pared o tablet fija (marcador del cuartel `lienzo-central/07`, pantalla de disponibilidad `08`):
 * encabezado, una columna lateral fija ([tplAside], a la izquierda o a la derecha) y el contenido. En escritorio cada
 * columna tiene su propio scroll; en pantallas angostas todo se apila.
 */
@Component({
  selector: 'app-tpl-station-screen',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'ion-page bg-background text-foreground' },
  template: `
    <ng-content select="[tplHeader]" />
    <div class="min-h-0 flex-1 overflow-y-auto lg:overflow-hidden">
      <div class="flex min-h-full flex-col gap-5 p-5 lg:h-full lg:items-stretch" [class]="$asideAt() === 'start' ? 'lg:flex-row' : 'lg:flex-row-reverse'">
        <aside class="flex min-w-0 flex-col gap-4 *:shrink-0 lg:w-1/3 lg:max-w-120 lg:shrink-0 lg:overflow-y-auto"><ng-content select="[tplAside]" /></aside>
        <main class="flex min-w-0 flex-1 flex-col gap-4 *:shrink-0 lg:overflow-y-auto"><ng-content /></main>
      </div>
    </div>
  `,
})
export class TplStationScreenComponent {
  readonly $asideAt = input<'start' | 'end'>('start', { alias: 'asideAt' });
}
