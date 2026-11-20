import { incidentNumberLabel, incidentTitle } from 'src/app/shared/drills';
import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { ButtonComponent, IconComponent } from 'src/ui';
import { distanceLabel, DuplicateIncident } from '../../../../data-access';

/** «Posible llamado duplicado»: emergencia activa a menos de 150 m en la última hora. Advierte; no bloquea la alarma. */
@Component({
  selector: 'app-duplicate-notice',
  imports: [ButtonComponent, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'bg-warning-muted border-warning rounded-tile flex flex-wrap items-center gap-x-3.5 gap-y-3 border-2 px-4 py-3', role: 'alert' },
  template: `
    @let incident = $incident();
    <app-icon name="triangle-alert" class="text-warning" [size]="28" [strokeWidth]="2.2" />
    <div class="flex min-w-60 grow basis-0 flex-col">
      <b class="text-body-lg">Posible llamado duplicado</b>
      <span class="text-body">
        {{ title(incident.number, incident.isDrill) }} · {{ incident.typeCode ? incident.typeCode + ' ' + incident.typeName : 'sin clave' }} activa a
        {{ distance(incident.distanceMeters) }}{{ incident.address ? ' (' + incident.address + ')' : '' }}, hace {{ $minutes() }} min.
      </span>
    </div>
    <div class="flex shrink-0 gap-2.5">
      <button app-button variant="alarm" type="button" [loading]="$linking()" (click)="$link.emit()">Unir {{ incident.isDrill ? 'al simulacro' : 'a la emergencia' }} {{ numberLabel(incident.number, incident.isDrill) }}</button>
      <button app-button variant="tonal" type="button" (click)="$dismiss.emit()">Es otra</button>
    </div>
  `,
})
export class DuplicateNoticeComponent {
  protected readonly title = incidentTitle;
  protected readonly numberLabel = incidentNumberLabel;
  readonly $incident = input.required<DuplicateIncident>({ alias: 'incident' });
  /** Hora actual (la página la avanza cada segundo). */
  readonly $now = input.required<Date>({ alias: 'now' });
  readonly $linking = input<boolean>(false, { alias: 'linking' });
  readonly $link = output<void>({ alias: 'link' });
  readonly $dismiss = output<void>({ alias: 'dismiss' });

  protected readonly distance = distanceLabel;
  protected readonly $minutes = computed(() => Math.max(0, Math.floor((this.$now().getTime() - new Date(this.$incident().createdAt).getTime()) / 60_000)));
}
