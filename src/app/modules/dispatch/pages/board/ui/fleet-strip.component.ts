import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { SectionLabelComponent } from 'src/ui';
import { DISPATCH_STATUS_LABELS, DISPATCH_STATUS_TONE, FleetVehicle } from '../../../data-access';

const DOT: Record<string, string> = { alarm: 'bg-accent', warning: 'bg-warning', info: 'bg-info', success: 'bg-success', inactive: 'bg-inactive' };

/** «Material mayor · N carros» bajo el mapa (escritorio-01): cada carro con su estado actual. */
@Component({
  selector: 'app-fleet-strip',
  imports: [SectionLabelComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'bg-card border-border rounded-card flex shrink-0 flex-col gap-2 border px-4 py-3' },
  template: `
    <app-section-label>Material mayor · {{ $vehicles().length }} carros</app-section-label>
    <ul class="flex flex-wrap gap-1.5" aria-label="Estado de los carros">
      @for (vehicle of $vehicles(); track vehicle.id) {
        <li class="bg-background border-border flex w-24 flex-col gap-0.5 rounded-lg border px-2 py-1.5" [title]="vehicle.code + ': ' + statusOf(vehicle)">
          <span class="flex items-center gap-1.5">
            <span class="size-2 shrink-0 rounded-full" [class]="dotOf(vehicle)" aria-hidden="true"></span>
            <span class="text-caption font-mono font-bold">{{ vehicle.code }}</span>
          </span>
          <span class="text-micro text-muted-foreground truncate">{{ statusOf(vehicle) }}</span>
        </li>
      }
    </ul>
  `,
})
export class FleetStripComponent {
  readonly $vehicles = input.required<readonly FleetVehicle[]>({ alias: 'vehicles' });

  protected statusOf(vehicle: FleetVehicle): string {
    if (vehicle.currentDispatch) return `${DISPATCH_STATUS_LABELS[vehicle.currentDispatch.vehicleStatus] ?? vehicle.currentDispatch.vehicleStatus} · E${vehicle.currentDispatch.incidentNumber}`;
    return vehicle.status === 'OUT_OF_SERVICE' ? 'Fuera de servicio' : 'Disponible';
  }

  protected dotOf(vehicle: FleetVehicle): string {
    if (vehicle.currentDispatch) return DOT[DISPATCH_STATUS_TONE[vehicle.currentDispatch.vehicleStatus] ?? 'inactive'];
    return vehicle.status === 'OUT_OF_SERVICE' ? DOT['inactive'] : DOT['success'];
  }
}
