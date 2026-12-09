import { inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, EMPTY, exhaustMap, merge, Subject, tap } from 'rxjs';
import { RealtimeService } from 'src/app/core/services/realtime';
import { Damage } from './after-fire';
import { AfterFireApi } from './after-fire.api';

/**
 * Los daños de una emergencia para la capa «Daños» del mapa táctico (contrato 56): se piden al conectar y con cada
 * `damage.updated`. Una emergencia sin modo forestal responde 409 y la capa queda vacía.
 */
@Injectable()
export class DamagesStore {
  readonly #api = inject(AfterFireApi);
  readonly #incidentId = signal<string | null>(null);
  readonly #reload = new Subject<void>();
  readonly $items = signal<readonly Damage[]>([]);

  constructor() {
    const ticks = inject(RealtimeService).watch({ rooms: () => [this.#incidentId() ? `incident:${this.#incidentId()}` : ''], types: ['damage.updated'], pollMs: 120_000 });
    merge(ticks, this.#reload)
      .pipe(
        exhaustMap(() => {
          const id = this.#incidentId();
          if (!id) return EMPTY;
          return this.#api.damages(id).pipe(
            tap((damages) => this.$items.set(damages.items)),
            catchError(() => EMPTY),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe();
  }

  connect(incidentId: string) {
    if (incidentId === this.#incidentId()) return;
    this.#incidentId.set(incidentId);
    this.$items.set([]);
    this.#reload.next();
  }
}
