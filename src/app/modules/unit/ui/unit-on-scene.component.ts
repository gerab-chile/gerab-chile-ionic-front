import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { ButtonComponent, IconComponent, SectionLabelComponent } from 'src/ui';
import { clockTime, duration, GeoPoint, TabletDispatch, thousands } from '../data-access';
import { UnitSheetKind } from './unit-event-sheet.component';
import { UnitIncidentNewsComponent } from './unit-incident-news.component';
import { UnitMapComponent } from './unit-map.component';
import { UnitTileComponent } from './unit-tile.component';
import { VehicleLogComponent } from './vehicle-log.component';

/**
 * En el lugar (`tablet-carro-03`): bomba con cronómetro y horómetro estimado, agua del estanque, los seis botones de
 * eventos y la bitácora del carro. Bajo el mapa, lo que llega de la emergencia: el estado que marca el mando (controlada,
 * retiro), los avisos críticos y los otros carros; el carro no marca esos hitos, son del oficial a cargo. El mapa sigue a
 * la vista sobre la bitácora (decisión del usuario 1). Después del 6-9, el último botón pasa a «En el cuartel · 6-10».
 */
@Component({
  selector: 'app-unit-on-scene',
  imports: [ButtonComponent, IconComponent, SectionLabelComponent, UnitIncidentNewsComponent, UnitMapComponent, UnitTileComponent, VehicleLogComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'grid min-h-full gap-5 lg:grid-cols-[1fr_28rem]' },
  template: `
    @let dispatch = $dispatch();
    <div class="flex flex-col gap-4">
      <div class="grid gap-4 md:grid-cols-2">
        <section class="bg-card border-border rounded-card flex flex-col gap-2 border p-5" aria-labelledby="pump-title">
          <h2 id="pump-title"><app-section-label>Bomba</app-section-label></h2>
          <p class="text-alarm-title font-mono" [class.text-success]="!!dispatch.pump.inUseSince" role="timer">{{ $pumpClock() }}</p>
          <p class="text-body text-muted-foreground">{{ $pumpDetail() }}</p>
        </section>
        <section class="bg-card border-border rounded-card flex items-center gap-5 border p-5" aria-labelledby="water-title">
          <div class="border-border relative h-24 w-10 shrink-0 overflow-hidden rounded-lg border-2" role="meter" aria-valuemin="0" aria-valuemax="100" [attr.aria-valuenow]="dispatch.water.percent" aria-label="Agua del estanque">
            <span class="bg-info absolute inset-x-0 bottom-0" [style.height.%]="dispatch.water.percent"></span>
          </div>
          <div class="flex flex-col gap-1">
            <h2 id="water-title"><app-section-label>Agua del estanque</app-section-label></h2>
            <p class="text-alarm-title font-mono">{{ dispatch.water.percent }} %</p>
            <p class="text-body text-muted-foreground">{{ $waterDetail() }}</p>
          </div>
        </section>
      </div>

      <div class="grid flex-1 grid-cols-2 gap-4 md:grid-cols-3">
        <button app-unit-tile type="button" icon="crosshair" toggle [active]="!!dispatch.pump.inUseSince" [title]="dispatch.pump.inUseSince ? 'Bomba en uso' : 'Poner bomba en uso'" [detail]="dispatch.pump.inUseSince ? 'Desde ' + clock(dispatch.pump.inUseSince) + ' · toca para detener' : null" (click)="$pump.emit(dispatch.pump.inUseSince ? 'PUMP_STOPPED' : 'PUMP_STARTED')"></button>
        <button
          app-unit-tile
          type="button"
          icon="plug"
          [active]="!!dispatch.water.hydrant"
          [title]="dispatch.water.hydrant ? 'Conectado a grifo' : 'Conectar a grifo'"
          [detail]="dispatch.water.hydrant ? dispatch.water.hydrant + (dispatch.water.hydrantConnectedAt ? ' · ' + clock(dispatch.water.hydrantConnectedAt) : '') + ' · toca para desconectar' : null"
          (click)="dispatch.water.hydrant ? $disconnectHydrant.emit() : $openSheet.emit('hydrant')"></button>
        <button app-unit-tile type="button" icon="droplet" title="Pide abastecimiento" (click)="$openSheet.emit('supply')"></button>
        <button app-unit-tile type="button" icon="users" title="Personal a la zona" (click)="$openSheet.emit('crew-zone')"></button>
        <button app-unit-tile type="button" icon="megaphone" title="Pedir apoyo" (click)="$openSheet.emit('support')"></button>
        @if (dispatch.status === 'LEAVING_SCENE') {
          <button app-unit-tile type="button" icon="house" title="En el cuartel" detail="6-10 · luego cierras la bitácora" (click)="$radio.emit('MARK_IN_STATION')"></button>
        } @else {
          <button app-unit-tile type="button" icon="undo-2" title="Retiro del lugar" detail="6-9" (click)="$radio.emit('MARK_LEAVING_SCENE')"></button>
        }
      </div>
      <div class="flex flex-wrap gap-3">
        <button app-button type="button" variant="tonal" (click)="$openSheet.emit('water')">
          <app-icon name="droplet" [size]="20" />
          Informar el agua
        </button>
        <button app-button type="button" variant="tonal" (click)="$openSheet.emit('command')">
          <app-icon name="flag" [size]="20" />
          Tomar el mando (7-0)
        </button>
        <!-- Contrato 56: el catastro de daños en un incendio forestal. -->
        @if (wildfire()) {
          <button app-button type="button" variant="tonal" (click)="damage.emit()">
            <app-icon name="house" [size]="20" />
            Registrar daño
          </button>
        }
        <button app-button type="button" variant="text" (click)="$openSheet.emit('codes')">Otras claves</button>
      </div>
    </div>

    <!-- Con la ficha del lugar (contrato 30) el contenido pasa el alto de la pantalla: la columna se desplaza por dentro. -->
    <section class="bg-card border-border rounded-card flex min-h-0 flex-col gap-4 border p-5 lg:overflow-y-auto">
      <app-unit-map class="min-h-48" [incident]="dispatch.incident.location" [incidentLabel]="(dispatch.incident.isDrill ? 'Simulacro S-' : 'Emergencia N° ') + dispatch.incident.number" [vehicle]="$vehiclePosition()" [vehicleCode]="$vehicleCode()" [nearby]="dispatch.incident.nearbyHydrants" [nearbyAeds]="dispatch.incident.nearbyAeds" />
      <app-unit-incident-news compact [dispatch]="dispatch" (addNote)="$openSheet.emit('place-note')" />
      <app-vehicle-log class="flex-1" [dispatchId]="dispatch.dispatchId" [vehicleCode]="$vehicleCode()" />
      <button app-button type="button" variant="tonal" size="lg" full (click)="$openSheet.emit('note')">
        <app-icon name="mic" [size]="22" />
        Dictar a la bitácora
      </button>
    </section>
  `,
})
export class UnitOnSceneComponent {
  readonly $dispatch = input.required<TabletDispatch>({ alias: 'dispatch' });
  readonly $vehicleCode = input.required<string>({ alias: 'vehicleCode' });
  readonly $pumpHours = input<number | null>(null, { alias: 'pumpHours' });
  readonly $tankLiters = input<number | null>(null, { alias: 'tankLiters' });
  readonly $vehiclePosition = input<GeoPoint | null>(null, { alias: 'vehiclePosition' });
  readonly $now = input.required<Date>({ alias: 'now' });
  readonly $openSheet = output<UnitSheetKind>({ alias: 'openSheet' });
  /** Contrato 56: la emergencia tiene modo forestal (ofrece «Registrar daño»). */
  readonly wildfire = input(false);
  readonly damage = output<void>();
  readonly $radio = output<'MARK_LEAVING_SCENE' | 'MARK_IN_STATION'>({ alias: 'radio' });
  /** Bomba: un toque, sin hoja. */
  /** Contrato 21: el carro está conectado y lo deja (la confirmación la pide la pantalla). */
  readonly $disconnectHydrant = output<void>({ alias: 'disconnectHydrant' });
  readonly $pump = output<'PUMP_STARTED' | 'PUMP_STOPPED'>({ alias: 'pump' });

