import { computed, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, forkJoin, of, switchMap } from 'rxjs';
import { RealtimeService } from 'src/app/core/services/realtime';
import { ContingencyApi, ContingencyQueue, ContingencyState, GeneralCall, MajorEvent } from 'src/app/shared/contingency';

/** Sin conexión al tiempo real, cada 15 s: la cola cambia rápido en una contingencia. */
const POLL_MS = 15_000;

/**
 * Lo de la contingencia que ve la central (contrato 40), de las dos series: la real y la de simulacro. Se vuelve a pedir
 * con cada aviso del cuerpo (`contingency.updated`, la cola, el llamado general y los eventos) y cada 15 s sin conexión.
 */
@Injectable()
export class CentralContingencyStore {
  readonly #api = inject(ContingencyApi);

  readonly $real = signal<ContingencyState | null>(null);
  readonly $drill = signal<ContingencyState | null>(null);
  /** La serie que se mira: la real, salvo que solo haya una de simulacro o se elija. */
  readonly $series = signal<'real' | 'drill'>('real');
  readonly $isDrill = computed(() => this.$series() === 'drill');
  readonly $state = computed(() => (this.$isDrill() ? this.$drill() : this.$real()));
  readonly $active = computed(() => this.$state()?.active ?? null);
  readonly $queue = signal<ContingencyQueue | null>(null);
  readonly $calls = signal<readonly GeneralCall[]>([]);
  readonly $call = computed(() => this.$calls().find((call) => call.isDrill === this.$isDrill()) ?? null);
  readonly $events = signal<readonly MajorEvent[]>([]);
  readonly $failed = signal(false);
  #picked = false;

  constructor() {
    const realtime = inject(RealtimeService);
    realtime
      .watch({ rooms: () => [realtime.tenantRoom()], types: ['contingency.updated', 'contingency.queue-updated', 'general-call.updated', 'major-event.updated'], pollMs: POLL_MS })
      .pipe(
        switchMap(() => this.#load()),
        takeUntilDestroyed(),
      )
      .subscribe((result) => this.#apply(result));
  }

  /** Las dos series y, de la que se mira, la cola y los eventos. Si solo hay una de simulacro, se mira esa. */
  #load() {
    return forkJoin({
      real: this.#api.state(false),
      drill: this.#api.state(true),
      calls: this.#api.generalCalls().pipe(catchError(() => of([] as GeneralCall[]))),
    }).pipe(
      switchMap((states) => {
        if (!states.real.active && states.drill.active && this.$series() === 'real' && !this.#picked) this.$series.set('drill');
        const drill = this.$series() === 'drill';
        return forkJoin({
          states: of(states),
          queue: this.#api.queue(drill).pipe(catchError(() => of(null))),
          events: this.#api.majorEvents(drill).pipe(catchError(() => of([] as MajorEvent[]))),
        });
      }),
      catchError(() => of(null)),
    );
  }

  #apply(result: Readonly<{ states: Readonly<{ real: ContingencyState; drill: ContingencyState; calls: GeneralCall[] }>; queue: ContingencyQueue | null; events: MajorEvent[] }> | null) {
    if (!result) return this.$failed.set(true);
    this.$failed.set(false);
    this.$real.set(result.states.real);
    this.$drill.set(result.states.drill);
    this.$calls.set(result.states.calls);
    this.$queue.set(result.queue);
    this.$events.set(result.events);
  }

  /** Cambiar de serie a mano (real o simulacro). */
  pick(series: 'real' | 'drill') {
    this.#picked = true;
    this.$series.set(series);
    this.refresh();
  }

  refresh() {
    this.#load().subscribe((result) => this.#apply(result));
  }
}
