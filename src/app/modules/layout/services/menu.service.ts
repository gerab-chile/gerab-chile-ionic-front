import { Injectable, signal } from '@angular/core';
import { Menu } from 'src/app/core/constants/menu';
import { MenuItem } from 'src/app/core/models/menu.model';

@Injectable({ providedIn: 'root' })
export class MenuService {
  readonly $showSidebar = signal(true);
  readonly $showMobileMenu = signal(false);
  readonly $pagesMenu = signal<MenuItem[]>(Menu.pages);

  toggleSidebar() {
    this.$showSidebar.update((show) => !show);
  }

  toggleMobileMenu() {
    this.$showMobileMenu.update((show) => !show);
  }
}
