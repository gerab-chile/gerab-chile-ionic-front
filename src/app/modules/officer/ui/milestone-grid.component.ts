import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { IconComponent, SectionLabelComponent } from 'src/ui';
import { clockTime, IncidentMilestoneType, MILESTONE_TILES } from '../data-access';
import { MilestoneMark } from '../data-access/officer-panel.store';

/**
 * «Hitos · un toque» (`*-06-panel-oficial`): seis botones en tres columnas. Marcado queda en verde y con su hora (el
 * estado no va solo por color); tocarlo otra vez ofrece anularlo. Sin el mando quedan deshabilitados.
 */
@Component({
  selector: 'app-milestone-grid',
  imports: [IconComponent, SectionLabelComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-2.5' },
  template: `
    <div class="flex items-baseline justify-between gap-3">
      <h2><app-section-label>Hitos · un toque</app-section-label></h2>
      <span class="text-caption text-muted-foreground">Van a la bitácora y a la central</span>
    </div>
    <div class="grid grid-cols-3 gap-2">
      @for (tile of tiles; track tile.type) {
        @let mark = $marks().get(tile.type);
        <button
          type="button"
          class="rounded-tile flex min-h-23 flex-col justify-between border p-2.5 text-left disabled:opacity-55"
          [class]="mark ? 'bg-success-muted text-success-muted-foreground border-success' : 'bg-card border-border'"
          [disabled]="$disabled()"
          [attr.aria-pressed]="!!mark"
          [attr.aria-label]="tile.label + (mark ? ', marcado a las ' + clock(mark.occurredAt) + (mark.pending ? ', por enviar' : '') : '')"
          (click)="mark ? $void.emit(tile.type) : $mark.emit(tile.type)">
          <span class="flex items-center">
            <app-icon [name]="tile.icon" [size]="24" [strokeWidth]="1.9" [class.text-accent]="!mark" />
            <span class="grow"></span>
            @if (mark) {
              <span class="text-caption font-mono font-semibold">{{ mark.pending ? 'Enviando' : clock(mark.occurredAt) }}</span>
            }
          </span>
          <span class="text-body leading-tight font-semibold">{{ tile.label }}</span>
        </button>
      }
    </div>
  `,
})
export class MilestoneGridComponent {
  readonly $marks = input.required<ReadonlyMap<IncidentMilestoneType, MilestoneMark>>({ alias: 'marks' });
  readonly $disabled = input(false, { alias: 'disabled' });
  readonly $mark = output<IncidentMilestoneType>({ alias: 'mark' });
  readonly $void = output<IncidentMilestoneType>({ alias: 'void' });

  protected readonly tiles = MILESTONE_TILES;
  protected readonly clock = clockTime;
}
