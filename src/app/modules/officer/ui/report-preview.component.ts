import { litersText, MATERIAL_REASON_LABELS, MaterialReportReason } from 'src/app/shared/logistics/logistics';
import { hectaresText } from 'src/app/shared/wildfire/wildfire';
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { FUEL_LABELS, thousands } from 'src/app/modules/unit/data-access/vehicle-tablet.labels';
import { DrillBannerComponent, HeadingComponent, IconComponent, SectionLabelComponent } from 'src/ui';
import { ReportContent } from '../data-access';

/**
 * Vista previa del parte (contrato 11, `content`: lo mismo que irá en el PDF): la emergencia, los tiempos clave, el
 * mando, los carros con su tripulación y bitácora, la toma de datos, las fotos y la bitácora de la emergencia.
 */
@Component({
  selector: 'app-report-preview',
  imports: [DrillBannerComponent, HeadingComponent, IconComponent, SectionLabelComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'bg-card border-border rounded-card flex flex-col gap-5 border p-4' },
  template: `
    @let content = $content();
    <div class="flex flex-col gap-1">
      @if (content.isDrill) {
        <app-drill-banner text="Parte de simulacro: no cuenta en los informes." />
      }
      <p class="text-caption text-muted-foreground">{{ content.tenantName }} · {{ content.isDrill ? 'Parte de simulacro S-' : 'Parte N° ' }}{{ content.number }}/{{ content.year }}</p>
      <h2 app-heading level="card-title">
        @if (content.confirmedType; as type) {
          <span class="text-accent">{{ type.code }}</span> {{ type.name }}
        } @else {
          Clave sin confirmar
        }
      </h2>
      <p class="text-body text-muted-foreground">
        {{ content.address.label ?? 'Punto marcado en el mapa' }}{{ content.address.commune && !content.address.label?.includes(content.address.commune) ? ', ' + content.address.commune : '' }}
        @if (content.preliminaryType && content.confirmedType && content.preliminaryType.code !== content.confirmedType.code) {
          · preliminar {{ content.preliminaryType.code }}
        }
        @if (content.falseAlarm) {
          · falsa alarma
        }
      </p>
      @if (content.commander; as commander) {
        <p class="text-body">A cargo: {{ commander.roleName ? commander.roleName + ' ' : '' }}{{ commander.name }} · desde {{ time(commander.since) }}</p>
      }
      <!-- Contrato 52: la superficie del incendio forestal, como irá en el PDF. -->
      @if (content.wildfire; as wildfire) {
        <p class="text-body"><b>Superficie afectada:</b> {{ hectares(wildfire.hectares) }} (al {{ time(wildfire.perimeterAt) }}){{ wildfire.controlledAt ? ' · controlado ' + time(wildfire.controlledAt) : '' }}</p>
      }
    </div>

    <!-- Contrato 53: las unidades externas y las horas-hombre por sector, como irán en el PDF. -->
    @if (content.taskForce; as taskForce) {
      @if (taskForce.externalUnits.length) {
        <section class="flex flex-col gap-2" aria-labelledby="report-external">
          <h3 id="report-external"><app-section-label>Unidades externas</app-section-label></h3>
          <ul class="text-body flex flex-col gap-1">
            @for (unit of taskForce.externalUnits; track $index) {
              <li>
                <b class="font-mono">{{ unit.callSign }}</b> · {{ unit.agencyName }} · {{ unit.peopleCount }} {{ unit.peopleCount === 1 ? 'persona' : 'personas' }}
                {{ unit.arrivedAt ? '· llegó ' + time(unit.arrivedAt) : '' }}{{ unit.releasedAt ? ' · se retiró ' + time(unit.releasedAt) : '' }}
                @if (unit.names.length) {
                  <span class="text-caption text-muted-foreground block">{{ unit.names.join(', ') }}</span>
                }
              </li>
            }
          </ul>
        </section>
      }
      @if (taskForce.sectors.length) {
        <section class="flex flex-col gap-2" aria-labelledby="report-sectors">
          <h3 id="report-sectors"><app-section-label>Sectores</app-section-label></h3>
          <ul class="text-body flex flex-col gap-1">
            @for (sector of taskForce.sectors; track $index) {
              <li>{{ sector.code ? 'Sector ' + sector.code + ' · ' : '' }}{{ sector.name }} · {{ personHours(sector.personHours) }}</li>
            }
          </ul>
        </section>
      }
    }

    <!-- Contrato 54: el resumen de logística, como irá en el PDF. -->
    @if (content.logistics; as logistics) {
      @if (logistics.waterLiters || logistics.portions || logistics.fuelLiters || logistics.materialLost.length) {
        <section class="flex flex-col gap-2" aria-labelledby="report-logistics">
          <h3 id="report-logistics"><app-section-label>Logística</app-section-label></h3>
          <dl class="text-body grid grid-cols-[1fr_auto] gap-x-4 gap-y-1.5">
            <dt class="text-muted-foreground">Agua entregada por cisternas</dt>
            <dd class="text-right font-mono">{{ liters(logistics.waterLiters) }} L</dd>
            <dt class="text-muted-foreground">Raciones entregadas</dt>
            <dd class="text-right font-mono">{{ logistics.portions }}</dd>
            <dt class="text-muted-foreground">Combustible cargado</dt>
            <dd class="text-right font-mono">{{ liters(logistics.fuelLiters) }} L</dd>
          </dl>
          @if (logistics.materialLost.length) {
            <ul class="text-body flex flex-col gap-1">
              @for (item of logistics.materialLost; track $index) {
                <li>{{ item.name }} · {{ item.quantity }} · {{ reasonLabel(item.reason) }}</li>
              }
            </ul>
          }
        </section>
      }
    }

    <section class="flex flex-col gap-2" aria-labelledby="report-times">
      <h3 id="report-times"><app-section-label>Tiempos</app-section-label></h3>
      <dl class="text-body grid grid-cols-[1fr_auto] gap-x-4 gap-y-1.5">
        @for (row of $times(); track row.label) {
          <dt class="text-muted-foreground">{{ row.label }}</dt>
          <dd class="text-right font-mono">{{ row.value }}</dd>
        }
      </dl>
    </section>

    <section class="flex flex-col gap-3" aria-labelledby="report-vehicles">
      <h3 id="report-vehicles"><app-section-label>Carros</app-section-label></h3>
      @for (vehicle of content.vehicles; track vehicle.code) {
        <div class="border-border flex flex-col gap-1 border-t pt-3 first-of-type:border-t-0 first-of-type:pt-0">
          <p class="text-body flex items-baseline justify-between gap-3">
            <b class="font-mono">{{ vehicle.code }}</b>
            <span class="text-muted-foreground font-mono">{{ time(vehicle.departedAt) }} → {{ time(vehicle.arrivedAt) }} → {{ time(vehicle.backAt) }}</span>
          </p>
          @if (vehicle.crew.length) {
            <p class="text-caption text-muted-foreground">{{ crewLine(vehicle.crew) }}</p>
          }
          @if (vehicle.log; as log) {
            <p class="text-caption">{{ logLine(log) }}</p>
          } @else {
            <p class="text-caption text-warning">Sin bitácora aprobada.</p>
          }
        </div>
      } @empty {
        <p class="text-body text-muted-foreground">Sin carros despachados.</p>
      }
    </section>

    @if (content.fieldReport.length) {
      <section class="flex flex-col gap-2" aria-labelledby="report-fields">
        <h3 id="report-fields"><app-section-label>Toma de datos</app-section-label></h3>
        <dl class="text-body flex flex-col gap-2">
          @for (field of content.fieldReport; track field.label) {
            <div class="flex flex-col">
              <dt class="text-caption text-muted-foreground flex items-center gap-1">
                {{ field.label }}
                @if (field.sensitive) {
                  <app-icon name="lock" [size]="12" aria-label="Dato sensible" />
                }
              </dt>
              <dd class="whitespace-pre-line">{{ field.value }}</dd>
            </div>
          }
        </dl>
      </section>
    }

    @if (content.photos.length) {
      <p class="text-body text-muted-foreground">{{ content.photos.length === 1 ? '1 foto' : content.photos.length + ' fotos' }} en el parte.</p>
    }

    @if (content.log.length) {
      <section class="flex flex-col gap-2" aria-labelledby="report-log">
        <h3 id="report-log"><app-section-label>Bitácora de la emergencia</app-section-label></h3>
        <ol class="text-body flex flex-col gap-1.5">
          @for (line of content.log; track $index) {
            <li class="flex gap-2.5">
              <span class="text-caption text-muted-foreground shrink-0 pt-px font-mono">{{ time(line.occurredAt) }}</span>
              <span>{{ line.text }}{{ line.actor ? ' · ' + line.actor : '' }}</span>
            </li>
          }
        </ol>
      </section>
    }
  `,
})
export class ReportPreviewComponent {
  protected readonly liters = litersText;
  protected reasonLabel(reason: MaterialReportReason): string {
    return MATERIAL_REASON_LABELS[reason].toLowerCase();
  }
  readonly $content = input.required<ReportContent>({ alias: 'content' });
  protected readonly hectares = hectaresText;

