import { ChangeDetectionStrategy, Component, computed, effect, inject, input } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { ThemeService } from 'src/app/core/services/theme.service';
import { VEHICLE_STATUS_LABELS } from 'src/app/modules/alerts/data-access';
import { environment } from 'src/environments/environment';
import { AedsStore, nearbyAedIds, toMapAeds } from 'src/app/shared/aeds';
import { HydrantsStore, nearbyIds, toMapHydrants } from 'src/app/shared/hydrants';
import { aedMarkState, MapAed, MapComponent, MapHydrant, MapMarker, MapMarkerTone, NoticeComponent, TopBarComponent, SKELETONS} from 'src/ui';
import { OfficerPanelStore } from '../../data-access';

const TONE: Record<string, MapMarkerTone> = { ALERTED: 'warning', EN_ROUTE: 'warning', ON_SCENE: 'alarm', LEAVING_SCENE: 'neutral', IN_STATION: 'success', OUT_OF_SERVICE: 'inactive' };

/**
 * «Mapa» del panel del oficial: la emergencia, los carros con su última posición (se actualiza cada 5 s) y los grifos
 * (contrato 20) y los desfibriladores (contrato 31): todos los del cuerpo si el cargo puede verlos y, si no, los
 * cercanos que trae la emergencia.
 */
@Component({
  selector: 'app-officer-map',
  imports: [...SKELETONS, MapComponent, NoticeComponent, TopBarComponent],
  providers: [OfficerPanelStore, HydrantsStore, AedsStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'ion-page bg-background' },
  template: `
    <app-top-bar title="Mapa de la emergencia" backLabel="Panel" (back)="back()" />
    @if ($center(); as center) {
      <app-map class="min-h-0 flex-1" label="Mapa de la emergencia" [tilesUrl]="tilesUrl" [dark]="$dark()" [center]="center" [zoom]="15" [markers]="$markers()" [hydrants]="$hydrants()" [aeds]="$aeds()" />
    } @else if (store.$panel()) {
      <app-notice class="m-4" variant="info">Esta emergencia no tiene un punto en el mapa.</app-notice>
    } @else {
      <div class="flex-1 p-4" role="status"><span class="sr-only">Cargando el mapa…</span><app-skeleton size="3xl" shape="card" /></div>
    }
  `,
})
export class OfficerMapComponent {
  readonly #router = inject(Router);
  readonly #route = inject(ActivatedRoute);
  readonly #theme = inject(ThemeService);
  readonly store = inject(OfficerPanelStore);

  readonly incidentId = input.required<string>();

  protected readonly tilesUrl = environment.mapTilesUrl;
  protected readonly $dark = computed(() => this.#theme.$resolvedMode() === 'dark');
  protected readonly $center = computed(() => this.store.$panel()?.incident.location ?? null);
  readonly #catalog = inject(HydrantsStore);
  protected readonly $hydrants = computed<MapHydrant[]>(() => {
    const nearby = this.store.$panel()?.incident.nearbyHydrants;
    const highlighted = nearbyIds(nearby);
    if (this.#catalog.$hydrants().length) return toMapHydrants(this.#catalog.$hydrants(), highlighted);
    return [...(nearby?.hydrants ?? []), ...(nearby?.nearestOutside ? [nearby.nearestOutside] : [])].map((hydrant) => ({ id: hydrant.id, point: hydrant.location, code: hydrant.code, status: hydrant.status, highlighted: true }));
  });
  readonly #aedCatalog = inject(AedsStore);
  protected readonly $aeds = computed<MapAed[]>(() => {
    const nearby = this.store.$panel()?.incident.nearbyAeds;
    const highlighted = nearbyAedIds(nearby);
    if (this.#aedCatalog.$aeds().length) return toMapAeds(this.#aedCatalog.$aeds(), null, highlighted);
    return [...(nearby?.aeds ?? []), ...(nearby?.nearestOutside ? [nearby.nearestOutside] : [])].map((aed) => ({ id: aed.id, point: aed.location, name: aed.name, state: aedMarkState(aed), highlighted: true }));
  });
  protected readonly $markers = computed<MapMarker[]>(() => {
    const incident = this.store.$panel()?.incident;
    if (!incident?.location) return [];
    const type = incident.confirmedType ?? incident.type ?? incident.preliminaryType;
    const markers: MapMarker[] = [{ id: incident.id, kind: 'incident', point: incident.location, label: '!', title: type ? `${type.code} ${type.name}` : 'Emergencia', tone: 'alarm' }];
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
    effect(() => this.store.connect(this.incidentId()));
  }

  back() {
    void this.#router.navigate(['..'], { relativeTo: this.#route });
  }
}
