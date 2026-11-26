import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { catchError, map, of, switchMap } from 'rxjs';
import { RealtimeService } from 'src/app/core/services/realtime';
import { clockTime } from 'src/app/modules/dispatch/data-access/dispatch-labels';
import { ButtonComponent, ChipComponent, DrillBannerComponent, HeadingComponent, IconComponent, NoticeComponent, SKELETONS, TplTabletUnitComponent, UnitHeaderComponent } from 'src/ui';
import { CommandDeviceStore, CommandTabletApi, CommandTabletIncident } from '../../data-access';

/** Sin conexión al tiempo real, la lista se consulta cada 15 s; con conexión, cada 60 s de respaldo. */
const POLL_MS = 15_000;

/**
 * Las emergencias activas del cuerpo en la tablet de mando (contrato 37), la más nueva primero. Con una sola, entra
 * directo (salvo que el oficial haya vuelto a propósito). Elegir una lleva a «¿Quién eres?», o a la pantalla de mando si
 * ya hay una sesión abierta en ella.
 */
@Component({
  selector: 'app-command-incidents',
  imports: [...SKELETONS, ButtonComponent, ChipComponent, DrillBannerComponent, HeadingComponent, IconComponent, NoticeComponent, TplTabletUnitComponent, UnitHeaderComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-tpl-tablet-unit>
      <app-unit-header tplHeader [tenantName]="device.$pairing()?.tenantName ?? 'el cuerpo'" code="Mando" [title]="device.$pairing()?.name ?? 'Tablet de mando'" [detail]="device.$pairing()?.tenantName ?? null" />
      <h1 app-heading level="alarm-title">Emergencias activas</h1>
      @if ($error()) {
        <app-notice variant="critical">No hay conexión. La tablet sigue intentando.</app-notice>
      }
      <ul class="flex flex-col gap-3">
        @for (incident of $incidents(); track incident.id) {
          <li class="bg-card border-border rounded-card flex flex-wrap items-center gap-5 border p-5">
            <span class="text-status-code w-24 shrink-0 font-mono">{{ incident.type?.code ?? number(incident) }}</span>
            <div class="flex min-w-0 grow flex-col gap-1">
              <p class="text-card-title font-bold">{{ incident.type?.name ?? title(incident) }}</p>
              @if (incident.isDrill) {
                <app-drill-banner compact class="self-start" />
              }
              <p class="text-body-lg">{{ incident.address ?? 'Punto marcado en el mapa' }}</p>
              <p class="text-body text-muted-foreground">{{ number(incident) }} · desde las {{ clock(incident.createdAt) }} · {{ incident.commander ? 'A cargo: ' + incident.commander.name : 'Sin nadie a cargo' }}</p>
            </div>
            @if (incident.activeMaydays) {
              <app-chip variant="critical" dot class="text-body! shrink-0">{{ incident.activeMaydays === 1 ? 'MAYDAY activo' : incident.activeMaydays + ' MAYDAY activos' }}</app-chip>
            }
            <button app-button type="button" size="lg" (click)="open(incident)">
              <app-icon name="layout-grid" [size]="22" />
              {{ device.$session()?.incidentId === incident.id ? 'Volver al mando' : 'Entrar' }}
            </button>
          </li>
        } @empty {
          <li>
            @if ($loading()) {
              <app-list-skeleton [rows]="2" action label="Cargando las emergencias…" />
            } @else {
              <p class="text-body-lg text-muted-foreground">Sin emergencias activas. La lista se actualiza sola.</p>
            }
          </li>
        }
      </ul>
    </app-tpl-tablet-unit>
  `,
})
export class CommandIncidentsComponent {
  readonly #api = inject(CommandTabletApi);
  readonly #router = inject(Router);
  protected readonly device = inject(CommandDeviceStore);

  protected readonly $incidents = signal<readonly CommandTabletIncident[]>([]);
  protected readonly $loading = signal(true);
  protected readonly $error = signal(false);

  constructor() {
    // Al volver desde la pantalla de mando, no entra sola otra vez.
    let auto = !(this.#router.getCurrentNavigation()?.extras.state?.['stay'] ?? history.state?.stay);
    inject(RealtimeService)
      .watch({ rooms: () => [], pollMs: POLL_MS })
      .pipe(
        switchMap(() =>
          this.#api.incidents().pipe(
            map((incidents) => ({ incidents, failed: false })),
            catchError(() => of({ incidents: null, failed: true })),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe(({ incidents, failed }) => {
        this.$loading.set(false);
        this.$error.set(failed);
        if (!incidents) return;
        this.$incidents.set(incidents);
        const session = this.device.$session();
        // Una sesión de una emergencia que ya no está activa no sirve.
        if (session && !incidents.some((incident) => incident.id === session.incidentId)) this.device.clearSession();
        if (auto && incidents.length === 1) this.open(incidents[0]!);
        auto = false;
      });
  }

  protected open(incident: CommandTabletIncident) {
    const session = this.device.$session();
    void this.#router.navigate(session?.incidentId === incident.id ? ['/command', incident.id] : ['/command', incident.id, 'who']);
  }

  protected number(incident: CommandTabletIncident): string {
    return incident.isDrill ? `S-${incident.number}` : `N° ${incident.number}`;
  }

  protected title(incident: CommandTabletIncident): string {
    return incident.isDrill ? `Simulacro S-${incident.number}` : `Emergencia N° ${incident.number}`;
  }

  protected clock(iso: string): string {
    return clockTime(iso);
  }
}
