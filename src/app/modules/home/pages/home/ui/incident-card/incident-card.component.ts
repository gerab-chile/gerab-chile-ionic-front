import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { ButtonComponent, ChipComponent, DrillBannerComponent, HeadingComponent, IconComponent } from 'src/ui';
import { ActiveIncident } from '../../data-access/index';

/** Emergencia en curso de tu compañía (tarjeta roja del inicio). */
@Component({
  selector: 'app-incident-card',
  imports: [DrillBannerComponent, HeadingComponent, IconComponent, ChipComponent, ButtonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'bg-primary text-primary-foreground rounded-card flex flex-col gap-2.5 p-4', role: 'region', 'aria-label': 'Emergencia en curso' },
  template: `
    @let incident = $incident();
    <div class="flex items-center gap-2">
      <span class="bg-alarm ring-alarm/30 size-2.5 shrink-0 animate-pulse rounded-full ring-4" aria-hidden="true"></span>
      <span class="text-micro grow font-bold tracking-wide uppercase">{{ incident.isDrill ? 'Simulacro' : 'En curso' }} · Tu compañía</span>
      @if (incident.isDrill) {
        <app-drill-banner compact />
      }
      <span class="text-body font-mono whitespace-nowrap" [attr.aria-label]="'Tiempo desde el despacho ' + $timer()">{{ $timer() }}</span>
    </div>

    <div class="flex flex-wrap items-baseline gap-x-2.5">
      <span app-heading level="alarm-title" class="whitespace-nowrap">{{ incident.code }}</span>
      <h2 app-heading level="card-title">{{ incident.title }}</h2>
    </div>

    <p class="text-body flex items-center gap-1.5">
      <app-icon name="map-pin" [size]="18" />
      {{ incident.address }} · {{ incident.distance }}
    </p>

    <div class="flex flex-wrap gap-1.5">
      @for (vehicle of incident.vehicles; track vehicle.code) {
        <app-chip variant="on-primary">
          <span class="size-2 shrink-0 rounded-full" [class]="vehicle.state === 'en-route' ? 'bg-alarm' : 'bg-primary-foreground'" aria-hidden="true"></span>
          {{ vehicle.code }} {{ vehicle.label }}
        </app-chip>
      }
      <app-chip variant="on-primary">{{ incident.firefightersEnRoute }} voluntarios en camino</app-chip>
    </div>

    <div class="mt-0.5 flex gap-2">
      @if ($enRoute()) {
        <!-- Ya avisó: es un estado, no una acción. -->
        <p class="bg-primary-foreground text-primary rounded-button text-body flex min-h-touch flex-1 items-center justify-center gap-2 font-bold" role="status">
          <app-icon name="check" [size]="20" [strokeWidth]="2.4" />
          Vas en camino
        </p>
      } @else {
        <button app-button variant="alarm" class="flex-1" type="button" (click)="$going.emit()">
          <app-icon name="check" [size]="20" [strokeWidth]="2.4" />
          Voy en camino
        </button>
      }
      <button app-button variant="outline-inverse" class="w-24" type="button" (click)="$view.emit()">Ver</button>
    </div>
  `,
})
export class IncidentCardComponent {
  readonly $incident = input.required<ActiveIncident>({ alias: 'incident' });
  /** Segundos desde el despacho. */
  readonly $elapsed = input.required<number>({ alias: 'elapsed' });
  readonly $enRoute = input<boolean>(false, { alias: 'enRoute' });
  readonly $going = output<void>({ alias: 'going' });
  readonly $view = output<void>({ alias: 'view' });

  protected readonly $timer = computed(() => {
    const total = this.$elapsed();
    return [Math.floor(total / 3600), Math.floor((total % 3600) / 60), total % 60].map((n) => String(n).padStart(2, '0')).join(':');
  });
}
