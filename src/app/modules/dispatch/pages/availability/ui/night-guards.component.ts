import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { IconComponent, SectionLabelComponent } from 'src/ui';
import { clock, NightGuardSummary } from 'src/app/modules/kiosk/data-access';

/**
 * «Guardia nocturna» en la disponibilidad de la central (contrato 42): por cuartel, «Guardia 3 de 5» con ícono y texto
 * (nunca solo color) y lo que falta.
 */
@Component({
  selector: 'app-night-guards',
  imports: [IconComponent, SectionLabelComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'bg-card border-border rounded-card flex flex-col gap-2 border p-4' },
  template: `
    <app-section-label id="night-guards-title">Guardia nocturna</app-section-label>
    <ul class="flex flex-col gap-2" aria-labelledby="night-guards-title">
      @for (guard of $guards(); track guard.stationId) {
        <li class="rounded-field flex gap-3 border-l-4 px-3 py-2" [class]="guard.status === 'SHORT' ? 'bg-warning-muted border-warning' : 'bg-success-muted border-success'">
          <app-icon [name]="guard.status === 'SHORT' ? 'triangle-alert' : 'moon'" [size]="20" [class]="guard.status === 'SHORT' ? 'text-warning shrink-0' : 'text-success shrink-0'" />
          <span class="flex min-w-0 flex-col">
            <span class="text-body font-bold">{{ guard.stationName }} · Guardia {{ guard.filled }} de {{ guard.total }}</span>
            <span class="text-caption text-muted-foreground">
              {{ guard.status === 'SHORT' ? 'Incompleta' : 'Completa' }} · {{ time(guard.startsAt) }} a {{ time(guard.endsAt) }}{{ guard.missing.length ? ' · ' + guard.missing.join(', ') : '' }}
            </span>
          </span>
        </li>
      }
    </ul>
  `,
})
export class NightGuardsComponent {
  readonly $guards = input.required<readonly NightGuardSummary[]>({ alias: 'guards' });
  protected time(iso: string): string {
    return clock(iso);
  }
}
