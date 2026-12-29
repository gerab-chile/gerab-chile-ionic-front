import { DamagesStore } from 'src/app/shared/after-fire';
import { ResponderPositionsStore } from 'src/app/shared/responder-positions';
import { labelSectorAreas, taskForceMarkInfo, TaskForceStore } from 'src/app/shared/task-force';
import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal } from '@angular/core';
import { tap } from 'rxjs';
import { ActivatedRoute, Router } from '@angular/router';
import { VEHICLE_STATUS_LABELS } from 'src/app/modules/alerts/data-access';
import { AedsStore, nearbyAedIds, toMapAeds } from 'src/app/shared/aeds';
import { HydrantsStore, nearbyIds, toMapHydrants } from 'src/app/shared/hydrants';
import { TacticalMapComponent, TacticalMapStore, TacticalMapWriter } from 'src/app/shared/tactical-map';
import { CommunityAlertsApi, CommunityAlertsSheetComponent, CommunityAlertsStore } from 'src/app/shared/community-alerts';
import { hectaresText, WildfireApi, WildfirePanelComponent, WildfireStore } from 'src/app/shared/wildfire';
import { aedMarkState, ButtonComponent, FormSheetComponent, IconComponent, MapAed, MapHydrant, MapMarker, MapMarkerTone, MapPoint, NoticeComponent, TopBarComponent, SKELETONS } from 'src/ui';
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
  imports: [...SKELETONS, ButtonComponent, CommunityAlertsSheetComponent, FormSheetComponent, IconComponent, NoticeComponent, TacticalMapComponent, TopBarComponent, WildfirePanelComponent],
  providers: [CommunityAlertsApi, CommunityAlertsStore, OfficerPanelStore, HydrantsStore, AedsStore, TacticalMapStore, WildfireStore, TaskForceStore, DamagesStore, ResponderPositionsStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'ion-page bg-background' },
  template: `
    <app-top-bar title="Mapa táctico" backLabel="Panel" (back)="back()" />
    <!-- Contrato 52: la alerta forestal pendiente arriba, y el panel en una hoja. -->
    @if (wildfire.$pending()[0]; as alert) {
      <app-notice class="mx-3 mt-2" variant="critical" icon="triangle-alert" title="Alerta forestal">
        <span class="flex flex-wrap items-center gap-2">
          <span class="grow">{{ alert.text }}</span>
          <button app-button type="button" variant="outline" (click)="acknowledge(alert.id)">
            <app-icon name="check" [size]="18" />
            Visto
          </button>
        </span>
      </app-notice>
    }
    <div class="flex items-center gap-2 px-3 py-2">
      <button app-button type="button" [variant]="wildfire.$active() ? 'tonal' : 'text'" (click)="$panelOpen.set(true)">
        <app-icon name="flame" [size]="20" />
        {{ wildfire.$active() ? 'Forestal · ' + $hectares() : 'Modo forestal' }}
      </button>
    </div>
    @if ($center(); as center) {
      <app-tactical-map
        [damages]="damages.$items()"
            [responders]="responders.$shapes()"
        [focus]="responders.$focus()"
        class="min-h-0 flex-1"
        label="Mapa táctico de la emergencia"
        [center]="center"
        [map]="$map()"
        [markers]="$markers()"
        [hydrants]="$hydrants()"
        [aeds]="$aeds()"
        [vehiclePoints]="$vehiclePoints()"
        [wildfire]="wildfire.$wildfire()"
        [perimeterPreview]="wildfire.$preview()"
        [writer]="writer"
        [markInfo]="$markInfo()"
        (markInfoAction)="openTaskForce()"
        [communityAlerts]="alerts.$byMark()"
        [canAlert]="$alertable()"
        (communityAlert)="$alertMarkId.set($event); $alertOpen.set(true)" />
    } @else if (store.$panel()) {
      <app-notice class="m-4" variant="info">Esta emergencia no tiene un punto en el mapa.</app-notice>
    } @else {
      <div class="flex-1 p-4" role="status"><span class="sr-only">Cargando el mapa…</span><app-skeleton size="3xl" shape="card" /></div>
    }
    <!-- T-151 · contrato 72: quien tiene el mando avisa a los vecinos de una zona dibujada. -->
    <app-community-alerts-sheet [incidentId]="$alertOpen() ? incidentId() : null" [markId]="$alertMarkId()" [drill]="!!store.$panel()?.incident?.isDrill" (dismiss)="$alertOpen.set(false)" />
    <app-form-sheet [open]="$panelOpen()" title="Modo forestal" [autofocus]="false" (dismiss)="$panelOpen.set(false)">
      <app-wildfire-panel editable />
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$panelOpen.set(false)">Cerrar</button>
      </ng-container>
    </app-form-sheet>
  `,
})
export class OfficerMapComponent {
  readonly #router = inject(Router);
  readonly #route = inject(ActivatedRoute);
  readonly store = inject(OfficerPanelStore);
  protected readonly tactical = inject(TacticalMapStore);
  protected readonly alerts = inject(CommunityAlertsStore);
  protected readonly $alertOpen = signal(false);
  protected readonly $alertMarkId = signal<string | null>(null);
  /** Avisa quien tiene el mando, mientras la emergencia sigue en curso (el cierre operativo termina los avisos). */
  protected readonly $alertable = computed(() => this.store.$isCommander() && ['ACTIVE', 'CONTROLLED', 'WITHDRAWING'].includes(this.store.$panel()?.incident.status ?? ''));
  readonly #taskForce = inject(TaskForceStore);
  /** Contrato 53: las zonas de los sectores rotuladas y su ficha al tocarlas. */
  protected readonly $map = computed(() => labelSectorAreas(this.tactical.$map(), this.#taskForce.$taskForce()));
  protected readonly $markInfo = computed(() => taskForceMarkInfo(this.#taskForce.$taskForce(), this.tactical.$map()?.marks ?? []));
  protected readonly wildfire = inject(WildfireStore);
  readonly #wildfireApi = inject(WildfireApi);
  protected readonly $panelOpen = signal(false);
  protected readonly $hectares = computed(() => hectaresText(this.wildfire.$wildfire()?.perimeter?.hectares ?? null));
  /** El oficial marca con la API (`incidents:command`); la hoja muestra el error si no se pudo. */
  protected readonly writer: TacticalMapWriter = {
    save: (draft) => this.tactical.save(draft),
    remove: (mark) => this.tactical.remove(mark.id),
    wind: (wind) => this.tactical.wind(wind),
    drop: (airAssetId, point) => this.#wildfireApi.drop(this.incidentId(), airAssetId, point).pipe(tap(() => this.wildfire.reload())),
  };

  readonly incidentId = input.required<string>();
  /** Contrato 58: `?responder=` de «Ver en el mapa». */
  readonly responder = input<string>();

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

  /** «Abrir en la fuerza de tarea»: el tablero de mando, en esa vista. */
  protected openTaskForce() {
    void this.#router.navigate(['..', 'board'], { relativeTo: this.#route, queryParams: { view: 'taskForce' } });
  }

  /** Contrato 56: la capa «Daños». */
  protected readonly damages = inject(DamagesStore);
  /** Contrato 57: la capa «Voluntarios». */
  protected readonly responders = inject(ResponderPositionsStore);

  constructor() {
    effect(() => this.store.connect(this.incidentId()));
    effect(() => this.tactical.connect(this.incidentId()));
    effect(() => this.alerts.connect(this.incidentId()));
    effect(() => this.#taskForce.connect(this.incidentId()));
    effect(() => this.wildfire.connect(this.incidentId()));
    effect(() => this.damages.connect(this.incidentId()));
    effect(() => this.responders.connect(this.incidentId()));
    effect(() => this.responders.$selectedId.set(this.responder() ?? null));
  }

  protected acknowledge(alertId: string) {
    this.wildfire.acknowledge(alertId).subscribe({ error: () => undefined });
  }

  back() {
    void this.#router.navigate(['..'], { relativeTo: this.#route });
  }
}
