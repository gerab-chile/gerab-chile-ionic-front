import { computed, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, EMPTY, switchMap } from 'rxjs';
import { RealtimeService } from 'src/app/core/services/realtime';
import { COMMUNITY_ALERT_KINDS, CommunityAlert } from './community-alerts';
import { CommunityAlertsApi } from './community-alerts.api';

const POLL_MS = 60_000;

/**
 * Los avisos a la comunidad de una emergencia, para marcar en el mapa táctico las zonas con aviso vigente
 * («Aviso: Quédese adentro»). Se provee en la pantalla con `CommunityAlertsApi` y se conecta con `connect(id)`.
 */
@Injectable()
export class CommunityAlertsStore {
  readonly #api = inject(CommunityAlertsApi);
  readonly #incidentId = signal<string | null>(null);
  readonly $alerts = signal<readonly CommunityAlert[]>([]);

  /** markId → «Aviso: Quédese adentro», solo los vigentes. */
  readonly $byMark = computed<ReadonlyMap<string, string>>(
    () => new Map(this.$alerts().filter((a) => a.status === 'ACTIVE').map((a) => [a.markId, `Aviso: ${COMMUNITY_ALERT_KINDS[a.kind].title}`])),
  );

  constructor() {
    inject(RealtimeService)
      .watch({ rooms: () => [this.#incidentId() ? `incident:${this.#incidentId()}` : ''], types: ['community-alert.updated', 'incident.updated'], pollMs: POLL_MS })
      .pipe(
        switchMap(() => {
          const id = this.#incidentId();
          return id ? this.#api.list(id).pipe(catchError(() => EMPTY)) : EMPTY;
        }),
        takeUntilDestroyed(),
      )
      .subscribe((alerts) => this.$alerts.set(alerts));
  }

  connect(incidentId: string | null) {
    if (incidentId === this.#incidentId()) return;
    this.#incidentId.set(incidentId);
    this.$alerts.set([]);
    if (incidentId) this.#api.list(incidentId).pipe(catchError(() => EMPTY)).subscribe((alerts) => this.$alerts.set(alerts));
  }
}
