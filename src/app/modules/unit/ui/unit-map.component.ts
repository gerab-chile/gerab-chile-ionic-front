import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { ThemeService } from 'src/app/core/services/theme.service';
import { environment } from 'src/environments/environment';
import { FullscreenDirective, FullscreenToggleComponent, IconComponent, MapAed, MapComponent, MapHydrant, MapMarker, MapShape, MapTrack, NearbyAeds } from 'src/ui';
import { HydrantNearby, nearbyIds, toMapHydrants } from 'src/app/shared/hydrants';
import { nearbyAedIds, toMapAeds } from 'src/app/shared/aeds';
import { GeoPoint, UnitAeds, UnitHydrants, UnitStore, UnitTacticalMap } from '../data-access';
import { TACTICAL_LAYERS, toMapShapes } from 'src/app/shared/tactical-map';

const ALL_LAYERS = new Set(TACTICAL_LAYERS.map((layer) => layer.key));

/**
 * Mapa de la salida (decisión del usuario 1: «el mapa nunca desaparece de la tablet»): la emergencia, el carro y la
 * ruta (contrato 30), con «Abrir en Waze» (T-046). La navegación por voz la hace Waze. Encima, los grifos del cuerpo con su estado
 * (contrato 20) y los desfibriladores (contrato 31), también en reposo; tocar uno abre el cambio de su estado.
 */
@Component({
  selector: 'app-unit-map',
  imports: [FullscreenToggleComponent, IconComponent, MapComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'rounded-card border-border relative block min-h-64 overflow-hidden border' },
  hostDirectives: [FullscreenDirective],
  template: `
    <app-map class="absolute! inset-0" [fullscreen]="false" [tilesUrl]="tilesUrl" [dark]="$dark()" [center]="$center()" [zoom]="15" [markers]="$markers()" [hydrants]="$hydrants()" [aeds]="$aeds()" [tracks]="$tracks()" [shapes]="$shapes()" [label]="$label()" (hydrantClick)="catalog.select($event)" (aedClick)="aedCatalog.select($event)" />
    <ng-content />
    <!-- Pantalla completa con «Abrir en Waze» y «Mapa táctico». -->
    <app-fullscreen-toggle />
    @if ($incident(); as incident) {
      <div class="absolute bottom-3 left-3 flex flex-wrap gap-2">
        <a
          class="bg-card text-card-foreground border-border text-body min-h-touch flex items-center gap-2 rounded-full border px-4 font-bold shadow"
          [href]="'https://waze.com/ul?ll=' + incident.lat + ',' + incident.lng + '&navigate=yes'"
          target="_blank"
          rel="noopener">
          <app-icon name="external-link" [size]="18" />
          Abrir en Waze
        </a>
        <button type="button" class="bg-card text-card-foreground border-border text-body min-h-touch flex items-center gap-2 rounded-full border px-4 font-bold shadow" (click)="tactical.$open.set(true)">
          <app-icon name="map" [size]="18" />
          Mapa táctico
          @if ($markCount()) {
            <span class="text-muted-foreground font-mono">· {{ $markCount() }}</span>
          }
        </button>
      </div>
    }
  `,
})
export class UnitMapComponent {
  readonly #theme = inject(ThemeService);
  protected readonly catalog = inject(UnitHydrants);
  protected readonly aedCatalog = inject(UnitAeds);
  protected readonly tactical = inject(UnitTacticalMap);
  /** Las marcas del mapa táctico (contrato 32), todas: el detalle y las capas están en «Mapa táctico». */
  protected readonly $shapes = computed<MapShape[]>(() => toMapShapes(this.tactical.$map()?.marks ?? [], ALL_LAYERS));
  protected readonly $markCount = computed(() => this.tactical.$map()?.marks.length ?? 0);
  /** Cambia una vez por minuto: «abierto ahora» sin redibujar la capa cada segundo. */
  readonly #now = inject(UnitStore).$now;
  readonly #minute = computed(() => Math.floor(this.#now().getTime() / 60_000));
  readonly $incident = input<GeoPoint | null>(null, { alias: 'incident' });
  readonly $incidentLabel = input<string>('Emergencia', { alias: 'incidentLabel' });
  readonly $vehicle = input<GeoPoint | null>(null, { alias: 'vehicle' });
  readonly $vehicleCode = input<string>('', { alias: 'vehicleCode' });
  /** Los cercanos a la emergencia, destacados. */
  readonly $nearby = input<HydrantNearby | null>(null, { alias: 'nearby' });
  /** Los DEA cercanos a la emergencia, destacados. */
  readonly $nearbyAeds = input<NearbyAeds | null>(null, { alias: 'nearbyAeds' });
  readonly $label = input<string>('Mapa de la salida', { alias: 'label' });
  /** La línea de la ruta hasta la emergencia (contrato 30). Encima va la próxima indicación (contenido proyectado). */
  readonly $route = input<readonly GeoPoint[]>([], { alias: 'route' });
  protected readonly $tracks = computed<MapTrack[]>(() => (this.$route().length > 1 ? [{ id: 'route', points: this.$route(), tone: 'info' }] : []));

  protected readonly $hydrants = computed<MapHydrant[]>(() => toMapHydrants(this.catalog.$hydrants(), nearbyIds(this.$nearby())));

  protected readonly $aeds = computed<MapAed[]>(() => toMapAeds(this.aedCatalog.$aeds(), this.aedCatalog.$timeZone(), nearbyAedIds(this.$nearbyAeds()), new Date(this.#minute() * 60_000)));

  protected readonly tilesUrl = environment.mapTilesUrl;
  protected readonly $dark = computed(() => this.#theme.$resolvedMode() === 'dark');
  protected readonly $center = computed<GeoPoint>(() => this.$vehicle() ?? this.$incident() ?? { lat: -39.4523, lng: -72.7747 });
  protected readonly $markers = computed<MapMarker[]>(() => {
    const markers: MapMarker[] = [];
    const incident = this.$incident();
    const vehicle = this.$vehicle();
    if (incident) markers.push({ id: 'incident', kind: 'incident', point: incident, label: '!', title: this.$incidentLabel(), tone: 'alarm' });
    if (vehicle) markers.push({ id: 'vehicle', kind: 'vehicle', point: vehicle, label: this.$vehicleCode(), title: `${this.$vehicleCode()}, este carro`, tone: 'warning' });
    return markers;
  });
}
