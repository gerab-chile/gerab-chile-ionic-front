import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { INCIDENT_STATUS_LABELS } from 'src/app/modules/dispatch/data-access/dispatch-labels';
import { ChipComponent, DrillBannerComponent, IconComponent } from 'src/ui';
import { clock, day, MY_RESPONSE_LABELS, MyIncident } from '../data-access';

/**
 * Una emergencia en la lista del voluntario: clave y nombre, N°, fecha y dirección, los carros de mi compañía que
 * fueron, si yo fui y el estado. Se aplica sobre un enlace al detalle.
 */
@Component({
  selector: 'a[app-my-incident-row]',
  imports: [DrillBannerComponent, ChipComponent, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'border-border flex min-h-touch w-full items-center gap-3 border-t py-3 text-left first:border-t-0' },
  template: `
    @let incident = $incident();
    <span class="flex min-w-0 grow flex-col gap-1">
      <span class="flex items-baseline gap-2">
        @if (incident.type) {
          <span class="font-display text-card-title text-accent shrink-0 font-bold">{{ incident.type.code }}</span>
          <span class="text-body truncate font-bold">{{ incident.type.name }}</span>
        } @else {
          <span class="text-body font-bold">Sin clave</span>
        }
      </span>
      <span class="text-caption text-muted-foreground truncate">
        {{ incident.isDrill ? 'Simulacro S-' : 'N° ' }}{{ incident.number }} · {{ $day() }} · <span class="font-mono">{{ $time() }}</span>{{ incident.address ? ' · ' + incident.address : '' }}
      </span>
      <span class="flex flex-wrap gap-1">
        @if (incident.isDrill) {
          <app-drill-banner compact />
        }
        @if (incident.myResponse) {
          <app-chip [variant]="incident.myResponse === 'NOT_AVAILABLE' ? 'neutral' : 'success'">{{ responses[incident.myResponse] }}</app-chip>
        } @else if (incident.iWent) {
          <app-chip variant="success">Fui</app-chip>
        }
        @for (code of incident.companyVehicles; track code) {
          <app-chip mono>{{ code }}</app-chip>
        }
        @if (incident.falseAlarm) {
          <app-chip variant="warning">Falsa alarma</app-chip>
        }
        <app-chip [variant]="incident.status === 'CLOSED' ? 'neutral' : 'info'">{{ $status() }}</app-chip>
      </span>
    </span>
    <app-icon class="text-muted-foreground shrink-0" name="chevron-right" [size]="18" />
  `,
})
export class MyIncidentRowComponent {
  readonly $incident = input.required<MyIncident>({ alias: 'incident' });

  protected readonly responses = MY_RESPONSE_LABELS;
  protected readonly $day = computed(() => day(this.$incident().receivedAt));
  protected readonly $time = computed(() => clock(this.$incident().receivedAt));
  protected readonly $status = computed(() => INCIDENT_STATUS_LABELS[this.$incident().status] ?? this.$incident().status);
}