  protected readonly clock = clockTime;

  /** Tiempo de bomba de toda la salida: tramos cerrados más el abierto. */
  readonly #pumpSeconds = computed(() => {
    const pump = this.$dispatch().pump;
    const open = pump.inUseSince ? Math.max(0, (this.$now().getTime() - Date.parse(pump.inUseSince)) / 1000) : 0;
    return Math.floor(pump.totalMinutes * 60 + open);
  });
  protected readonly $pumpClock = computed(() => duration(new Date(0).toISOString(), new Date(this.#pumpSeconds() * 1000)));
  protected readonly $pumpDetail = computed(() => {
    const pump = this.$dispatch().pump;
    const hours = this.$pumpHours();
    const meter = hours === null ? null : `horómetro ≈ ${thousands(hours + this.#pumpSeconds() / 3600, 1)} h`;
    return [pump.inUseSince ? `En uso desde ${clockTime(pump.inUseSince)}` : 'Detenida', meter].filter(Boolean).join(' · ');
  });
  protected readonly $waterDetail = computed(() => {
    const { liters, hydrant } = this.$dispatch().water;
    const tank = this.$tankLiters();
    const amount = liters !== null && tank !== null ? `${thousands(liters)} de ${thousands(tank)} L` : 'Sin capacidad del estanque';
    return hydrant ? `${amount} · alimentado por ${hydrant}` : amount;
  });
}
