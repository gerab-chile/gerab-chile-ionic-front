import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { IconComponent } from '../../atoms';

export type TabBarItem = Readonly<{ label: string; icon: string; route: string }>;

/**
 * Barra de pestañas inferior del celular. Sin efecto vidrio.
 * iOS: ícono relleno y texto rojo en la activa. Android y web: píldora tonal detrás del ícono.
 */
@Component({
  selector: 'app-tab-bar',
  imports: [RouterLink, RouterLinkActive, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block shrink-0' },
  template: `
    <nav
      class="pb-safe bg-muted ios:bg-background ios:border-t ios:border-border flex justify-around px-1"
      aria-label="Navegación principal">
      @for (item of $items(); track item.route) {
        <a
          [routerLink]="item.route"
          routerLinkActive
          #rla="routerLinkActive"
          [attr.aria-current]="rla.isActive ? 'page' : null"
          class="text-micro text-muted-foreground ios:pt-1.5 ios:pb-1 ios:gap-0.5 flex min-h-touch w-19 flex-col items-center justify-center gap-1 py-3"
          [class]="rla.isActive ? 'text-foreground ios:text-accent font-bold' : ''">
          <span
            class="ios:h-auto ios:w-auto ios:bg-transparent flex h-8 w-16 items-center justify-center rounded-full"
            [class.bg-primary-muted]="rla.isActive"
            [class.text-primary-muted-foreground]="rla.isActive">
            <app-icon [name]="item.icon" [size]="24" [strokeWidth]="rla.isActive ? 2.4 : 1.8" />
          </span>
          {{ item.label }}
        </a>
      }
    </nav>
  `,
})
export class TabBarComponent {
  readonly $items = input.required<TabBarItem[]>({ alias: 'items' });
}
