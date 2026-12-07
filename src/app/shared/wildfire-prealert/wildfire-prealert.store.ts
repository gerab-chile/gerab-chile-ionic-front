import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, EMPTY, exhaustMap, forkJoin, merge, Observable, of, Subject, tap } from 'rxjs';
import { RealtimeService } from 'src/app/core/services/realtime';
import { AvailabilityRequest, Hotspot, HotspotAlerts, InterfaceZoneSummary, localDate, PreventiveGuard, Risk } from './wildfire-prealert';
import { WildfirePrealertApi } from './wildfire-prealert.api';

const POLL_MS = 120_000;

/** Lo que lee cada pantalla: la central lee todo; el inicio de la comandancia, el riesgo, las guardias y los pedidos. */
export type PrealertParts = Readonly<{ risk?: boolean; guards?: boolean; requests?: boolean; hotspots?: boolean; zones?: boolean }>;

/**
 * La prealerta forestal del cuerpo (contrato 55), con sesión: se pide al abrir y con cada `wildfire-prealert.updated` o
 * `interface-zones.updated` de la sala del cuerpo. Se provee en la pantalla y se conecta con `connect(parts)`; una parte
 * que el usuario no puede leer (403) queda en null sin romper las demás.
 */
@Injectable()
export class WildfirePrealertStore {
  readonly #api = inject(WildfirePrealertApi);
  readonly #reload = new Subject<void>();
  readonly #parts = signal<PrealertParts>({});
  readonly $risk = signal<Risk | null>(null);
  /** Hoy y mañana. */
  readonly $guards = signal<readonly PreventiveGuard[]>([]);
  /** Los pedidos de disponibilidad de hoy y de mañana. */
  readonly $requests = signal<readonly AvailabilityRequest[]>([]);
  readonly $hotspotAlerts = signal<HotspotAlerts | null>(null);
  /** Los focos de las últimas 24 horas, para la capa del mapa. */
  readonly $hotspots = signal<readonly Hotspot[]>([]);
  readonly $zones = signal<readonly InterfaceZoneSummary[]>([]);
  readonly $openAlerts = computed(() => (this.$hotspotAlerts()?.alerts ?? []).filter((alert) => alert.status === 'OPEN'));
  readonly $now = signal(Date.now());

  constructor() {
    const realtime = inject(RealtimeService);
    const ticks = realtime.watch({ rooms: () => [realtime.tenantRoom()], types: ['wildfire-prealert.updated', 'interface-zones.updated'], pollMs: POLL_MS });
    merge(ticks, this.#reload)
      .pipe(
        exhaustMap(() => this.#load()),
        takeUntilDestroyed(),
      )
      .subscribe();
    const timer = setInterval(() => this.$now.set(Date.now()), 60_000);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  connect(parts: PrealertParts) {
    this.#parts.set(parts);
    this.#reload.next();
  }

  refresh() {
    this.#reload.next();
  }

  /** Reemplaza una guardia con lo que respondió el backend, sin esperar el evento. */
  putGuard(guard: PreventiveGuard) {
    this.$guards.update((list) => (list.some((g) => g.id === guard.id) ? list.map((g) => (g.id === guard.id ? guard : g)) : [...list, guard]));
  }

  putRequest(request: AvailabilityRequest) {
    this.$requests.update((list) => [...list.filter((r) => r.id !== request.id), request]);
  }

  #load(): Observable<unknown> {
    const parts = this.#parts();
    const soft = <T>(source: Observable<T>, set: (value: T) => void) => source.pipe(tap(set), catchError(() => of(null)));
    const today = localDate(0);
    const tomorrow = localDate(1);
    const calls: Observable<unknown>[] = [];
    if (parts.risk) calls.push(soft(this.#api.risk(), (risk) => this.$risk.set(risk)));
    if (parts.guards) calls.push(soft(this.#api.guards(today, tomorrow), (guards) => this.$guards.set(guards)));
    if (parts.requests)
      calls.push(soft(forkJoin([this.#api.availabilityRequests(today), this.#api.availabilityRequests(tomorrow)]), ([a, b]) => this.$requests.set([...a, ...b])));
    if (parts.hotspots) {
      calls.push(soft(this.#api.hotspotAlerts('OPEN'), (alerts) => this.$hotspotAlerts.set(alerts)));
      calls.push(soft(this.#api.hotspots(24), (hotspots) => this.$hotspots.set(hotspots)));
    }
    if (parts.zones) calls.push(soft(this.#api.zones(), (zones) => this.$zones.set(zones)));
    if (!calls.length) return EMPTY;
    return forkJoin(calls).pipe(tap(() => this.$now.set(Date.now())));
  }
}
