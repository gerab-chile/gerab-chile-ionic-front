import { booleanAttribute, ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { ButtonComponent, ChipComponent, IconComponent, SectionLabelComponent } from 'src/ui';
import { SearchBoard, SearchTeam, TEAM_STATUS_LABELS, TEAM_TYPE_LABELS } from 'src/app/shared/searches';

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
      <button
        type="button"
        class="bg-card border-border rounded-card active:bg-muted flex flex-col gap-1.5 border p-4 text-left disabled:cursor-default"
        [disabled]="!$canCommand()"
        [attr.aria-label]="'Equipo ' + team.name + ($canCommand() ? ', editar' : '')"
        (click)="$edit.emit(team)">
        <span class="flex items-center gap-2">
          <span class="text-body-lg grow font-mono font-bold">{{ team.name }}</span>
          <app-chip [variant]="team.status === 'ACTIVE' ? 'success' : 'neutral'" dot>{{ statusLabels[team.status] }}</app-chip>
        </span>
        <span class="text-body">{{ typeLabels[team.type] }} · {{ team.memberPersonIds.length }} {{ team.memberPersonIds.length === 1 ? 'persona' : 'personas' }}</span>
        <span class="text-body text-muted-foreground">
          {{ leaderOf(team) }} · {{ sectorOf(team) }}
        </span>
      </button>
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

  protected readonly typeLabels = TEAM_TYPE_LABELS;
  protected readonly statusLabels = TEAM_STATUS_LABELS;
  protected readonly $teams = computed(() => [...this.$board().teams].sort((a, b) => Number(a.status === 'DISMISSED') - Number(b.status === 'DISMISSED') || a.name.localeCompare(b.name)));

  protected leaderOf(team: SearchTeam): string {
    const leader = this.$board().personnel.people.find((person) => person.id === team.leaderPersonId);
    return leader?.name ? `Jefe: ${leader.name}` : 'Sin jefe';
  }

  protected sectorOf(team: SearchTeam): string {
    const sector = this.$board().sectors.find((item) => item.id === team.sectorId);
    return sector ? `Sector ${sector.code}` : 'Sin sector';
  }
}
