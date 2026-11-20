import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { ButtonComponent, IconComponent } from 'src/ui';
import { distanceLabel, GeoPoint, TabletDispatch, thousands } from '../data-access';
import { UnitSheetKind } from './unit-event-sheet.component';
import { UnitIncidentNewsComponent } from './unit-incident-news.component';
import { UnitMapComponent } from './unit-map.component';

/**
 * En ruta (`tablet-carro-02`): el mapa con «Abrir en Waze», la distancia, el estado que marca el mando, los eventos
 * críticos, la tarjeta de ataque (grifos cercanos y primeras medidas) y los otros carros; abajo «Dictar», el agua y
 * «LLEGUÉ AL LUGAR» (6-3). Los datos del inmueble y el tiempo estimado llegan cuando haya catastro y proveedor de rutas.
 */
@Component({
  selector: 'app-unit-en-route',
  imports: [ButtonComponent, IconComponent, UnitIncidentNewsComponent, UnitMapComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex min-h-full flex-col gap-4' },
  template: `
    @let dispatch = $dispatch();
    <div class="grid flex-1 gap-5 lg:grid-cols-[1fr_26rem]">
      <app-unit-map class="min-h-80" [incident]="dispatch.incident.location" [incidentLabel]="(dispatch.incident.isDrill ? 'Simulacro S-' : 'Emergencia N° ') + dispatch.incident.number" [vehicle]="$vehiclePosition()" [vehicleCode]="$vehicleCode()" [nearby]="dispatch.incident.nearbyHydrants" />

      <div class="flex flex-col gap-5">
        <div class="flex items-end gap-3">
          @if (dispatch.etaMinutes !== null) {
            <span class="text-alarm-code font-mono">{{ dispatch.etaMinutes }} min</span>
          } @else if (dispatch.distanceMeters !== null) {
            <span class="text-alarm-title font-mono">{{ distance(dispatch.distanceMeters) }}</span>
            <span class="text-body text-muted-foreground pb-1">en línea recta</span>
          }
        </div>
        <p class="text-body-lg">
          <span class="font-bold">{{ dispatch.incident.address ?? 'Punto marcado en el mapa' }}</span>
          @if (dispatch.incident.reference) {
            <br /><span class="text-muted-foreground">{{ dispatch.incident.reference }}</span>
          }
        </p>

        <app-unit-incident-news [dispatch]="dispatch" />
      </div>
    </div>

    <div class="bg-background border-border sticky bottom-0 -mx-5 -mb-5 flex flex-wrap items-center gap-3 border-t px-5 py-4">
      <button app-button type="button" variant="tonal" size="lg" (click)="$openSheet.emit('note')">
        <app-icon name="mic" [size]="22" />
        Dictar
      </button>
      <button app-button type="button" variant="tonal" size="lg" (click)="$openSheet.emit('water')">
        <app-icon name="droplet" [size]="22" />
        {{ $water() }}
      </button>
      <button app-button type="button" variant="text" size="lg" (click)="$openSheet.emit('codes')">Otras claves</button>
      <span class="grow"></span>
      <button app-button type="button" size="xl" class="min-w-80" (click)="$arrived.emit()">
        <app-icon name="map-pin" [size]="26" />
        Llegué al lugar
      </button>
    </div>
  `,
})
export class UnitEnRouteComponent {
  readonly $dispatch = input.required<TabletDispatch>({ alias: 'dispatch' });
  readonly $vehicleCode = input.required<string>({ alias: 'vehicleCode' });
  readonly $vehiclePosition = input<GeoPoint | null>(null, { alias: 'vehiclePosition' });
  readonly $openSheet = output<UnitSheetKind>({ alias: 'openSheet' });
  readonly $arrived = output<void>({ alias: 'arrived' });

  protected readonly distance = distanceLabel;
  protected readonly $water = computed(() => {
    const water = this.$dispatch().water;
    return water.liters === null ? `Agua: ${water.percent} %` : `Agua: ${thousands(water.liters)} L`;
  });
}
