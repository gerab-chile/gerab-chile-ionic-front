import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { HeadingComponent, SectionLabelComponent } from 'src/ui';
import { CompanyAvailability, VehicleCapacity } from 'src/app/modules/kiosk/data-access';

const TILE: Record<VehicleCapacity['status'], string> = {
  READY: 'bg-success-muted text-success-muted-foreground',
  DELAYED: 'bg-warning-muted text-warning',
  NO_DRIVER: 'bg-primary-muted text-primary-muted-foreground',
  OUT_OF_SERVICE: 'bg-muted text-muted-foreground',
  DISPATCHED: 'bg-info-muted text-info',
};
const LABEL: Record<VehicleCapacity['status'], string> = {
  READY: 'Sale de inmediato',
  DELAYED: 'Con demora · maquinista fuera',
  NO_DRIVER: 'Sin maquinista',
  OUT_OF_SERVICE: 'Fuera de servicio',
  DISPATCHED: 'En una emergencia',
};

/**
 * «Capacidad de respuesta ahora» de la central en reposo (escritorio-03 · contrato 09): por compañía, si cada carro sale
 * de inmediato, con demora o sin maquinista, y cuántos hay en el cuartel. Sale de `GET /availability-board`.
 */
@Component({
  selector: 'app-response-capacity',
  imports: [HeadingComponent, SectionLabelComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'bg-card border-border rounded-card flex flex-col gap-3 border p-4' },
  template: `
    <div class="flex flex-col gap-0.5">
      <h2 app-heading level="card-title" id="capacity-title">Capacidad de respuesta ahora</h2>
      <p class="text-caption text-muted-foreground">Carros × maquinistas disponibles · se actualiza con los marcadores y los reportes 0-9.</p>
    </div>
    <div class="grid gap-3 @lg:grid-cols-2" aria-labelledby="capacity-title">
      @for (company of $companies(); track company.companyId) {
        <section class="border-border rounded-tile flex flex-col gap-2 border p-3" [attr.aria-label]="company.companyNumber + 'ª Compañía'">
          <header class="flex items-baseline justify-between gap-2">
            <app-section-label>{{ company.companyNumber }}ª Cía</app-section-label>
            <span class="text-caption text-muted-foreground truncate">{{ company.station?.name ?? 'Sin cuartel' }}</span>
          </header>
          @for (vehicle of company.vehicles; track vehicle.vehicleId) {
            <p class="rounded-field text-body flex min-h-10 items-center gap-3 px-3 py-1.5 font-bold" [class]="tile[vehicle.status]">
              <span class="text-foreground w-12 shrink-0 font-mono font-normal">{{ vehicle.code }}</span>
              <span>{{ label[vehicle.status] }}</span>
            </p>
          } @empty {
            <p class="text-caption text-muted-foreground">Sin carros.</p>
          }
          <p class="text-caption text-muted-foreground mt-auto">{{ crew(company) }}</p>
        </section>
      } @empty {
        <p class="text-body text-muted-foreground">Todavía no hay compañías con carros.</p>
      }
    </div>
  `,
})
export class ResponseCapacityComponent {
  readonly $companies = input.required<readonly CompanyAvailability[]>({ alias: 'companies' });

  protected readonly tile = TILE;
  protected readonly label = LABEL;

  /** «4 en cuartel · 3 maquinistas»: los de la compañía que están en el cuartel y, de ellos, los maquinistas. */
  protected crew(company: CompanyAvailability): string {
    const atStation = company.people.filter((p) => p.state === 'AT_STATION');
    const drivers = atStation.filter((p) => p.tags.includes('DRIVER')).length;
    return `${atStation.length} en cuartel · ${drivers} ${drivers === 1 ? 'maquinista' : 'maquinistas'}`;
  }
}
