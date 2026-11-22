import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { catchError, of, switchMap, timer } from 'rxjs';
import { readApiError } from 'src/app/core/utils';
import { ButtonComponent, DrillBannerComponent, HeadingComponent, IconComponent, NoticeComponent, SKELETONS, TplTabletUnitComponent, UnitHeaderComponent } from 'src/ui';
import { clockTime, CrewCandidate, CrewSelection, distanceLabel, FACT_LABELS, SelfDispatchIncident, UnitDeviceStore, UnitStore, VEHICLE_TYPE_LABELS, VehicleTabletApi } from '../../data-access';
import { UnitAlarmComponent } from '../../ui/unit-alarm.component';

/**
 * Salida libre (contrato 10, decisión 5): con `dispatchMode = SELF_DISPATCH` la tablet lista las emergencias abiertas
 * sin este carro (`GET /vehicle-tablet/incidents`, cada 5 s) y permite salir a una. El despacho lo crea la tablet al
 * salir (`SELF_DEPART`, con su propio id), también sin señal.
 */
@Component({
  selector: 'app-unit-incidents',
  imports: [DrillBannerComponent, ...SKELETONS, ButtonComponent, HeadingComponent, IconComponent, NoticeComponent, RouterLink, TplTabletUnitComponent, UnitAlarmComponent, UnitHeaderComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let state = $state();
    @if ($chosen(); as chosen) {
      <app-unit-alarm
        [vehicleCode]="state?.vehicle?.code ?? ''"
        [incident]="chosen.incident"
        [distanceMeters]="chosen.incident.distanceMeters"
        [otherVehicles]="$others()"
        [candidates]="$candidates()"
        [alertedAt]="chosen.at"
        [now]="$now()"
        [vehiclePosition]="$position()"
        canGoBack
        (depart)="depart(chosen.incident, $event)"
        (back)="$chosen.set(null)" />
    } @else {
      <app-tpl-tablet-unit>
        <app-unit-header tplHeader [tenantName]="$tenantName()" [code]="state?.vehicle?.code ?? ''" [title]="$title()" [detail]="state?.vehicle?.station?.name ?? null" status="Salida libre" statusVariant="warning" />
        <div class="flex items-center justify-between gap-3">
          <h1 app-heading level="alarm-title">Emergencias activas</h1>
          <a app-button variant="outline" routerLink="/unit">Volver</a>
        </div>
        @if ($error()) {
          <app-notice variant="critical">{{ $error() }}</app-notice>
        }
        <ul class="flex flex-col gap-3">
          @for (incident of $incidents(); track incident.id) {
            <li class="bg-card border-border rounded-card flex flex-wrap items-center gap-5 border p-5">
              <span class="text-status-code w-24 shrink-0 font-mono">{{ incident.type?.code ?? (incident.isDrill ? 'S-' : 'N° ') + incident.number }}</span>
              <div class="flex min-w-0 grow flex-col gap-1">
                <p class="text-card-title font-bold">{{ incident.type?.name ?? (incident.isDrill ? 'Simulacro S-' : 'Emergencia N° ') + incident.number }}</p>
                @if (incident.isDrill) {
                  <app-drill-banner compact class="self-start" />
                }
                <p class="text-body-lg">{{ incident.address ?? 'Punto marcado en el mapa' }}</p>
                <p class="text-body text-muted-foreground">{{ summary(incident) }}</p>
              </div>
              <button app-button type="button" variant="alarm" size="lg" (click)="choose(incident)">
                <app-icon name="truck" [size]="22" />
                Salir a esta emergencia
              </button>
            </li>
          } @empty {
            <li>
              @if ($loading()) {
                <app-list-skeleton [rows]="3" action label="Cargando las emergencias…" />
              } @else {
                <span class="text-body-lg text-muted-foreground">No hay emergencias activas sin {{ state?.vehicle?.code ?? 'este carro' }}.</span>
              }
            </li>
          }
        </ul>
      </app-tpl-tablet-unit>
    }
  `,
})
export class UnitIncidentsComponent {
  readonly #api = inject(VehicleTabletApi);
  readonly #store = inject(UnitStore);
  readonly #device = inject(UnitDeviceStore);
  readonly #router = inject(Router);

  protected readonly $state = this.#store.$state;
  protected readonly $now = this.#store.$now;
  protected readonly $position = this.#store.$position;
  protected readonly $chosen = signal<{ incident: SelfDispatchIncident; at: string } | null>(null);
  protected readonly $tenantName = computed(() => this.#device.$pairing()?.tenantName ?? '');
  protected readonly $title = computed(() => {
    const vehicle = this.$state()?.vehicle;
    return vehicle ? `${VEHICLE_TYPE_LABELS[vehicle.type]}${vehicle.companyNumber ? ` · ${vehicle.companyNumber}ª Compañía` : ''}` : '';
  });

  readonly #list = rxResource({
    stream: () => timer(0, 5000).pipe(switchMap(() => this.#api.incidents().pipe(catchError((error) => of({ error }))))),
  });
  protected readonly $loading = computed(() => this.#list.value() === undefined);
  protected readonly $incidents = computed(() => {
    const value = this.#list.value();
    return Array.isArray(value) ? (value as readonly SelfDispatchIncident[]) : [];
  });
  protected readonly $error = computed(() => {
    const value = this.#list.value();
    if (!value || Array.isArray(value)) return null;
    const { code, status } = readApiError((value as { error: unknown }).error);
    if (code === 'SELF_DISPATCH_NOT_ALLOWED') return 'El cuerpo despacha por central: las alarmas llegan solas a la tablet.';
    return status === 0 ? 'No hay conexión. La lista se actualiza al recuperarla.' : 'No se pudieron cargar las emergencias.';
  });
  protected readonly $others = computed(() => (this.$chosen()?.incident.dispatchedVehicles ?? []).map((vehicle) => ({ code: vehicle.code, status: 'EN_ROUTE' as const, statusAt: this.$chosen()!.at, etaMinutes: null, arrivalAt: null })));

  /**
   * Sin despacho no llegan `crewCandidates` (el contrato los trae dentro de `dispatch`): por ahora la tablet ofrece a
   * los maquinistas que están en el cuartel. Pendiente de acordar con el backend.
   */
  protected readonly $candidates = computed<CrewCandidate[]>(() => {
    const state = this.$state();
    if (!state) return [];
    return state.drivers
      .filter((driver) => driver.state === 'AT_STATION' || driver.firefighterId === state.driver?.firefighterId)
      .map((driver) => ({
        firefighterId: driver.firefighterId,
        name: driver.name,
        initials: driver.initials,
        tags: ['DRIVER'],
        checkedInAt: driver.since,
        isAssignedDriver: driver.firefighterId === state.driver?.firefighterId,
        onOtherVehicle: false,
      }));
  });

  constructor() {
    // Ya hay una salida en curso: la tablet vuelve a su pantalla.
    if (this.#store.$dispatch()) void this.#router.navigate(['/unit'], { replaceUrl: true });
  }

  protected choose(incident: SelfDispatchIncident) {
    this.$chosen.set({ incident, at: new Date().toISOString() });
  }

  protected depart(incident: SelfDispatchIncident, crew: CrewSelection[]) {
    this.#store.selfDepart(incident, crew);
    void this.#router.navigate(['/unit'], { replaceUrl: true });
  }

  protected summary(incident: SelfDispatchIncident): string {
    const parts = [
      `Desde ${clockTime(incident.createdAt)}`,
      incident.distanceMeters === null ? null : distanceLabel(incident.distanceMeters),
      incident.facts.map((fact) => FACT_LABELS[fact]).join(', ') || null,
      incident.dispatchedVehicles.length ? `Van ${incident.dispatchedVehicles.map((vehicle) => vehicle.code).join(', ')}` : 'Ningún carro todavía',
    ];
    return parts.filter(Boolean).join(' · ');
  }
}
