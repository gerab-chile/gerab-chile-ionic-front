import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';

type RefreshHandler = () => Promise<unknown>;

/**
 * «Deslizar hacia abajo para actualizar» en el celular. El marco de la app (tpl-app-shell) muestra el gesto solo si la
 * pantalla abierta registró qué recargar, con `registerPullToRefresh` en su constructor; al salir de la pantalla se quita.
 */
@Injectable({ providedIn: 'root' })
export class PullToRefreshService {
  readonly #handler = signal<RefreshHandler | null>(null);
  readonly $enabled = computed(() => !!this.#handler());

  set(handler: RefreshHandler | null) {
    this.#handler.set(handler);
  }

  get current(): RefreshHandler | null {
    return this.#handler();
  }

  /** Recarga; nunca falla (el error ya lo muestra la pantalla). */
  async run(): Promise<void> {
    await this.#handler()?.().catch(() => undefined);
  }
}

/** En el constructor de una pantalla: qué recargar al deslizar hacia abajo (termina cuando llega la respuesta). */
export function registerPullToRefresh(handler: RefreshHandler) {
  const service = inject(PullToRefreshService);
  service.set(handler);
  inject(DestroyRef).onDestroy(() => {
    if (service.current === handler) service.set(null);
  });
}
