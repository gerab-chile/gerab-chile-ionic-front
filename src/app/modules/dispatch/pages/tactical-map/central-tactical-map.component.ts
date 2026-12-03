import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { catchError, EMPTY, exhaustMap, merge, Subject } from 'rxjs';
import { RealtimeService } from 'src/app/core/services/realtime';
import { WhoamiService } from 'src/app/core/services/whoami';
import { VEHICLE_STATUS_LABELS } from 'src/app/modules/alerts/data-access';
import { AedsStore, nearbyAedIds, toMapAeds } from 'src/app/shared/aeds';
import { incidentTitle } from 'src/app/shared/drills';
import { HydrantsStore, nearbyIds, toMapHydrants } from 'src/app/shared/hydrants';
import { TacticalMapComponent, TacticalMapStore, TacticalMapWriter } from 'src/app/shared/tactical-map';
import { WildfireApi, WildfirePanelComponent, WildfireStore } from 'src/app/shared/wildfire';
import { tap } from 'rxjs';
import { ButtonComponent, CentralHeaderComponent, IconComponent, MapAed, MapHydrant, MapMarker, MapMarkerTone, MapPoint, NoticeComponent, SKELETONS } from 'src/ui';
import { DispatchBoardApi, IncidentDetail } from '../../data-access';

const TONE: Record<string, MapMarkerTone> = { ALERTED: 'warning', EN_ROUTE: 'warning', ON_SCENE: 'alarm', LEAVING_SCENE: 'neutral', IN_STATION: 'success', OUT_OF_SERVICE: 'inactive' };
const POLL_MS = 10_000;

/**
 * Mapa táctico de una emergencia en la central (T-059, contrato 32): se abre desde el detalle («Mapa táctico»). La
 * emergencia, los carros con su posición, grifos y DEA del cuerpo y las marcas compartidas con el viento. La central
 * marca igual que el oficial (`dispatch-center:operate`); lo ven al instante el oficial y las tablets.
 */
@Component({
  selector: 'app-central-tactical-map',
  imports: [...SKELETONS, ButtonComponent, CentralHeaderComponent, IconComponent, NoticeComponent, TacticalMapComponent, WildfirePanelComponent],
  providers: [HydrantsStore, AedsStore, TacticalMapStore, WildfireStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'bg-background text-foreground flex h-dvh flex-col' },
  template: `
    <app-central-header [tenantName]="$tenantName()" [crestUrl]="$crestUrl()" [subtitle]="$subtitle()" homeLink="/dispatch">
      <ng-container centralStatus>
        <button app-button type="button" variant="tonal" (click)="back()">
          <app-icon name="arrow-left" [size]="18" />
          Central
        </button>
      </ng-container>
    </app-central-header>
    <main class="flex min-h-0 flex-1 flex-col gap-4 p-4 lg:flex-row">
      @if ($incident(); as incident) {
        @if (incident.location; as location) {
          <app-tactical-map
            class="rounded-card border-border min-h-96 flex-1 border"
            [label]="'Mapa táctico de la ' + title(incident)"
            [center]="location"
            [map]="tactical.$map()"
            [markers]="$markers()"
            [hydrants]="$hydrants()"
            [aeds]="$aeds()"
            [vehiclePoints]="$vehiclePoints()"
            [wildfire]="wildfire.$wildfire()"
            [perimeterPreview]="wildfire.$preview()"
            [writer]="writer" />
          <!-- Contrato 52: el panel forestal al lado del mapa. -->
          <aside class="bg-card border-border rounded-card flex shrink-0 flex-col overflow-y-auto border p-4 lg:w-96" aria-label="Modo forestal">
            <app-wildfire-panel editable />
          </aside>
        } @else {
          <app-notice variant="info">Esta emergencia no tiene un punto en el mapa.</app-notice>
        }
      } @else if ($failed()) {
        <app-notice variant="critical">No pudimos abrir la emergencia. Revisa la conexión y vuelve a intentarlo.</app-notice>
      } @else {
        <div class="flex-1" role="status"><span class="sr-only">Cargando el mapa…</span><app-skeleton size="3xl" shape="card" /></div>
      }
    </main>
  `,
})
export class CentralTacticalMapComponent {
  readonly #router = inject(Router);
  readonly #api = inject(DispatchBoardApi);
  readonly #whoami = inject(WhoamiService);
  readonly #hydrants = inject(HydrantsStore);
  readonly #aedCatalog = inject(AedsStore);
  protected readonly tactical = inject(TacticalMapStore);
  protected readonly wildfire = inject(WildfireStore);
  readonly #wildfireApi = inject(WildfireApi);

