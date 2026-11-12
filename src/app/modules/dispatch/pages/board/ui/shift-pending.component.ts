import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, forkJoin, of, switchMap } from 'rxjs';
import { RealtimeService } from 'src/app/core/services/realtime';
import { IconComponent, SectionLabelComponent, SKELETONS} from 'src/ui';
import { VehicleLogsApi, VehicleLogSummary } from '../../../data-access';

const REFRESH_MS = 30_000;

/**
 * «Pendientes del turno» de la central en reposo (escritorio-03): por ahora, las bitácoras de los carros sin cerrar y por
 * validar (contrato 10, punto 12), con los carros. Cada fila lleva a Material mayor › Bitácoras. Los partes por cerrar y
 * las tomas de datos llegan con M7.
 */
@Component({
  selector: 'app-shift-pending',
  imports: [...SKELETONS, IconComponent, RouterLink, SectionLabelComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'bg-card border-border rounded-card flex flex-col gap-2 border p-4' },
  template: `
    <app-section-label>Pendientes del turno</app-section-label>
    @for (row of $rows(); track row.status) {
      <a class="hover:bg-muted -mx-2 flex min-h-touch items-center gap-4 rounded-lg px-2 py-1.5" routerLink="/dispatch/material/logs" [queryParams]="{ status: row.status }">
        <span class="text-card-title text-warning w-8 shrink-0 font-mono" [class.text-muted-foreground]="!row.logs.length">{{ row.logs.length }}</span>
        <span class="flex min-w-0 grow flex-col">
          <b class="text-body">{{ row.title }}</b>
          <span class="text-caption text-muted-foreground truncate">{{ vehicles(row.logs) }}</span>
        </span>
        <app-icon name="chevron-right" [size]="20" class="text-muted-foreground shrink-0" />
      </a>
    } @empty {
      @if ($failed()) {
        <p class="text-body text-muted-foreground" role="status">No pudimos cargar los pendientes.</p>
      } @else {
        <app-list-skeleton [rows]="3" icon label="Cargando los pendientes…" />
      }
    }
  `,
})
export class ShiftPendingComponent {
  readonly #api = inject(VehicleLogsApi);
  readonly #lists = signal<{ open: VehicleLogSummary[]; pending: VehicleLogSummary[] } | null>(null);
  protected readonly $failed = signal(false);

  protected readonly $rows = computed(() => {
    const lists = this.#lists();
    if (!lists) return [];
    return [
      { status: 'OPEN', title: 'Bitácoras sin cerrar', logs: lists.open },
      { status: 'PENDING_VALIDATION', title: 'Bitácoras por validar', logs: lists.pending },
    ];
  });

  constructor() {
    const realtime = inject(RealtimeService);
    realtime
      .watch({ rooms: () => [realtime.tenantRoom()], types: ['vehicle-log.changed'], pollMs: REFRESH_MS })
      .pipe(
        switchMap(() => forkJoin({ open: this.#api.list('OPEN'), pending: this.#api.list('PENDING_VALIDATION') }).pipe(catchError(() => of(null)))),
        takeUntilDestroyed(),
      )
      .subscribe((lists) => {
        this.$failed.set(!lists);
        if (lists) this.#lists.set(lists);
      });
  }

  /** «B-2, R-3 y BX-5», sin repetir carros. */
  protected vehicles(logs: readonly VehicleLogSummary[]): string {
    const codes = [...new Set(logs.map((log) => log.vehicleCode))];
    return codes.length ? new Intl.ListFormat('es', { type: 'conjunction' }).format(codes) : 'Ninguna';
  }
}
