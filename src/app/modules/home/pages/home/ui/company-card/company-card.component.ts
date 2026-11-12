import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { MyCompany, MyCompanyVehicle, vehicleLine, vehicleState } from 'src/app/modules/company/data-access';
import { VEHICLE_TYPE_LABELS } from 'src/app/modules/tenant-setup/data-access/operations-labels';
import { ListRowComponent, SectionLabelComponent, StatComponent } from 'src/ui';

/**
 * Mi compañía ahora (docs/diseno/pantallas/celular/*-03-inicio.jpg · contrato 14): quién está en el cuartel, quién 0-9
 * fuera, maquinistas 0-9 y cada carro. «Ver todo» y los carros abren el cuartel; un carro en emergencia, la emergencia.
 */
@Component({
  selector: 'app-company-card',
  imports: [RouterLink, SectionLabelComponent, StatComponent, ListRowComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'bg-card border-border rounded-card flex min-w-0 flex-col gap-3 border p-4 material:border-0 material:shadow-xs' },
  template: `
    @let company = $company();
    <div class="flex items-center gap-2">
      <app-section-label class="grow">Mi compañía ahora</app-section-label>
      <a routerLink="/station" class="text-body text-accent -my-3 min-h-touch flex items-center font-bold">Ver todo</a>
    </div>
    @if (company.company.specialties.length) {
      <!-- Contrato 16: la principal primero. -->
      <p class="text-caption text-muted-foreground -mt-2">{{ specialties() }}</p>
    }

    <div class="grid grid-cols-3 gap-2">
      <app-stat [value]="company.totals.atStation" tone="success">En el cuartel</app-stat>
      <app-stat [value]="company.totals.onDutyAway" tone="info">0-9 fuera</app-stat>
      <app-stat [value]="company.totals.driversOnDuty" tone="warning">Maquinistas <span class="whitespace-nowrap">0-9</span></app-stat>
    </div>

    <div class="flex flex-col">
      @for (vehicle of company.vehicles; track vehicle.vehicleId) {
        <!-- Botón y no enlace: routerLink también tiene un input «state». -->
        <button
          app-list-row
          type="button"
          [code]="vehicle.code"
          [title]="typeLabel(vehicle)"
          [detail]="line(vehicle)"
          [state]="state(vehicle)"
          (click)="open(vehicle)"></button>
      } @empty {
        <p class="text-body text-muted-foreground border-border border-t pt-2.5">Tu compañía no tiene carros registrados.</p>
      }
    </div>
  `,
})
export class CompanyCardComponent {
  readonly #router = inject(Router);
  readonly $company = input.required<MyCompany>({ alias: 'company' });

  /** Un carro en emergencia abre la emergencia; los demás, el cuartel. */
  protected open(vehicle: MyCompanyVehicle) {
    void this.#router.navigate(vehicle.status === 'ON_INCIDENT' && vehicle.incident ? ['/incidents', vehicle.incident.id] : ['/station']);
  }

  /** «Agua · Rescate». */
  protected specialties(): string {
    return this.$company().company.specialties.map((specialty) => specialty.name).join(' · ');
  }

  protected typeLabel(vehicle: MyCompanyVehicle): string {
    return VEHICLE_TYPE_LABELS[vehicle.type] ?? vehicle.type;
  }

  protected line(vehicle: MyCompanyVehicle): string {
    return vehicleLine(vehicle);
  }

  protected state(vehicle: MyCompanyVehicle) {
    return vehicleState(vehicle);
  }
}
