import { inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, EMPTY, exhaustMap } from 'rxjs';
import { RealtimeService } from 'src/app/core/services/realtime';
import { Hydrant } from './hydrants';
import { HydrantsApi } from './hydrants.api';

/** La lista cambia poco: sin conexión en vivo basta consultarla cada 5 min (casi siempre 304). */
const POLL_MS = 5 * 60_000;

/**
 * Los grifos del cuerpo para una pantalla con sesión (la central, el mapa del oficial, el catastro): se piden al abrir y
 * con cada `hydrant.updated` de la sala `hydrants:<tenantId>` (contratos 20 y 22). Sin permiso para verlos
 * (`HYDRANTS_ACCESS`) la lista queda vacía y el mapa sigue sin la capa. Se provee en la pantalla: `providers: [HydrantsStore]`.
 */
@Injectable()
export class HydrantsStore {
  readonly #api = inject(HydrantsApi);
  readonly $hydrants = signal<readonly Hydrant[]>([]);
  readonly $loaded = signal(false);

  constructor() {
    const realtime = inject(RealtimeService);
    realtime
      .watch({ rooms: () => [realtime.tenantRoom('hydrants')], types: ['hydrant.updated'], pollMs: POLL_MS })
      .pipe(
        exhaustMap(() => this.#api.list().pipe(catchError(() => EMPTY))),
        takeUntilDestroyed(),
      )
      .subscribe((hydrants) => {
        this.$hydrants.set(hydrants);
        this.$loaded.set(true);
      });
  }

  find(id: string): Hydrant | null {
    return this.$hydrants().find((hydrant) => hydrant.id === id) ?? null;
  }

  /** Lo que respondió un cambio (estado, edición): se ve al instante, sin esperar el aviso. */
  replace(hydrant: Hydrant) {
    this.$hydrants.update((list) => (list.some((item) => item.id === hydrant.id) ? list.map((item) => (item.id === hydrant.id ? hydrant : item)) : [...list, hydrant]));
  }

  remove(id: string) {
    this.$hydrants.update((list) => list.filter((item) => item.id !== id));
  }

  refresh() {
    this.#api.list().subscribe({ next: (hydrants) => this.$hydrants.set(hydrants), error: () => undefined });
  }
}
