import { MenuItem } from '../models/menu.model';

/** Menú lateral de la app. Cada grupo es una sección del sidebar. */
export class Menu {
  public static pages: MenuItem[] = [
    {
      group: 'General',
      separator: false,
      items: [{ icon: 'dashboard', label: 'Inicio', route: '/dashboard' }],
    },
  ];
}
