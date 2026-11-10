import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { CAPACITY_TONE, capacityLine, PresenceTone, VehicleCapacity } from 'src/app/modules/kiosk/data-access';
import { ListRowComponent, SectionLabelComponent, StatusDotState } from 'src/ui';

/** Ámbar si no sale ya (sin maquinista, con demora o en una emergencia); el estado siempre va además en texto. */
const DOT: Record<PresenceTone, StatusDotState> = { success: 'available', warning: 'en-route', info: 'en-route', inactive: 'inactive' };

/** Carros del cuartel y si pueden salir (contrato 09, el mismo cálculo de la central). */
@Component({
  selector: 'app-station-vehicles',
  imports: [SectionLabelComponent, ListRowComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'bg-card border-border rounded-card flex min-w-0 flex-col gap-3 border p-4 material:border-0 material:shadow-xs' },
  template: `
    <h2><app-section-label>Carros</app-section-label></h2>
    <div class="flex flex-col">
      @for (vehicle of $vehicles(); track vehicle.vehicleId) {
        <app-list-row [code]="vehicle.code" [title]="line(vehicle)" [detail]="detail(vehicle)" [state]="dot[tone[vehicle.status]]" [chevron]="false" />
      } @empty {
        <p class="text-body text-muted-foreground border-border border-t pt-2.5">El cuartel no tiene carros registrados.</p>
      }
    </div>
  `,
})
export class StationVehiclesComponent {
  readonly $vehicles = input.required<readonly VehicleCapacity[]>({ alias: 'vehicles' });

  protected readonly tone = CAPACITY_TONE;
  protected readonly dot = DOT;

  protected line(vehicle: VehicleCapacity): string {
    return capacityLine(vehicle);
  }

  /** «Dotación 3 de 4 · falta dotación». */
  protected detail(vehicle: VehicleCapacity): string {
    if (vehicle.status === 'OUT_OF_SERVICE' || vehicle.status === 'DISPATCHED') return vehicle.companyNumber ? `${vehicle.companyNumber}ª Compañía` : '';
    const crew = vehicle.minimumCrew ? `Dotación ${vehicle.crewAtStation} de ${vehicle.minimumCrew}` : `Dotación ${vehicle.crewAtStation}`;
    return vehicle.crewShort ? `${crew} · falta dotación` : crew;
  }
}
