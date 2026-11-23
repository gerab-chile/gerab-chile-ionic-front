import { inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, EMPTY, exhaustMap } from 'rxjs';
import { RealtimeService } from 'src/app/core/services/realtime';
import { Aed } from './aeds';
import { AedsApi } from './aeds.api';

const POLL_MS = 5 * 60_000;

/**
 * Los desfibriladores del cuerpo para una pantalla con sesión (la central, el oficial, el catastro): se piden al abrir y
 * con cada `aed.updated` de la sala del cuerpo (contrato 31). Sin permiso para verlos la lista queda vacía y el mapa
 * sigue sin la capa. Se provee en la pantalla: `providers: [AedsStore]`.
 */
@Injectable()
export class AedsStore {
  readonly #api = inject(AedsApi);
  readonly $aeds = signal<readonly Aed[]>([]);
  readonly $loaded = signal(false);

  constructor() {
    const realtime = inject(RealtimeService);
    realtime
      .watch({ rooms: () => [realtime.tenantRoom()], types: ['aed.updated'], pollMs: POLL_MS })
      .pipe(
        exhaustMap(() => this.#api.list().pipe(catchError(() => EMPTY))),
        takeUntilDestroyed(),
      )
      .subscribe((aeds) => {
        this.$aeds.set(aeds);
        this.$loaded.set(true);
      });
  }

  find(id: string): Aed | null {
    return this.$aeds().find((aed) => aed.id === id) ?? null;
  }

  replace(aed: Aed) {
    this.$aeds.update((list) => (list.some((item) => item.id === aed.id) ? list.map((item) => (item.id === aed.id ? aed : item)) : [...list, aed]));
  }

  remove(id: string) {
    this.$aeds.update((list) => list.filter((item) => item.id !== id));
  }

  refresh() {
    this.#api.list().subscribe({ next: (aeds) => this.$aeds.set(aeds), error: () => undefined });
  }
}
