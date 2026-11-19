import { booleanAttribute, ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { ButtonComponent, ChipComponent, IconComponent, SectionLabelComponent } from 'src/ui';
import { clock, REPORT_KIND_LABELS, reportDueLabel, SearchBoard, SearchReportKind, SearchTeam, TEAM_STATUS_LABELS, TEAM_TYPE_LABELS } from 'src/app/shared/searches';

/**
 * «Equipos» del tablero de la búsqueda (contrato 24, columna izquierda de `tablet-comando-01`): cada equipo con su tipo,
 * su jefe, cuántos son y su sector. Tocar uno lo edita (si se puede dirigir).
 */
@Component({
  selector: 'app-search-teams',
  imports: [ButtonComponent, ChipComponent, IconComponent, SectionLabelComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-3' },
  template: `
    <div class="flex items-center gap-2">
      <h2 class="grow"><app-section-label>Equipos · {{ $teams().length }}</app-section-label></h2>
      @if ($canCommand()) {
        <button app-button type="button" variant="text" (click)="$create.emit()">
          <app-icon name="plus" [size]="18" />
          Nuevo equipo
        </button>
      }
    </div>
    @for (team of $teams(); track team.id) {
      @let due = dueOf(team);
      <article
        class="bg-card rounded-card flex flex-col gap-1.5 border p-4"
        [class]="team.needsSupport || team.overdue || due?.overdue ? 'border-accent border-2' : 'border-border'"
        [attr.aria-label]="'Equipo ' + team.name">
        <span class="flex items-center gap-2">
          <span class="text-body-lg grow font-mono font-bold">{{ team.name }}</span>
          <app-chip [variant]="team.status === 'ACTIVE' ? 'success' : 'neutral'" dot>{{ statusLabels[team.status] }}</app-chip>
        </span>
        <span class="text-body">{{ typeLabels[team.type] }} · {{ team.memberPersonIds.length }} {{ team.memberPersonIds.length === 1 ? 'persona' : 'personas' }}</span>
        <span class="text-body text-muted-foreground">{{ leaderOf(team) }} · {{ sectorOf(team) }}</span>
        @if (team.needsSupport) {
          <span class="text-body text-accent flex items-center gap-1.5 font-bold"><app-icon name="triangle-alert" [size]="16" />Pide apoyo{{ team.lastReport?.note ? ': ' + team.lastReport!.note : '' }}</span>
        }
        @if (team.lastReport; as report) {
          <span class="text-body">Último reporte {{ clock(report.at) }}: {{ kindLabel(report.kind) }}{{ report.note && !team.needsSupport ? ' · ' + report.note : '' }}</span>
        }
        @if (due) {
          <span class="text-body flex items-center gap-1.5" [class]="due.overdue ? 'text-accent font-bold' : 'text-muted-foreground'">
            <app-icon [name]="due.overdue ? 'clock' : 'circle-check'" [size]="16" />
            {{ due.text }}{{ team.reportRequestedAt ? ' · reporte pedido ' + clock(team.reportRequestedAt) : '' }}
          </span>
        }
        @if ($canCommand()) {
          <span class="flex flex-wrap gap-2 pt-1">
            <button app-button type="button" variant="tonal" [attr.aria-label]="'Editar el equipo ' + team.name" (click)="$edit.emit(team)">
              <app-icon name="pencil" [size]="16" />
              Editar
            </button>
            @if (team.leaderPersonId && team.status === 'ACTIVE') {
              <button app-button type="button" variant="text" [attr.aria-label]="'Pedir reporte a ' + team.name" (click)="$requestReport.emit(team)">Pedir reporte</button>
            }
          </span>
        }
      </article>
    } @empty {
      <p class="text-body text-muted-foreground">
        Sin equipos.{{ $canCommand() ? ' Arma uno con quienes están en terreno y asígnale un sector.' : '' }}
      </p>
    }
  `,
})
export class SearchTeamsComponent {
  readonly $board = input.required<SearchBoard>({ alias: 'board' });
  readonly $canCommand = input(false, { alias: 'canCommand', transform: booleanAttribute });
  readonly $create = output<void>({ alias: 'create' });
  readonly $edit = output<SearchTeam>({ alias: 'edit' });
  readonly $requestReport = output<SearchTeam>({ alias: 'requestReport' });
  /** El reloj del tablero: el atraso se cuenta en el front con `reportDueAt`. */
  readonly $now = input(new Date(), { alias: 'now' });

  protected readonly clock = clock;

  protected readonly typeLabels = TEAM_TYPE_LABELS;
  protected readonly statusLabels = TEAM_STATUS_LABELS;
  protected readonly $teams = computed(() => [...this.$board().teams].sort((a, b) => Number(a.status === 'DISMISSED') - Number(b.status === 'DISMISSED') || a.name.localeCompare(b.name)));

  protected dueOf(team: SearchTeam) {
    return reportDueLabel(team.reportDueAt, this.$now());
  }

  protected kindLabel(kind: string): string {
    return REPORT_KIND_LABELS[kind as SearchReportKind] ?? kind;
  }

  protected leaderOf(team: SearchTeam): string {
    const leader = this.$board().personnel.people.find((person) => person.id === team.leaderPersonId);
    return leader?.name ? `Jefe: ${leader.name}` : 'Sin jefe';
  }

  protected sectorOf(team: SearchTeam): string {
    const sector = this.$board().sectors.find((item) => item.id === team.sectorId);
    return sector ? `Sector ${sector.code}` : 'Sin sector';
  }
}
