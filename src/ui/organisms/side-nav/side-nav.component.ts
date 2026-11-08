import { booleanAttribute, ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { BrandComponent, IconComponent } from '../../atoms';

/**
 * `permission`: código que hace visible la entrada (lo filtra quien arma el menú).
 * `cta`: acción principal (botón rojo), como «Nueva emergencia».
 */
export type SideNavItem = Readonly<{ label: string; icon: string; route: string; permission?: string | readonly string[]; cta?: boolean }>;
export type SideNavGroup = Readonly<{ label: string; items: SideNavItem[] }>;

/**
 * Menú lateral de módulos. `collapsed` deja solo los íconos (el nombre queda como título y etiqueta accesible).
 * Lo coloca la plantilla tpl-app-shell: fijo a la izquierda en pantallas anchas y como cajón en el celular.
 */
@Component({
  selector: 'app-side-nav',
  imports: [RouterLink, RouterLinkActive, IconComponent, BrandComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'bg-card border-border flex h-full flex-col border-r' },
  template: `
    @if ($showBrand()) {
      <!-- Logo horizontal con eslogan: mínimo 240 px (marca.md). -->
      <div class="border-border shrink-0 border-b px-6 py-5">
        <span class="flex dark:hidden"><app-brand variant="horizontal-color" [width]="240" /></span>
        <span class="hidden dark:flex"><app-brand variant="horizontal-negativo" [width]="240" /></span>
      </div>
    }
    <nav id="side-nav" class="flex grow flex-col gap-4 overflow-y-auto px-3 py-4" aria-label="Módulos">
      @for (group of $groups(); track group.label) {
        <div class="flex flex-col gap-1">
          @if (!$collapsed()) {
            <span class="text-label text-muted-foreground px-3 pb-1 uppercase">{{ group.label }}</span>
          } @else {
            <span class="bg-border mx-3 mb-1 h-px" aria-hidden="true"></span>
          }
          @for (item of group.items; track item.route) {
            <a
              [routerLink]="item.route"
              routerLinkActive
              #rla="routerLinkActive"
              [attr.aria-current]="rla.isActive ? 'page' : null"
              [attr.title]="$collapsed() ? item.label : null"
              [attr.aria-label]="$collapsed() ? item.label : null"
              class="text-body flex min-h-touch items-center gap-3 rounded-xl px-3 transition-colors"
              [class]="itemClass(item, rla.isActive)"
              [class.justify-center]="$collapsed()"
              (click)="$navigate.emit()">
              <app-icon [name]="item.icon" [size]="22" [strokeWidth]="rla.isActive || item.cta ? 2.4 : 1.8" />
              @if (!$collapsed()) {
                <span class="truncate">{{ item.label }}</span>
              }
            </a>
          }
        </div>
      }
    </nav>

    @if ($showCollapse()) {
      <button
        type="button"
        class="text-caption text-muted-foreground border-border flex min-h-touch shrink-0 items-center gap-3 border-t px-6"
        [class.justify-center]="$collapsed()"
        [class.px-0]="$collapsed()"
        [attr.aria-label]="$collapsed() ? 'Expandir menú' : 'Contraer menú'"
        (click)="$toggleCollapse.emit()">
        <app-icon [name]="$collapsed() ? 'chevrons-right' : 'chevrons-left'" [size]="20" />
        @if (!$collapsed()) {
          Contraer
        }
      </button>
    }
  `,
})
export class SideNavComponent {
  readonly $groups = input.required<SideNavGroup[]>({ alias: 'groups' });
  readonly $collapsed = input(false, { alias: 'collapsed', transform: booleanAttribute });
  readonly $showCollapse = input(true, { alias: 'showCollapse', transform: booleanAttribute });
  /** Logo de GERAB arriba (cajón del celular). */
  readonly $showBrand = input(false, { alias: 'showBrand', transform: booleanAttribute });
  /** Se eligió un módulo (el cajón del celular se cierra). */
  readonly $navigate = output<void>({ alias: 'navigate' });
  readonly $toggleCollapse = output<void>({ alias: 'toggleCollapse' });

  protected itemClass(item: SideNavItem, active: boolean): string {
    if (item.cta) return 'bg-primary text-primary-foreground font-bold active:brightness-90';
    return active ? 'bg-primary-muted text-primary-muted-foreground font-bold' : 'text-muted-foreground active:bg-muted';
  }
}
