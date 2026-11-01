import { effect, Injectable, signal } from '@angular/core';

const COLLAPSED_KEY = 'gerab.side-nav-collapsed';

/** Estado del menú lateral: contraído (pantallas anchas, se recuerda) y cajón abierto (celular). */
@Injectable({ providedIn: 'root' })
export class MenuService {
  readonly $collapsed = signal(this.#load());
  readonly $drawerOpen = signal(false);

  constructor() {
    effect(() => {
      try {
        localStorage.setItem(COLLAPSED_KEY, String(this.$collapsed()));
      } catch {
        /* sin almacenamiento: no se recuerda */
      }
    });
  }

  /** Botón de menú del navbar: en pantallas anchas contrae o expande; en el celular abre el cajón. */
  toggle() {
    if (window.matchMedia('(min-width: 64rem)').matches) this.$collapsed.update((collapsed) => !collapsed);
    else this.$drawerOpen.update((open) => !open);
  }

  closeDrawer() {
    this.$drawerOpen.set(false);
  }

  #load(): boolean {
    try {
      return localStorage.getItem(COLLAPSED_KEY) === 'true';
    } catch {
      return false;
    }
  }
}
