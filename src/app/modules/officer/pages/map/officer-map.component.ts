import { ChangeDetectionStrategy, Component, computed, effect, inject, input } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { VEHICLE_STATUS_LABELS } from 'src/app/modules/alerts/data-access';
import { AedsStore, nearbyAedIds, toMapAeds } from 'src/app/shared/aeds';
import { HydrantsStore, nearbyIds, toMapHydrants } from 'src/app/shared/hydrants';
import { TacticalMapComponent, TacticalMapStore, TacticalMapWriter } from 'src/app/shared/tactical-map';
import { aedMarkState, MapAed, MapHydrant, MapMarker, MapMarkerTone, MapPoint, NoticeComponent, TopBarComponent, SKELETONS } from 'src/ui';
import { OfficerPanelStore } from '../../data-access';

const TONE: Record<string, MapMarkerTone> = { ALERTED: 'warning', EN_ROUTE: 'warning', ON_SCENE: 'alarm', LEAVING_SCENE: 'neutral', IN_STATION: 'success', OUT_OF_SERVICE: 'inactive' };

/**
 * «Mapa táctico» del panel del oficial (T-059, contrato 32): la emergencia, los carros con su última posición (se
 * actualiza cada 5 s), los grifos (contrato 20) y los desfibriladores (contrato 31), todos los del cuerpo si el cargo
 * puede verlos y, si no, los cercanos que trae la emergencia. Encima, las marcas compartidas y el viento: el oficial
 * marca, mueve y quita, y lo ven al instante la central y las tablets.
 */
@Component({
  selector: 'app-officer-map',
  imports: [...SKELETONS, NoticeComponent, TacticalMapComponent, TopBarComponent],
  providers: [OfficerPanelStore, HydrantsStore, AedsStore, TacticalMapStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'ion-page bg-background' },
  template: `
    <app-top-bar title="Mapa táctico" backLabel="Panel" (back)="back()" />
    @if ($center(); as center) {
      <app-tactical-map
        class="min-h-0 flex-1"
        label="Mapa táctico de la emergencia"
        [center]="center"
        [map]="tactical.$map()"
        [markers]="$markers()"
        [hydrants]="$hydrants()"
        [aeds]="$aeds()"
        [vehiclePoints]="$vehiclePoints()"
        [writer]="writer" />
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
  readonly store = inject(OfficerPanelStore);
  protected readonly tactical = inject(TacticalMapStore);
  /** El oficial marca con la API (`incidents:command`); la hoja muestra el error si no se pudo. */
  protected readonly writer: TacticalMapWriter = {
    save: (draft) => this.tactical.save(draft),
    remove: (mark) => this.tactical.remove(mark.id),
    wind: (wind) => this.tactical.wind(wind),
  };

  readonly incidentId = input.required<string>();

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

  protected readonly $vehiclePoints = computed(() => {
    const points = new Map<string, MapPoint>();
    for (const dispatch of this.store.$panel()?.incident.dispatches ?? []) if (dispatch.position) points.set(dispatch.vehicleId, { lat: dispatch.position.lat, lng: dispatch.position.lng });
    return points;
  });

  constructor() {
    effect(() => this.store.connect(this.incidentId()));
    effect(() => this.tactical.connect(this.incidentId()));
  }

  back() {
    void this.#router.navigate(['..'], { relativeTo: this.#route });
  }
}
