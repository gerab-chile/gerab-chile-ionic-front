import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, EMPTY, exhaustMap, merge, Observable, Subject, tap } from 'rxjs';
import { RealtimeService } from 'src/app/core/services/realtime';
import { AlertMaydayResponseDto } from 'src/app/core/api/operations/models';
import { alertIsOpen, ResponderAlert } from './responder-positions';
import { ResponderPositionsApi } from './responder-positions.api';

/**
 * «Alertas del personal» de una emergencia (contrato 58): inmovilidad, fuera del sector y SOS, abiertas primero. Se pide
 * al conectar y con cada `responder-alert.updated` de la sala `responders:<id>`; cada 60 s como respaldo. Lo usan el
 * oficial, la central y la tablet de mando.
 */
@Injectable()
export class ResponderAlertsStore {
  readonly #api = inject(ResponderPositionsApi);
  readonly #incidentId = signal<string | null>(null);
  readonly #reload = new Subject<void>();
  /** Un id de MAYDAY por alerta: si se reintenta, el backend no declara dos. */
  readonly #maydayIds = new Map<string, string>();

  readonly $alerts = signal<readonly ResponderAlert[]>([]);
  readonly $open = computed(() => this.$alerts().filter(alertIsOpen));
  readonly $now = signal(Date.now());

  constructor() {
    const realtime = inject(RealtimeService);
    const room = () => (this.#incidentId() ? `responders:${this.#incidentId()}` : '');
    const ticks = realtime.watch({ rooms: () => [room()], types: ['responder-alert.updated'], pollMs: 60_000 });
    merge(ticks, this.#reload)
      .pipe(
        exhaustMap(() => {
          const id = this.#incidentId();
          if (!id) return EMPTY;
          return this.#api.alerts(id, 'OPEN').pipe(
            tap((alerts) => this.$alerts.set(alerts)),
            // Sin permiso o sin señal: la lista queda como estaba.
            catchError(() => EMPTY),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe();
    // «sin moverse hace N min» avanza con la hora.
    const timer = setInterval(() => this.$now.set(Date.now()), 30_000);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  connect(incidentId: string) {
    if (incidentId === this.#incidentId()) return;
    this.#incidentId.set(incidentId);
    this.$alerts.set([]);
    this.#reload.next();
  }

  reload() {
    this.#reload.next();
  }

  /** «Está bien»: cierra la alerta con la nota; en un SOS, el MAYDAY sigue hasta que el mando lo termine. */
  close(alert: ResponderAlert, note: string | null): Observable<ResponderAlert> {
    return this.#api.closeAlert(alert.incidentId, alert.id, note).pipe(tap((closed) => this.#replace(closed)));
  }

  /** «Declarar MAYDAY» con la persona, su última posición y su sector. */
  mayday(alert: ResponderAlert): Observable<AlertMaydayResponseDto> {
    let id = this.#maydayIds.get(alert.id);
    if (!id) {
      id = crypto.randomUUID();
      this.#maydayIds.set(alert.id, id);
    }
    return this.#api.alertMayday(alert.incidentId, alert.id, id).pipe(tap((result) => this.#replace(result.alert)));
  }

  #replace(alert: ResponderAlert) {
    this.$alerts.update((list) => list.map((item) => (item.id === alert.id ? alert : item)).filter(alertIsOpen));
  }
}
