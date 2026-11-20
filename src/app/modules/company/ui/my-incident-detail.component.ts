import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { VEHICLE_STATUS_LABELS } from 'src/app/modules/alerts/data-access';
import { INCIDENT_STATUS_LABELS } from 'src/app/modules/dispatch/data-access/dispatch-labels';
import { SEGMENTS, segmentDuration } from 'src/app/modules/dispatch/data-access/reports.api';
import { toMissingPersonCard } from 'src/app/shared/missing-persons';
import { ChipComponent, CodeComponent, DrillBannerComponent, MissingPersonCardComponent, SectionLabelComponent } from 'src/ui';
import { clock, CREW_ROLE_LABELS, day, INCIDENT_TIMES, LOG_ORIGIN_LABELS, MY_RESPONSE_LABELS, MyIncidentDetail, MyIncidentVehicle } from '../data-access';

/**
 * Detalle de solo lectura de una emergencia para el voluntario (contrato 14): la clave, quién estuvo a cargo, las horas
 * y los tramos del parte, los carros con su tripulación y la bitácora pública (sin notas, llamados, toma de datos ni
 * fotos). Del parte, solo si está firmado: el PDF es de los oficiales y la central.
 */
@Component({
  selector: 'app-my-incident-detail',
  imports: [DrillBannerComponent, ChipComponent, CodeComponent, MissingPersonCardComponent, SectionLabelComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    @let incident = $incident();
    <section class="bg-card border-border rounded-card flex flex-col gap-3 border p-4 material:border-0 material:shadow-xs @4xl:col-span-2" aria-labelledby="incident-title">
      @if (incident.isDrill) {
        <app-drill-banner text="Fue un ejercicio del cuerpo: no cuenta en los informes." />
      }
      <p class="text-caption text-muted-foreground">{{ incident.isDrill ? 'Simulacro S-' : 'N° ' }}{{ incident.number }}-{{ incident.year }} · {{ $day() }} · <span class="font-mono">{{ $time() }}</span></p>
      <h1 id="incident-title" class="flex flex-wrap items-baseline gap-x-3">
        @if (incident.type) {
          <span class="font-display text-alarm-title text-accent font-bold">{{ incident.type.code }}</span>
          <span class="font-display text-screen-title font-bold">{{ incident.type.name }}</span>
        } @else {
          <span class="font-display text-screen-title font-bold">Emergencia sin clave</span>
        }
      </h1>
      @if (incident.address) {
        <p class="text-body">{{ incident.address }}</p>
      }
      <div class="flex flex-wrap gap-1.5">
        <app-chip [variant]="incident.status === 'CLOSED' ? 'neutral' : 'info'" dot>{{ statusLabels[incident.status] ?? incident.status }}</app-chip>
        <app-chip [variant]="incident.reportSigned ? 'success' : 'warning'">{{ incident.reportSigned ? 'Parte firmado' : 'Parte sin firmar' }}</app-chip>
        @if (incident.myResponse) {
          <app-chip [variant]="incident.myResponse === 'NOT_AVAILABLE' ? 'neutral' : 'success'">{{ responses[incident.myResponse] }}</app-chip>
        }
        @if (incident.type && !incident.type.confirmed) {
          <app-chip>Clave preliminar</app-chip>
        }
        @if (incident.falseAlarm) {
          <app-chip variant="warning">Falsa alarma · 6-16</app-chip>
        }
      </div>
      <p class="text-body text-muted-foreground">A cargo: {{ $commander() }}</p>
    </section>

    @for (person of incident.missingPersons ?? []; track person.id) {
      <app-missing-person-card class="@4xl:col-span-2" [person]="card(person)" />
    }

    <section class="bg-card border-border rounded-card flex flex-col gap-3 border p-4 material:border-0 material:shadow-xs" aria-labelledby="times-title">
      <h2 id="times-title"><app-section-label>Horas</app-section-label></h2>
      <dl class="grid grid-cols-[1fr_auto] gap-x-4 gap-y-2">
        @for (time of times; track time.key) {
          <dt class="text-body text-muted-foreground">{{ time.label }}</dt>
          <dd class="text-body text-right font-mono">{{ clock(incident.times[time.key]) || '—' }}</dd>
        }
      </dl>
      <h3 class="pt-1"><app-section-label>Tramos</app-section-label></h3>
      <dl class="grid grid-cols-[1fr_auto] gap-x-4 gap-y-2">
        @for (segment of segments; track segment.key) {
          <dt class="text-body text-muted-foreground">{{ segment.label }}</dt>
          <dd class="text-body text-right font-mono">{{ duration(incident.segments[segment.key]) }}</dd>
        }
      </dl>
    </section>

    <section class="bg-card border-border rounded-card flex flex-col gap-3 border p-4 material:border-0 material:shadow-xs" aria-labelledby="vehicles-title">
      <h2 id="vehicles-title"><app-section-label>Carros · {{ incident.vehicles.length }}</app-section-label></h2>
      <ul class="flex flex-col">
        @for (vehicle of incident.vehicles; track vehicle.code) {
          <li class="border-border flex flex-col gap-1.5 border-t py-2.5 first:border-t-0 first:pt-0">
            <span class="flex items-baseline gap-2">
              <app-code class="font-bold">{{ vehicle.code }}</app-code>
              @if (vehicle.companyNumber) {
                <span class="text-caption text-muted-foreground">{{ vehicle.companyNumber }}ª Compañía</span>
              }
              <span class="text-caption text-muted-foreground ml-auto">{{ vehicleStatus(vehicle) }}</span>
            </span>
            <span class="text-caption text-muted-foreground font-mono">{{ vehicleTimes(vehicle) }}</span>
            @if (vehicle.crew.length) {
              <span class="flex flex-wrap gap-1">
                @for (member of vehicle.crew; track $index) {
                  <app-chip>{{ member.shortName }}{{ member.role === 'CREW' ? '' : ' · ' + roles[member.role] }}</app-chip>
                }
              </span>
            }
          </li>
        } @empty {
          <li class="text-body text-muted-foreground">No se despacharon carros.</li>
        }
      </ul>
    </section>

    <section class="bg-card border-border rounded-card flex flex-col gap-3 border p-4 material:border-0 material:shadow-xs @4xl:col-span-2" aria-labelledby="log-title">
      <h2 id="log-title"><app-section-label>Bitácora</app-section-label></h2>
      <ol class="flex flex-col">
        @for (line of incident.log; track line.id) {
          <li class="border-border flex gap-3 border-t py-2.5 first:border-t-0 first:pt-0">
            <span class="text-caption text-muted-foreground w-11 shrink-0 pt-px font-mono">{{ clock(line.occurredAt) }}</span>
            <span class="flex min-w-0 flex-col gap-0.5">
              <span class="text-body">{{ line.text }}</span>
              <span class="text-caption text-muted-foreground">{{ origins[line.origin] }}{{ line.vehicleCode ? ' · ' + line.vehicleCode : '' }}</span>
            </span>
          </li>
        } @empty {
          <li class="text-body text-muted-foreground">Sin registros.</li>
        }
      </ol>
    </section>
  `,
})
export class MyIncidentDetailComponent {
  readonly $incident = input.required<MyIncidentDetail>({ alias: 'incident' });

  protected readonly times = INCIDENT_TIMES;
  /** Persona buscada (contrato 23): sin datos sensibles. */
  protected readonly card = toMissingPersonCard;
  protected readonly segments = SEGMENTS;
  protected readonly statusLabels = INCIDENT_STATUS_LABELS;
  protected readonly responses = MY_RESPONSE_LABELS;
  protected readonly roles = CREW_ROLE_LABELS;
  protected readonly origins = LOG_ORIGIN_LABELS;
  protected readonly $day = computed(() => day(this.$incident().receivedAt));
  protected readonly $time = computed(() => clock(this.$incident().receivedAt));
  /** «Cap. Juan Soto · Capitán» o «nadie tomó el mando». */
  protected readonly $commander = computed(() => {
    const commander = this.$incident().commander;
    if (!commander) return 'nadie tomó el mando';
    return commander.roleName ? `${commander.name} · ${commander.roleName}` : commander.name;
  });

  protected clock(iso: string | null): string {
    return clock(iso);
  }

  protected duration(seconds: number | null): string {
    return segmentDuration(seconds);
  }

  protected vehicleStatus(vehicle: MyIncidentVehicle): string {
    const label = VEHICLE_STATUS_LABELS[vehicle.status] ?? vehicle.status;
    return label.charAt(0).toUpperCase() + label.slice(1);
  }

  /** «Salió 01:25 · llegó 01:31 · volvió 02:40». */
  protected vehicleTimes(vehicle: MyIncidentVehicle): string {
    const parts = [
      vehicle.departedAt && `Salió ${clock(vehicle.departedAt)}`,
      vehicle.arrivedAt && `llegó ${clock(vehicle.arrivedAt)}`,
      vehicle.returnedAt && `volvió ${clock(vehicle.returnedAt)}`,
    ].filter(Boolean);
    return parts.length ? parts.join(' · ') : 'Sin salida registrada';
  }
}