  /** «12,5 horas-hombre». */
  protected personHours(hours: number): string {
    return `${hours.toLocaleString('es-CL', { maximumFractionDigits: 1 })} ${hours === 1 ? 'hora-hombre' : 'horas-hombre'}`;
  }

  protected readonly $times = computed(() => {
    const times = this.$content().times;
    return [
      { label: 'Llamado', value: this.time(times.receivedAt) },
      { label: 'Alarma', value: this.time(times.alarmAt) },
      { label: 'Primera salida', value: this.time(times.firstDepartureAt) },
      { label: 'Primer carro en el lugar · 6-3', value: this.time(times.firstOnSceneAt) },
      { label: 'Controlado · 6-7', value: this.time(times.controlledAt) },
      { label: 'Cierre operativo', value: this.time(times.operationallyClosedAt) },
    ];
  });

  /** En la zona horaria del cuerpo, como irá en el PDF. */
  protected time(iso: string | null): string {
    if (!iso) return '—';
    return new Date(iso).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: this.$content().timeZone });
  }

  protected crewLine(crew: readonly { name: string; role: string }[]): string {
    return crew.map((member) => `${member.name} (${member.role})`).join(', ');
  }

  protected logLine(log: NonNullable<ReportContent['vehicles'][number]['log']>): string {
    const parts: string[] = [];
    if (log.odometerStartKm !== null && log.odometerEndKm !== null) parts.push(`${thousands(log.odometerEndKm - log.odometerStartKm)} km`);
    if (log.fuelLevel) parts.push(`combustible ${FUEL_LABELS[log.fuelLevel as keyof typeof FUEL_LABELS] ?? log.fuelLevel}`);
    if (log.waterUsedLiters !== null) parts.push(`≈ ${thousands(log.waterUsedLiters)} L de agua`);
    if (log.pumpMinutes !== null) parts.push(`bomba ${log.pumpMinutes} min`);
    if (log.notes) parts.push(log.notes);
    return parts.length ? parts.join(' · ') : 'Bitácora sin novedades.';
  }
}
