import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { arrivalClock, minutesUntil, nextManeuver, routeDistance, routePoints } from 'src/app/shared/routing';
import { ButtonComponent, IconComponent, NoticeComponent, RouteManeuverComponent } from 'src/ui';
import { distanceLabel, GeoPoint, TabletDispatch, thousands, UnitStore } from '../data-access';
import { UnitSheetKind } from './unit-event-sheet.component';
import { UnitIncidentNewsComponent } from './unit-incident-news.component';
import { UnitMapComponent } from './unit-map.component';

/**
 * En ruta (`tablet-carro-02`): el mapa con la ruta, la próxima indicación y «Abrir en Waze»; el tiempo de llegada
 * («4 min · 1,9 km · llegada 01:31», contrato 30), el estado que marca el mando, los eventos críticos, la tarjeta de
 * ataque (grifos cercanos, ficha del lugar y primeras medidas) y los otros carros; abajo «Dictar», el agua y «LLEGUÉ AL
 * LUGAR» (6-3). Sin ruta (sin proveedor o sin señal desde antes de salir), la distancia en línea recta, como antes.
 */
@Component({
  selector: 'app-unit-en-route',
  imports: [ButtonComponent, IconComponent, NoticeComponent, RouteManeuverComponent, UnitIncidentNewsComponent, UnitMapComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex min-h-full flex-col gap-4' },
  template: `
    @let dispatch = $dispatch();
    <div class="grid flex-1 gap-5 lg:grid-cols-[1fr_26rem]">
      <app-unit-map class="min-h-80" [route]="$routePoints()" [incident]="dispatch.incident.location" [incidentLabel]="(dispatch.incident.isDrill ? 'Simulacro S-' : 'Emergencia N° ') + dispatch.incident.number" [vehicle]="$vehiclePosition()" [vehicleCode]="$vehicleCode()" [nearby]="dispatch.incident.nearbyHydrants" [nearbyAeds]="dispatch.incident.nearbyAeds">
        @if ($maneuver(); as next) {
          <app-route-maneuver class="absolute inset-x-3 top-3" [action]="next.maneuver.action" [instruction]="next.maneuver.instruction" [distanceMeters]="next.distanceMeters" />
        }
      </app-unit-map>

      <div class="flex flex-col gap-5">
        <div class="flex items-end gap-3">
          @if ($eta(); as eta) {
            <span class="text-alarm-title font-mono whitespace-nowrap">{{ eta.duration }}</span>
            <span class="flex flex-col whitespace-nowrap">
              <span class="text-body-lg">{{ eta.distance }}</span>
              <span class="text-body text-muted-foreground">llegada {{ eta.arrival }}</span>
            </span>
          } @else if (dispatch.distanceMeters !== null) {
            <span class="text-alarm-title font-mono">{{ distance(dispatch.distanceMeters) }}</span>
            <span class="text-body text-muted-foreground pb-1">en línea recta</span>
          }
        </div>
        <!-- Contrato 41: la central o el mando cambió la dirección después de la salida. -->
        @if ($addressChanged()) {
          <app-notice variant="warning" icon="map-pin" title="Cambió la dirección">
            {{ dispatch.incident.address ?? 'Punto marcado en el mapa' }}{{ dispatch.incident.location ? '. La ruta ya va al punto nuevo.' : '. Quedó sin punto en el mapa: pide la ubicación por radio.' }}
            <button actions app-button type="button" variant="tonal" (click)="seenAddress()">Entendido</button>
          </app-notice>
        }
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

  readonly #now = inject(UnitStore).$now;

  protected readonly distance = distanceLabel;
  /** La ruta del backend (contrato 30): se recalcula cada 60 s; entre medio, los minutos se descuentan desde `arrivalAt`. */
  protected readonly $eta = computed(() => {
    const dispatch = this.$dispatch();
    const route = dispatch.route;
    const arrivalAt = route?.arrivalAt ?? dispatch.arrivalAt;
    const minutes = minutesUntil(arrivalAt, this.#now().getTime()) ?? dispatch.etaMinutes;
    if (minutes === null || !arrivalAt) return null;
    // «4 min»; sobre una hora, «3 h 13 min».
    const duration = minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
    return { duration, distance: route ? routeDistance(route.distanceMeters) : '', arrival: arrivalClock(arrivalAt) };
  });
  protected readonly $routePoints = computed(() => {
    const route = this.$dispatch().route;
    return route ? routePoints(route) : [];
  });
  /** La próxima indicación según el GPS de la tablet sobre la línea de la ruta. */
  protected readonly $maneuver = computed(() => {
    const route = this.$dispatch().route;
    return route ? nextManeuver(route, this.$vehiclePosition()) : null;
  });
  /** El `addressChangedAt` que la tablet ya mostró de esta emergencia; distinto, se avisa «Cambió la dirección». */
  readonly #seenAddress = signal<Readonly<{ incidentId: string; at: string | null }> | null>(null);
  protected readonly $addressChanged = computed(() => {
    const incident = this.$dispatch().incident;
    const seen = this.#seenAddress();
    return !!seen && seen.incidentId === incident.id && seen.at !== incident.addressChangedAt;
  });

  constructor() {
    effect(() => {
      const incident = this.$dispatch().incident;
      untracked(() => {
        if (this.#seenAddress()?.incidentId !== incident.id) this.#seenAddress.set({ incidentId: incident.id, at: incident.addressChangedAt });
      });
    });
  }

  protected seenAddress() {
    const incident = this.$dispatch().incident;
    this.#seenAddress.set({ incidentId: incident.id, at: incident.addressChangedAt });
  }

  protected readonly $water = computed(() => {
    const water = this.$dispatch().water;
    return water.liters === null ? `Agua: ${water.percent} %` : `Agua: ${thousands(water.liters)} L`;
  });
}
