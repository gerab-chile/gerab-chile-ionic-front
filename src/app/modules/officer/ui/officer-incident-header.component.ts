import { minutesUntil } from 'src/app/shared/routing';
import { commandModeLabel } from 'src/app/shared/command';
import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { VEHICLE_STATUS_LABELS } from 'src/app/modules/alerts/data-access';
import { DrillBannerComponent, HeadingComponent, IconComponent } from 'src/ui';
import { CommandPanel, rankPrefix, stopwatch } from '../data-access';

/**
 * Encabezado oscuro del panel del oficial (`*-06-panel-oficial`): clave y nombre, cronómetro desde el llamado,
 * dirección, quién está a cargo y los carros con su estado. Va en modo noche (clase `dark`) también con la app en claro,
 * como en el mockup. La clave confirmada se cambia desde aquí.
 */
@Component({
  selector: 'app-officer-incident-header',
  imports: [DrillBannerComponent, HeadingComponent, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'dark bg-background text-foreground rounded-card flex flex-col gap-2 p-4', role: 'region', 'aria-label': 'Emergencia' },
  template: `
    @let incident = $panel().incident;
    @if (incident.isDrill) {
      <app-drill-banner compact class="self-start" />
    }
    <div class="flex items-baseline gap-2">
      @if ($type(); as type) {
        <span app-heading level="alarm-title" class="text-accent whitespace-nowrap">{{ type.code }}</span>
      }
      <h2 app-heading level="card-title" class="line-clamp-3 grow" [attr.title]="$type()?.name">{{ $type()?.name ?? (incident.isDrill ? 'Simulacro S-' : 'Emergencia N° ') + incident.number }}</h2>
      <span class="text-body-lg shrink-0 font-mono" [attr.aria-label]="'Tiempo desde el llamado ' + $timer()">{{ $timer() }}</span>
    </div>
    <p class="text-body text-muted-foreground">{{ incident.address.label ?? 'Punto marcado en el mapa' }} · {{ $commanderLine() }}</p>
    @if ($sciLabel(); as sci) {
      <span class="text-caption bg-info-muted text-info inline-flex items-center gap-1 self-start rounded-full px-2.5 py-1 font-bold">
        <app-icon name="flag" [size]="14" [strokeWidth]="2.4" />
        {{ sci }}
      </span>
    }
    <button type="button" class="text-body text-muted-foreground flex min-h-touch items-center gap-1.5 self-start underline-offset-4 hover:underline" (click)="$confirmType.emit()">
      <app-icon name="pencil" [size]="16" />
      {{ incident.confirmedType ? 'Clave confirmada · cambiar' : 'Confirmar la clave' }}
    </button>
    @if (incident.dispatches.length) {
      <ul class="flex flex-wrap gap-1.5" aria-label="Carros">
        @for (dispatch of incident.dispatches; track dispatch.id) {
          <li class="bg-muted text-body flex items-center gap-2 rounded-full px-3 py-1">
            <b class="font-mono font-semibold">{{ dispatch.vehicleCode }}</b>
            <span class="text-muted-foreground first-letter:uppercase">{{ statusLabels[dispatch.vehicleStatus] ?? dispatch.vehicleStatus }}{{ eta(dispatch) }}</span>
          </li>
        }
      </ul>
    }
  `,
})
export class OfficerIncidentHeaderComponent {
  readonly $panel = input.required<CommandPanel>({ alias: 'panel' });
  /** Segundos desde el llamado. */
  readonly $elapsed = input.required<number>({ alias: 'elapsed' });
  /** Ya tomé el mando en el celular aunque el panel todavía no lo traiga. */
  readonly $isCommander = input(false, { alias: 'isCommander' });
  readonly $confirmType = output<void>({ alias: 'confirmType' });

  protected readonly statusLabels = VEHICLE_STATUS_LABELS;

  /** « · 4 min» de un carro en ruta (contrato 30); `elapsed` cambia cada segundo y vuelve a pintar. */
  protected eta(dispatch: CommandPanel['incident']['dispatches'][number]): string {
    if (dispatch.vehicleStatus !== 'EN_ROUTE') return '';
    const minutes = minutesUntil(dispatch.arrivalAt) ?? dispatch.etaMinutes;
    return minutes === null ? '' : ` · ${minutes} min`;
  }
  protected readonly $timer = computed(() => stopwatch(this.$elapsed()));
  /** La confirmada, si no la preliminar. */
  protected readonly $type = computed(() => {
    const incident = this.$panel().incident;
    return incident.confirmedType ?? incident.type ?? incident.preliminaryType;
  });
  /** Contrato 33: con SCI completo, «CI» en vez de «a cargo». */
  protected readonly $sciLabel = computed(() => commandModeLabel(this.$panel().incident.command?.effectiveSci, this.$panel().incident.isDrill));
  protected readonly $commanderLine = computed(() => {
    const commander = this.$panel().commander;
    const title = this.$panel().incident.command?.effectiveSci === 'FULL' ? 'CI' : 'a cargo';
    if (this.$isCommander() && (!commander || commander.firefighterId !== this.$panel().me.firefighterId)) return `${title}: tú`;
    if (!commander) return 'sin oficial a cargo';
    const rank = rankPrefix(commander.roleName);
    const via = commander.assignedVia === 'VEHICLE_TABLET' ? ' · desde la tablet' : '';
    return `${title}: ${rank ? rank + ' ' : ''}${commander.name}${this.$isCommander() ? ' (tú)' : ''}${via}`;
  });
}
