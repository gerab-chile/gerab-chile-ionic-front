import { incidentNumberLabel } from 'src/app/shared/drills';
import { DrillBannerComponent, IconComponent } from 'src/ui';
import { minutesUntil } from 'src/app/shared/routing';
import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { coverageLine, INCIDENT_STATUS_LABELS, IncidentPriority, IncidentSummary } from '../../../data-access';

const PRIORITY_BADGE: Record<IncidentPriority, string> = {
  LIFE_THREAT: 'bg-accent text-background',
  HIGH: 'bg-accent text-background',
  MEDIUM: 'bg-warning text-background',
  LOW: 'bg-inactive text-background',
};

/** Emergencia activa en la lista de la central (escritorio-01): número, clave, tiempo, nombre, dirección y carros. */
@Component({
  selector: 'app-incident-summary-card',
  imports: [DrillBannerComponent, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    @let incident = $incident();
    <button
      type="button"
      class="bg-card rounded-card flex w-full flex-col gap-2 border p-3.5 text-left focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-foreground"
      [class]="$selected() ? 'border-accent border-2' : 'border-border'"
      [attr.aria-pressed]="$selected()"
      (click)="$choose.emit()">
      <span class="flex items-center gap-2.5">
        <span class="font-display text-body-lg flex h-7 min-w-7 shrink-0 items-center justify-center rounded-md px-1 font-bold" [class]="$badge()">{{ numberLabel(incident.number, incident.isDrill) }}</span>
        <span class="text-body-lg font-mono whitespace-nowrap">{{ incident.type?.code ?? 'Sin clave' }}</span>
        <span class="grow"></span>
        <span class="text-body text-muted-foreground font-mono" [attr.aria-label]="'Tiempo desde la alarma ' + $elapsed()">{{ $elapsed() }}</span>
      </span>
      @if (incident.isDrill) {
        <app-drill-banner compact class="self-start" />
      }
      @if (incident.type) {
        <span class="text-body-lg font-bold">{{ incident.type.name }}</span>
      }
      <span class="text-body text-muted-foreground">{{ incident.address.label ?? 'Punto marcado en el mapa' }}</span>
      @if (incident.dispatchedVehicles.length) {
        <span class="flex flex-wrap gap-1.5">
          @for (vehicle of incident.dispatchedVehicles; track vehicle.vehicleId) {
            <span class="text-caption bg-muted border-border rounded-md border px-2 py-0.5 font-mono">{{ vehicle.code }}{{ eta(vehicle) }}</span>
          }
        </span>
      } @else {
        <span class="text-caption text-warning font-bold">Sin carros despachados</span>
      }
      <!-- Contrato 36: bombero en peligro. -->
      @if (incident.activeMaydays) {
        <span class="text-caption bg-primary text-primary-foreground inline-flex items-center gap-1 self-start rounded-full px-2.5 py-1 font-bold">
          <app-icon name="siren" [size]="14" [strokeWidth]="2.4" />
          MAYDAY{{ incident.activeMaydays > 1 ? ' · ' + incident.activeMaydays : '' }}
        </span>
      }
      <!-- Contrato 34: pedidos del mando sin atender. -->
      @if (incident.pendingCommandRequests) {
        <span class="text-caption bg-warning-muted text-warning inline-flex items-center gap-1 self-start rounded-full px-2.5 py-1 font-bold">
          <app-icon name="megaphone" [size]="14" [strokeWidth]="2.4" />
          {{ incident.pendingCommandRequests === 1 ? '1 pedido del mando' : incident.pendingCommandRequests + ' pedidos del mando' }}
        </span>
      }
      <!-- Contrato 35: personas sin confirmar en el último control de personal. -->
      @if (incident.personnelMissing) {
        <span class="text-caption bg-primary-muted text-accent inline-flex items-center gap-1 self-start rounded-full px-2.5 py-1 font-bold">
          <app-icon name="octagon-alert" [size]="14" [strokeWidth]="2.4" />
          {{ incident.personnelMissing === 1 ? '1 sin confirmar en el control' : incident.personnelMissing + ' sin confirmar en el control' }}
        </span>
      }
      @if (incident.respondersGoing) {
        <span class="text-caption text-muted-foreground">{{ incident.respondersGoing }} {{ incident.respondersGoing === 1 ? 'voluntario va' : 'voluntarios van' }}</span>
      }
      @if ($coverage(); as coverage) {
        <span class="text-body font-bold" [class]="coverage.covered ? 'text-success' : 'text-warning'">{{ coverage.text }}</span>
      }
      @if (incident.status !== 'ACTIVE') {
        <span class="text-caption text-muted-foreground">{{ statusLabel(incident.status) }}</span>
      }
    </button>
  `,
})
export class IncidentSummaryCardComponent {
  readonly $incident = input.required<IncidentSummary>({ alias: 'incident' });
  protected readonly numberLabel = incidentNumberLabel;
  readonly $now = input.required<Date>({ alias: 'now' });
  readonly $selected = input<boolean>(false, { alias: 'selected' });

  /** « · 4 min» de un carro en ruta (contrato 30), descontado desde su hora de llegada. */
  protected eta(vehicle: IncidentSummary['dispatchedVehicles'][number]): string {
    if (vehicle.vehicleStatus !== 'EN_ROUTE') return '';
    const minutes = minutesUntil(vehicle.arrivalAt, this.$now().getTime()) ?? vehicle.etaMinutes;
    return minutes === null ? '' : ` · ${minutes} min`;
  }
  readonly $choose = output<void>({ alias: 'choose' });

  protected readonly $badge = computed(() => PRIORITY_BADGE[this.$incident().priority]);
  protected readonly $coverage = computed(() => coverageLine(this.$incident().coverage));

  protected statusLabel(status: string): string {
    return INCIDENT_STATUS_LABELS[status] ?? status;
  }
  /** «00:19:02» desde la alarma. */
  protected readonly $elapsed = computed(() => {
    const seconds = Math.max(0, Math.floor((this.$now().getTime() - new Date(this.$incident().createdAt).getTime()) / 1000));
    return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60].map((n) => String(n).padStart(2, '0')).join(':');
  });
}
