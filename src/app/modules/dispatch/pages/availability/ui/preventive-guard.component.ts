import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { IconComponent, SectionLabelComponent } from 'src/ui';
import { PreventiveGuardToday, rangeText } from 'src/app/shared/wildfire-prealert';

/**
 * «Guardia preventiva» en la disponibilidad de la central (contrato 55): la del día por riesgo forestal, por compañía
 * «faltan 2 en la 5.ª» con ícono y texto (nunca solo color), los que dijeron «Sí, puedo» y los que están en el cuartel.
 */
@Component({
  selector: 'app-preventive-guard',
  imports: [IconComponent, SectionLabelComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'bg-card border-border rounded-card flex flex-col gap-2 border p-4' },
  template: `
    @let guard = $guard();
    <app-section-label id="preventive-guard-title">Guardia preventiva · {{ range(guard.from, guard.to) }}{{ guard.inProgress ? ' · en curso' : '' }}</app-section-label>
    <ul class="flex flex-col gap-2" aria-labelledby="preventive-guard-title">
      @for (company of guard.companies; track company.companyId) {
        @let short = !!company.missing;
        <li class="rounded-field flex gap-3 border-l-4 px-3 py-2" [class]="short ? 'bg-warning-muted border-warning' : 'bg-success-muted border-success'">
          <app-icon [name]="short ? 'triangle-alert' : 'shield-check'" [size]="20" [class]="short ? 'text-warning shrink-0' : 'text-success shrink-0'" />
          <span class="flex min-w-0 flex-col">
            <span class="text-body font-bold">{{ company.name }} · {{ short ? 'faltan ' + company.missing : 'completa' }}</span>
            <span class="text-caption text-muted-foreground">
              Mínimo {{ company.minimum }}{{ company.atStation !== null ? ' · ' + company.atStation + ' en el cuartel' : '' }} · {{ company.yes }} dijeron «Sí, puedo»
            </span>
          </span>
        </li>
      }
    </ul>
  `,
})
export class PreventiveGuardComponent {
  readonly $guard = input.required<PreventiveGuardToday>({ alias: 'guard' });
  protected readonly range = rangeText;
}
