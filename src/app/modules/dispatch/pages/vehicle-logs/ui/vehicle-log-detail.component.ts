import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { ChipComponent, NoticeComponent, SectionLabelComponent } from 'src/ui';
import { CLOSE_WARNING_LABELS, FUEL_LABELS, thousands, UNAVAILABLE_REASON_LABELS } from 'src/app/modules/unit/data-access/vehicle-tablet.labels';
import { clockTime, VehicleLog, VehicleLogCloseDraft } from '../../../data-access';

/**
 * Una bitácora cerrada, solo lectura: tiempos de la salida, lecturas del carro, agua y bomba, material que quedó no
 * disponible, novedades y quién la cerró. Las advertencias se muestran pero no bloquearon el cierre. Aprobada, dice por
 * quién (contrato 11); los botones de validar van aparte (`app-vehicle-log-review`).
 */
@Component({
  selector: 'app-vehicle-log-detail',
  imports: [ChipComponent, NoticeComponent, SectionLabelComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-4' },
  template: `
    @let draft = $draft();
    @let log = $log();
    <div class="flex flex-wrap items-center gap-2">
      @if (log.status === 'APPROVED') {
        <app-chip variant="success" dot>Aprobada</app-chip>
      } @else {
        <app-chip variant="warning" dot>Por validar</app-chip>
      }
      @if (log.version > 1) {
        <app-chip>Versión {{ log.version }} · corregida</app-chip>
      }
      <app-chip>{{ log.closedVia === 'DISPATCH_CENTER' ? 'Cerrada en la central' : 'Cerrada en la tablet' }}</app-chip>
      @if (log.maintenanceRequested) {
        <app-chip variant="info">Orden de mantención</app-chip>
      }
    </div>
    <p class="text-body text-muted-foreground">{{ $closedLine() }}</p>

    @for (warning of log.warnings; track warning) {
      <app-notice variant="warning">{{ warningLabels[warning] }}</app-notice>
    }

    <section class="flex flex-col gap-2" aria-labelledby="log-times">
      <h3 id="log-times"><app-section-label>Salida</app-section-label></h3>
      <dl class="text-body grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5">
        @for (row of $times(); track row.label) {
          <dt class="text-muted-foreground">{{ row.label }}</dt>
          <dd class="text-right font-mono">{{ row.value }}</dd>
        }
      </dl>
    </section>

    <section class="flex flex-col gap-2" aria-labelledby="log-readings">
      <h3 id="log-readings"><app-section-label>Carro</app-section-label></h3>
      <dl class="text-body grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5">
        @for (row of $readings(); track row.label) {
          <dt class="text-muted-foreground">{{ row.label }}</dt>
          <dd class="text-right font-mono">{{ row.value }}</dd>
        }
      </dl>
    </section>

    @if ($equipment().length) {
      <section class="flex flex-col gap-2" aria-labelledby="log-equipment">
        <h3 id="log-equipment"><app-section-label>Material usado</app-section-label></h3>
        <ul class="text-body flex flex-col gap-2">
          @for (item of $equipment(); track item.itemId) {
            <li class="flex flex-col">
              <span class="font-bold">{{ item.name }}{{ item.usedQuantity ? ' · ' + item.usedQuantity + ' usados' : '' }}</span>
              @if (item.unavailableQuantity) {
                <span class="text-warning">{{ item.unavailableQuantity }} no disponibles · {{ item.unavailableReason ? reasonLabels[item.unavailableReason] : 'sin motivo' }}</span>
              }
              @if (item.note) {
                <span class="text-muted-foreground">{{ item.note }}</span>
              }
            </li>
          }
        </ul>
      </section>
    }

    @if (log.notes) {
      <section class="flex flex-col gap-2" aria-labelledby="log-notes">
        <h3 id="log-notes"><app-section-label>Novedades del carro</app-section-label></h3>
        <p class="text-body whitespace-pre-line">{{ log.notes }}</p>
      </section>
    }

    @if (log.status === 'APPROVED') {
      <p class="text-body text-muted-foreground">
        Aprobada{{ log.approvedBy ? ' por ' + log.approvedBy : '' }}{{ log.approvedAt ? ' el ' + dateTime(log.approvedAt) : '' }}.{{ log.approvalNote ? ' «' + log.approvalNote + '»' : '' }}
      </p>
    } @else {
      <p class="text-caption text-muted-foreground">La valida el oficial{{ draft.officer ? ' (' + draft.officer.name + ')' : '' }} o la central.</p>
    }
  `,
})
export class VehicleLogDetailComponent {
  readonly $draft = input.required<VehicleLogCloseDraft>({ alias: 'draft' });
  readonly $log = input.required<VehicleLog>({ alias: 'log' });

  protected readonly warningLabels = CLOSE_WARNING_LABELS;
  protected readonly reasonLabels = UNAVAILABLE_REASON_LABELS;
  protected readonly dateTime = dateTime;

  protected readonly $closedLine = computed(() => {
    const log = this.$log();
    const at = log.closedAt ? ` el ${dateTime(log.closedAt)}` : '';
    const who = log.closedBy?.name ?? (log.closedVia === 'DISPATCH_CENTER' ? 'la central' : 'la tripulación');
    const data = log.reportedBy ? `, con datos de ${log.reportedBy.name}` : '';
    const pin = log.signedWithPin ? ', firmada con PIN' : '';
    return `Cerró ${who}${at}${data}${pin}.`;
  });
  protected readonly $times = computed(() => {
    const draft = this.$draft();
    const time = (iso: string | null) => (iso ? clockTime(iso) : 'Sin registro');
    return [
      { label: 'Salida', value: `${time(draft.departedAt)} · ${draft.crewCount} a bordo` },
      { label: 'En el lugar', value: time(draft.arrivedAt) },
      { label: 'Retiro', value: time(draft.leftSceneAt) },
      { label: 'En el cuartel', value: time(draft.returnedAt) },
    ];
  });
  protected readonly $readings = computed(() => {
    const log = this.$log();
    const km = log.odometerEndKm === null ? 'Sin dato' : `${thousands(log.odometerStartKm)} → ${thousands(log.odometerEndKm)} (${thousands(log.odometerEndKm - log.odometerStartKm)} km)`;
    const hours = log.pumpHoursEnd === null ? `${thousands(log.pumpHoursStart, 1)} h` : `${thousands(log.pumpHoursStart, 1)} → ${thousands(log.pumpHoursEnd, 1)} h`;
    return [
      { label: 'Kilometraje', value: km },
      { label: 'Horómetro', value: hours },
      { label: 'Combustible', value: log.fuelLevel ? FUEL_LABELS[log.fuelLevel] : 'Sin dato' },
      { label: 'Bomba en uso', value: log.pumpMinutes === null ? 'Sin dato' : `${log.pumpMinutes} min` },
      { label: 'Agua usada', value: log.waterUsedLiters === null ? 'Sin dato' : `≈ ${thousands(log.waterUsedLiters)} L${log.hydrants.length ? ` · ${log.hydrants.join(', ')}` : ''}` },
    ];
  });
  protected readonly $equipment = computed(() => this.$log().equipment.filter((item) => item.used));
}

/** «09/11 14:38». */
function dateTime(iso: string): string {
  const date = new Date(iso);
  return `${date.toLocaleDateString('es-CL', { day: '2-digit', month: '2-digit' })} ${clockTime(iso)}`;
}
