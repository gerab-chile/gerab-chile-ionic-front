import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { ChipComponent } from 'src/ui';
import { CAPACITY_TONE, capacityLine, VehicleCapacity } from '../data-access';

const DOT: Record<string, string> = { success: 'bg-success', info: 'bg-info', warning: 'bg-warning', inactive: 'bg-inactive' };
const TEXT: Record<string, string> = { success: 'text-foreground', info: 'text-info', warning: 'text-warning', inactive: 'text-muted-foreground' };

/** Capacidad de salida por carro: «J-1 · 1ª · Vol. Rojas», «B-2 · 2ª · Maquinista 0-9 fuera, con demora». */
@Component({
  selector: 'app-capacity-list',
  imports: [ChipComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col' },
  template: `
    <ul class="flex flex-col gap-1">
      @for (vehicle of $vehicles(); track vehicle.vehicleId) {
        <li class="text-body flex min-h-10 items-center gap-2.5">
          <span class="size-2.5 shrink-0 rounded-full" [class]="dot(vehicle)" aria-hidden="true"></span>
          <span class="text-body-lg w-12 shrink-0 font-mono">{{ vehicle.code }}</span>
          <app-chip mono>{{ vehicle.companyNumber }}ª</app-chip>
          <span [class]="text(vehicle)">{{ line(vehicle) }}</span>
        </li>
      } @empty {
        <li class="text-body text-muted-foreground">Este cuartel no tiene carros.</li>
      }
    </ul>
  `,
})
export class CapacityListComponent {
  readonly $vehicles = input.required<readonly VehicleCapacity[]>({ alias: 'vehicles' });

  protected readonly line = capacityLine;
  protected dot(vehicle: VehicleCapacity): string {
    return DOT[CAPACITY_TONE[vehicle.status]];
  }
  protected text(vehicle: VehicleCapacity): string {
    return TEXT[CAPACITY_TONE[vehicle.status]];
  }
}
