import { booleanAttribute, ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { IonContent, IonRefresher, IonRefresherContent } from '@ionic/angular';

/**
 * Marco de la app con sesión: [tplHeader] arriba, [tplSideNav] a la izquierda, contenido con scroll y [tplTabBar] abajo.
 * - Desde lg: el menú lateral queda fijo (ancho completo o solo íconos) y la barra de pestañas se oculta.
 * - En el celular: el menú lateral es un cajón sobre un velo (sin desenfoque) y se ven las pestañas.
 * El contenido ocupa todo el ancho y es un contenedor (@container): las páginas reparten columnas según el ancho
 * real del contenido (@2xl:, @6xl:…), que cambia con el menú lateral abierto o contraído.
 * Con `refreshable`, deslizar hacia abajo emite `refresh` con la función que cierra el indicador.
 */
@Component({
  selector: 'app-tpl-app-shell',
  imports: [IonContent, IonRefresher, IonRefresherContent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'ion-page bg-background', '(document:keydown.escape)': '$drawerOpen() && $closeDrawer.emit()' },
  template: `
    <ng-content select="[tplHeader]" />

    <div class="relative flex min-h-0 flex-1">
      <!-- Menú lateral fijo (lg+) -->
      <aside class="hidden shrink-0 transition-all duration-300 lg:block" [class]="$collapsed() ? 'w-20' : 'w-64'">
        <ng-content select="[tplSideNav]" />
      </aside>

      <!-- Cajón (celular y tablet) -->
      @if ($drawerOpen()) {
        <div class="bg-scrim fixed inset-0 z-40 animate-fade-in-down lg:hidden" aria-hidden="true" (click)="$closeDrawer.emit()"></div>
        <aside class="pt-safe pb-safe bg-card fixed inset-y-0 left-0 z-50 w-72 shadow-xl lg:hidden" role="dialog" aria-modal="true" aria-label="Menú">
          <ng-content select="[tplDrawer]" />
        </aside>
      }

      <ion-content class="min-w-0 flex-1">
        @if ($refreshable()) {
          <ion-refresher slot="fixed" (ionRefresh)="refresh($event)">
            <ion-refresher-content refreshingText="Actualizando…" />
          </ion-refresher>
        }
        <div class="@container flex w-full flex-col gap-3.5 px-4 pt-4 pb-6 md:px-6 lg:px-8">
          <ng-content />
        </div>
      </ion-content>
    </div>

    <div class="lg:hidden"><ng-content select="[tplTabBar]" /></div>
  `,
})
export class TplAppShellComponent {
  readonly $collapsed = input(false, { alias: 'collapsed', transform: booleanAttribute });
  readonly $drawerOpen = input(false, { alias: 'drawerOpen', transform: booleanAttribute });
  readonly $closeDrawer = output<void>({ alias: 'closeDrawer' });
  /** Muestra el gesto de deslizar hacia abajo para actualizar. */
  readonly $refreshable = input(false, { alias: 'refreshable', transform: booleanAttribute });
  /** Deslizó hacia abajo: quien escucha recarga y llama a `complete` al terminar. */
  readonly $refresh = output<() => void>({ alias: 'refresh' });

  protected refresh(event: Event) {
    const refresher = event.target as HTMLIonRefresherElement;
    this.$refresh.emit(() => void refresher.complete());
  }
}
