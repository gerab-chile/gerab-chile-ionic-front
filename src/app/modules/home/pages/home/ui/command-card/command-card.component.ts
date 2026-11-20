import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { CommandIncident } from 'src/app/modules/officer/data-access';
import { ButtonComponent, ChipComponent, DrillBannerComponent, HeadingComponent, IconComponent } from 'src/ui';

/**
 * Emergencia activa donde el oficial puede mandar (contrato 11, `GET /me/command-incidents`): «Tomar el mando» o, si ya
 * lo tiene, «Panel del oficial a cargo». Con el cierre operativo, avisa que el parte está por firmar.
 */
@Component({
  selector: 'app-command-card',
  imports: [DrillBannerComponent, ButtonComponent, ChipComponent, HeadingComponent, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'bg-card border-border rounded-card flex flex-col gap-2.5 border p-4 material:border-0 material:shadow-xs', role: 'region', 'aria-label': 'Mando de la emergencia' },
  template: `
    @let incident = $incident();
    <div class="flex items-center gap-2">
      <span class="text-micro text-muted-foreground grow font-bold tracking-wide uppercase">{{ incident.isCommander ? 'Estás a cargo' : 'Oficial' }} · {{ incident.isDrill ? 'S-' : 'N° ' }}{{ incident.number }}</span>
      @if (incident.isDrill) {
        <app-drill-banner compact />
      }
      @if (incident.pendingSignature) {
        <app-chip variant="warning" dot>Parte por firmar</app-chip>
      }
    </div>
    <div class="flex flex-wrap items-baseline gap-x-2.5">
      @if (incident.typeCode) {
        <span app-heading level="card-title" class="text-accent whitespace-nowrap">{{ incident.typeCode }}</span>
      }
      <h2 app-heading level="card-title" class="line-clamp-2" [attr.title]="incident.typeName">{{ incident.typeName ?? (incident.isDrill ? 'Simulacro S-' : 'Emergencia N° ') + incident.number }}</h2>
    </div>
    <p class="text-body text-muted-foreground flex items-center gap-1.5">
      <app-icon name="map-pin" [size]="18" />
      {{ incident.address ?? 'Punto marcado en el mapa' }} · {{ $commander() }}
    </p>
    @if (incident.isCommander) {
      <button app-button type="button" (click)="$open.emit()">
        <app-icon name="clipboard-check" [size]="20" />
        {{ incident.pendingSignature ? 'Firmar el parte' : 'Panel del oficial a cargo' }}
      </button>
    } @else {
      <div class="flex gap-2">
        <button app-button class="flex-1" type="button" (click)="$take.emit()">Tomar el mando · 7-0</button>
        <button app-button variant="tonal" class="w-24" type="button" (click)="$open.emit()">Ver</button>
      </div>
    }
  `,
})
export class CommandCardComponent {
  readonly $incident = input.required<CommandIncident>({ alias: 'incident' });
  readonly $open = output<void>({ alias: 'open' });
  readonly $take = output<void>({ alias: 'take' });

  protected readonly $commander = computed(() => {
    const incident = this.$incident();
    if (incident.isCommander) return 'a cargo: tú';
    return incident.commander ? `a cargo: ${incident.commander.name}` : 'sin oficial a cargo';
  });
}
