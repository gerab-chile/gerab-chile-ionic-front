import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { ChipComponent, IconComponent, NoticeComponent, SectionLabelComponent } from 'src/ui';
import { clock, incidentNumberText, MATCH_LABELS, MutualAidView, REQUEST_STATUS } from './mutual-aid';

/**
 * Lo que ve el cuerpo que apoya (B) de la emergencia de A (contrato 61): la clave en su numeración, la dirección, el mando
 * y el canal, el punto de espera, el sector y la tarea de cada carro suyo, el MAYDAY que nombra a su gente, las alertas
 * forestales y la tabla de claves radiales de A traducidas. Sin la bitácora ni el personal de A. Lo usan la central de B,
 * su oficial a cargo y la tablet del carro enviado.
 */
@Component({
  selector: 'app-mutual-aid-view',
  imports: [ChipComponent, IconComponent, NoticeComponent, SectionLabelComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-3' },
  template: `
    @let view = $view();
    @let status = statusMeta[view.status];
    @for (mayday of $activeMaydays(); track mayday.id) {
      <app-notice variant="critical" icon="siren" title="MAYDAY · gente de tu cuerpo">Declarado {{ time(mayday.declaredAt) }}{{ mayday.place ? ' · ' + mayday.place : '' }}. Sigue las órdenes del mando de {{ view.fromTenant.name }}.</app-notice>
    }
    <div class="flex flex-wrap items-center gap-2">
      <span class="text-body-lg font-bold">{{ view.fromTenant.name }} · Emergencia {{ number() }}</span>
      <app-chip [variant]="status.variant"><app-icon [name]="status.icon" [size]="14" />{{ status.label }}</app-chip>
      @if (view.incident.drill) {
        <app-chip variant="warning">Simulacro</app-chip>
      }
    </div>
    <div class="flex flex-col gap-0.5">
      <span class="text-body">{{ view.incident.type.text }}</span>
      <span class="text-caption text-muted-foreground">{{ matchLabels[view.incident.type.matchedBy] }}</span>
    </div>
    @if (view.incident.addressLabel) {
      <p class="text-body flex items-start gap-2"><app-icon name="map-pin" [size]="18" class="mt-0.5 shrink-0" />{{ view.incident.addressLabel }}{{ view.incident.addressReference ? ' · ' + view.incident.addressReference : '' }}</p>
    }
    <dl class="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
      <dt class="text-caption text-muted-foreground">Mando</dt>
      <dd class="text-body">{{ view.command.commanderName ?? 'Sin informar' }}</dd>
      <dt class="text-caption text-muted-foreground">Canal</dt>
      <dd class="text-body font-mono">{{ view.command.radioChannel ?? 'Sin informar' }}</dd>
      @if (view.meetingPoint) {
        <dt class="text-caption text-muted-foreground">Punto de espera</dt>
        <dd class="text-body">{{ view.meetingPoint.label ?? 'Marcado en el mapa' }}</dd>
      }
    </dl>

    @if (view.units.length) {
      <app-section-label>Tus carros en la emergencia</app-section-label>
      <ul class="flex flex-col gap-2">
        @for (unit of view.units; track unit.unitId) {
          <li class="border-border rounded-card flex flex-col gap-1 border p-3">
            <span class="text-body font-bold">{{ unit.sector ? 'Sector ' + (unit.sector.code ?? '') + ' · ' + unit.sector.name : 'Sin sector todavía: esperando en el punto de espera' }}</span>
            @if (unit.sector; as sector) {
              <span class="text-caption text-muted-foreground">{{ sectorMeta(sector) }}</span>
              @if (sector.objective) {
                <span class="text-body">Objetivo: {{ sector.objective }}</span>
              }
            }
            @if (unit.task; as task) {
              <span class="text-body">Tarea: <b>{{ task.label }}</b>{{ task.detail ? ' · ' + task.detail : '' }}</span>
            }
            @if (unit.hazards.length) {
              <span class="text-body text-destructive flex items-center gap-1"><app-icon name="triangle-alert" [size]="16" />Riesgos: {{ hazardsText(unit.hazards) }}</span>
            }
          </li>
        }
      </ul>
    }

    @if (view.alerts.length) {
      <app-section-label>Alertas</app-section-label>
      @for (alert of view.alerts; track alert.id) {
        <app-notice variant="warning">{{ time(alert.raisedAt) }} · {{ alert.text }}</app-notice>
      }
    }

    @if (view.incident.wildfire && (view.map.escapeRoutes.length || view.map.safetyZones.length)) {
      <p class="text-body">
        {{ view.map.escapeRoutes.length }} {{ view.map.escapeRoutes.length === 1 ? 'ruta de escape' : 'rutas de escape' }} · {{ view.map.safetyZones.length }}
        {{ view.map.safetyZones.length === 1 ? 'zona segura' : 'zonas seguras' }}{{ view.map.perimeter ? ' · perímetro marcado' : '' }}
      </p>
    }

    @if (view.radioCodes.length) {
      <details class="border-border rounded-card border p-3">
        <summary class="text-body cursor-pointer font-bold">Claves radiales de {{ view.fromTenant.name }} · {{ view.radioCodes.length }}</summary>
        <table class="mt-2 w-full">
          <thead>
            <tr class="text-caption text-muted-foreground text-left">
              <th class="py-1 font-normal">Allá</th>
              <th class="py-1 font-normal">En tu cuerpo</th>
            </tr>
          </thead>
          <tbody>
            @for (code of view.radioCodes; track code.code) {
              <tr class="border-border border-t">
                <td class="text-body py-1 pr-2"><span class="font-mono">{{ code.code }}</span> {{ code.name }}</td>
                <td class="text-body py-1">
                  @if (code.translation.code) {
                    <span class="font-mono">{{ code.translation.code }}</span> {{ code.translation.name }}
                  } @else {
                    <span class="text-muted-foreground">Sin equivalencia</span>
                  }
                </td>
              </tr>
            }
          </tbody>
        </table>
      </details>
    }
    @if (view.updatedAt) {
      <p class="text-caption text-muted-foreground">Actualizado {{ time(view.updatedAt) }}. Sin la bitácora ni el personal de {{ view.fromTenant.name }}.</p>
    }
  `,
})
export class MutualAidViewComponent {
  readonly $view = input.required<MutualAidView>({ alias: 'view' });

  protected readonly statusMeta = REQUEST_STATUS;
  protected readonly matchLabels = MATCH_LABELS;
  protected readonly $activeMaydays = computed(() => this.$view().maydays.filter((mayday) => mayday.active));

  protected number() {
    return incidentNumberText(this.$view().incident);
  }

  protected time(iso: string) {
    return clock(iso);
  }

  protected sectorMeta(sector: NonNullable<MutualAidView['units'][number]['sector']>) {
    return [sector.leaderName ? `Jefe: ${sector.leaderName}` : null, sector.radioChannel].filter(Boolean).join(' · ');
  }

  protected hazardsText(hazards: MutualAidView['units'][number]['hazards']) {
    return hazards.map((hazard) => hazard.name ?? hazard.kind).join(', ');
  }
}
