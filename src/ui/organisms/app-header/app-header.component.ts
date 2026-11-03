import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { BrandComponent, CrestComponent, IconComponent } from '../../atoms';

/**
 * Barra superior de la app (app-app-header de docs/diseno/componentes.md): menú + insignia y nombre del cuerpo + logo GERAB.
 * El cuerpo va primero. Logo: símbolo en el celular (espacio reducido) y «tablero» desde md (marca.md).
 * Acciones a la derecha como contenido: <button app-icon-button actions …>.
 */
@Component({
  selector: 'app-app-header',
  imports: [IconComponent, CrestComponent, BrandComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'pt-safe bg-card border-border block shrink-0 border-b' },
  template: `
    <div class="flex h-16 items-center gap-2 px-2 md:px-4">
      <button
        type="button"
        class="flex size-touch shrink-0 items-center justify-center rounded-full active:bg-muted"
        [attr.aria-label]="$menuLabel()"
        [attr.aria-expanded]="$menuExpanded()"
        aria-controls="side-nav"
        (click)="$menu.emit()">
        <app-icon name="menu" />
      </button>

      <div class="flex min-w-0 items-center gap-2.5">
        <app-crest [src]="$crestUrl()" [name]="$tenantName()" [size]="36" />
        <div class="flex min-w-0 flex-col">
          <span class="text-body truncate font-bold">{{ $tenantName() }}</span>
          @if ($subtitle()) {
            <span class="text-micro text-muted-foreground truncate">{{ $subtitle() }}</span>
          }
        </div>
      </div>

      <span class="bg-border mx-1 hidden h-8 w-px shrink-0 md:block" aria-hidden="true"></span>
      <a href="/" class="flex shrink-0 items-center" aria-label="GERAB, ir al inicio">
        <span class="flex md:hidden"><app-brand variant="simbolo-color" [height]="28" decorative /></span>
        <span class="hidden md:flex dark:md:hidden"><app-brand variant="tablero-claro" [width]="132" decorative /></span>
        <span class="hidden dark:md:flex"><app-brand variant="tablero-oscuro" [width]="132" decorative /></span>
      </a>

      <div class="ml-auto flex shrink-0 items-center gap-1.5"><ng-content select="[actions]" /></div>
    </div>
  `,
})
export class AppHeaderComponent {
  readonly $tenantName = input.required<string>({ alias: 'tenantName' });
  readonly $crestUrl = input<string | null>(null, { alias: 'crestUrl' });
  /** «2ª Compañía · Cuartel general». */
  readonly $subtitle = input<string | null>(null, { alias: 'subtitle' });
  readonly $menuLabel = input<string>('Abrir menú', { alias: 'menuLabel' });
  readonly $menuExpanded = input<boolean>(false, { alias: 'menuExpanded' });
  readonly $menu = output<void>({ alias: 'menu' });
}
