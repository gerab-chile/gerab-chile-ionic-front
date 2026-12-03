import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, EMPTY, exhaustMap, Observable, tap } from 'rxjs';
import { RealtimeService } from 'src/app/core/services/realtime';
import { TacticalGeometry } from '../tactical-map/tactical-map';
import { pendingAlerts, Wildfire } from './wildfire';
import { WildfireApi } from './wildfire.api';

/**
 * El modo forestal de una emergencia para la central, el oficial y la tablet de mando (contrato 52): se pide al abrir y
 * con cada `wildfire.updated` o `wildfire.alert` de la sala `incident:<id>`. Sin el modo activo la vista igual llega,
 * con `mode.active` en false. Se provee en la pantalla junto al `TacticalMapStore`: `connect(id)`.
 */
@Injectable()
export class WildfireStore {
  readonly #api = inject(WildfireApi);
  readonly #incidentId = signal<string | null>(null);
  readonly $wildfire = signal<Wildfire | null>(null);
  /** El modo activo: el mapa muestra las capas y los tipos forestales. */
  readonly $active = computed(() => !!this.$wildfire()?.mode.active);
  /** Las alertas que yo no he marcado «Visto»: la primera se muestra encima de todo. */
  readonly $pending = computed(() => pendingAlerts(this.$wildfire()));
  /** Una versión pasada del perímetro, para verla en el mapa con el deslizador de la línea de tiempo. */
  readonly $preview = signal<TacticalGeometry | null>(null);
  /** Cambia cada 30 s: las zonas de no ingreso se ocultan a su hora sin esperar un evento. */
  readonly $now = signal(Date.now());

  constructor() {
    inject(RealtimeService)
      .watch({ rooms: () => [this.#incidentId() ? `incident:${this.#incidentId()}` : ''], types: ['wildfire.updated', 'wildfire.alert', 'tactical-map.updated'], pollMs: 60_000 })
      .pipe(
        exhaustMap(() => this.#load()),
        takeUntilDestroyed(),
      )
      .subscribe();
    const timer = setInterval(() => this.$now.set(Date.now()), 30_000);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  connect(incidentId: string) {
    if (incidentId === this.#incidentId()) return;
    this.#incidentId.set(incidentId);
    this.$wildfire.set(null);
    this.$preview.set(null);
    this.#load().subscribe();
  }

  reload() {
    this.#load().subscribe();
  }

  setMode(active: boolean, note?: string | null): Observable<Wildfire> {
    return this.#api.setMode(this.#id(), active, note).pipe(tap((wildfire) => this.$wildfire.set(wildfire)));
  }

  acknowledge(alertId: string): Observable<void> {
    return this.#api.acknowledge(this.#id(), alertId).pipe(
      tap(() =>
        this.$wildfire.update((w) => w && { ...w, alerts: w.alerts.map((a) => (a.id === alertId ? { ...a, acknowledged: true, acknowledgedByMe: true } : a)) }),
      ),
    );
  }

  incidentId(): string | null {
    return this.#incidentId();
  }

  #id(): string {
    const id = this.#incidentId();
    if (!id) throw new Error('WildfireStore sin emergencia');
    return id;
  }

  #load(): Observable<unknown> {
    const id = this.#incidentId();
    if (!id) return EMPTY;
    return this.#api.get(id).pipe(
      tap((wildfire) => {
        if (wildfire.incidentId === this.#incidentId()) this.$wildfire.set(wildfire);
      }),
      catchError(() => EMPTY),
    );
  }
}