  readonly incidentId = input.required<string>();

  protected readonly $incident = signal<IncidentDetail | null>(null);
  protected readonly $failed = signal(false);
  protected readonly $tenantName = computed(() => this.#whoami.$whoami()?.user.tenantName ?? '');
  protected readonly $crestUrl = computed(() => this.#whoami.$whoami()?.user.tenantLogoUrl ?? null);
  protected readonly $subtitle = computed(() => {
    const incident = this.$incident();
    return incident ? `Mapa táctico · ${this.title(incident)}` : 'Mapa táctico';
  });
  protected readonly writer: TacticalMapWriter = {
    save: (draft) => this.tactical.save(draft),
    remove: (mark) => this.tactical.remove(mark.id),
    wind: (wind) => this.tactical.wind(wind),
    drop: (airAssetId, point) => this.#wildfireApi.drop(this.incidentId(), airAssetId, point).pipe(tap(() => this.wildfire.reload())),
  };

  protected readonly $hydrants = computed<MapHydrant[]>(() => toMapHydrants(this.#hydrants.$hydrants(), nearbyIds(this.$incident()?.nearbyHydrants)));
  protected readonly $aeds = computed<MapAed[]>(() => toMapAeds(this.#aedCatalog.$aeds(), null, nearbyAedIds(this.$incident()?.nearbyAeds)));
  protected readonly $vehiclePoints = computed(() => {
    const points = new Map<string, MapPoint>();
    for (const dispatch of this.$incident()?.dispatches ?? []) if (dispatch.position) points.set(dispatch.vehicleId, { lat: dispatch.position.lat, lng: dispatch.position.lng });
    return points;
  });
  protected readonly $markers = computed<MapMarker[]>(() => {
    const incident = this.$incident();
    if (!incident?.location) return [];
    const markers: MapMarker[] = [{ id: incident.id, kind: 'incident', point: incident.location, label: '!', title: this.title(incident), tone: 'alarm' }];
    for (const dispatch of incident.dispatches) {
      if (!dispatch.position) continue;
      markers.push({
        id: dispatch.id,
        kind: 'vehicle',
        point: { lat: dispatch.position.lat, lng: dispatch.position.lng },
        label: dispatch.vehicleCode,
        title: `${dispatch.vehicleCode} ${VEHICLE_STATUS_LABELS[dispatch.vehicleStatus] ?? ''}`.trim(),
        tone: TONE[dispatch.vehicleStatus] ?? 'neutral',
      });
    }
    return markers;
  });

  constructor() {
    effect(() => this.tactical.connect(this.incidentId()));
    effect(() => this.wildfire.connect(this.incidentId()));
    // La emergencia (carros y su posición) se vuelve a pedir con cada aviso de su sala.
    // El input se lee después de crearse la pantalla: el primer pedido sale cuando ya se conoce la emergencia.
    const id = signal<string | null>(null);
    const opened = new Subject<void>();
    effect(() => {
      id.set(this.incidentId());
      opened.next();
    });
    merge(inject(RealtimeService).watch({ rooms: () => [id() ? `incident:${id()}` : ''], types: ['vehicle.location-updated', 'dispatch.status-changed', 'dispatch.created', 'incident.updated'], pollMs: POLL_MS }), opened)
      .pipe(
        exhaustMap(() => {
          const incidentId = id();
          if (!incidentId) return EMPTY;
          return this.#api.incident(incidentId).pipe(
            catchError(() => {
              this.$failed.set(!this.$incident());
              return EMPTY;
            }),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe((incident) => this.$incident.set(incident));
  }

  protected title(incident: IncidentDetail): string {
    return incidentTitle(incident.number, incident.isDrill);
  }

  protected back() {
    void this.#router.navigate(['/dispatch']);
  }
}
