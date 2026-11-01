import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { ListRowComponent, SectionLabelComponent, StatComponent } from 'src/ui';
import { CompanyNow } from '../../data-access';

/** Mi compañía ahora: personal disponible y estado de los carros. */
@Component({
  selector: 'app-company-card',
  imports: [SectionLabelComponent, StatComponent, ListRowComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'bg-card border-border rounded-card flex flex-col gap-3 border p-4 material:border-0 material:shadow-xs' },
  template: `
    @let company = $company();
    <div class="flex items-center gap-2">
      <app-section-label class="grow">Mi compañía ahora</app-section-label>
      <button type="button" class="text-body text-accent -my-3 min-h-touch font-bold" (click)="$viewAll.emit()">Ver todo</button>
    </div>

    <div class="grid grid-cols-3 gap-2">
      <app-stat [value]="company.atStation" tone="success">En el cuartel</app-stat>
      <app-stat [value]="company.availableOutside" tone="info">0-9 fuera</app-stat>
      <app-stat [value]="company.drivers" tone="warning">Maquinistas <span class="whitespace-nowrap">0-9</span></app-stat>
    </div>

    <div class="flex flex-col">
      @for (vehicle of company.vehicles; track vehicle.code) {
        <button
          app-list-row
          type="button"
          [code]="vehicle.code"
          [title]="vehicle.type"
          [detail]="vehicle.detail"
          [state]="vehicle.state"
          (click)="$openVehicle.emit(vehicle.code)"></button>
      }
    </div>
  `,
})
export class CompanyCardComponent {
  readonly $company = input.required<CompanyNow>({ alias: 'company' });
  readonly $viewAll = output<void>({ alias: 'viewAll' });
  readonly $openVehicle = output<string>({ alias: 'openVehicle' });
}
