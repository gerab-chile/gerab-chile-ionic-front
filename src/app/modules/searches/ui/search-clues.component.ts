import { booleanAttribute, ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { CLUE_STATUS_LABELS, CLUE_TYPE_LABELS, clock, SearchBoard, SearchClue } from 'src/app/shared/searches';
import { ButtonComponent, ChipComponent, IconComponent, SectionLabelComponent } from 'src/ui';

/**
 * «Indicios» del tablero (contrato 25): los por revisar primero, con su tipo, sector, quién lo encontró y la hora.
 * Tocar uno abre su detalle (fotos, revisión y entrega).
 */
@Component({
  selector: 'app-search-clues',
  imports: [ButtonComponent, ChipComponent, IconComponent, SectionLabelComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-2' },
  template: `
    <div class="flex items-center gap-2">
      <h2 class="grow"><app-section-label>Indicios · {{ $board().clues.length }}{{ $toReview() ? ' · ' + $toReview() + ' por revisar' : '' }}</app-section-label></h2>
      @if ($canCommand()) {
        <button app-button type="button" variant="text" (click)="$create.emit()">
          <app-icon name="plus" [size]="18" />
          Indicio
        </button>
      }
    </div>
    @for (clue of $clues(); track clue.id) {
      <button type="button" class="bg-card border-border rounded-card active:bg-muted flex flex-col gap-1 border p-3 text-left" [attr.aria-label]="'Indicio: ' + types[clue.type] + ', ' + statuses[clue.status]" (click)="$open.emit(clue)">
        <span class="flex items-center gap-2">
          <span class="text-body grow font-bold">{{ types[clue.type] }}</span>
          <app-chip [variant]="clue.status === 'VERIFIED' ? 'success' : clue.status === 'DISCARDED' ? 'neutral' : 'warning'">{{ statuses[clue.status] }}</app-chip>
        </span>
        <span class="text-body line-clamp-2">{{ clue.description }}</span>
        <span class="text-caption text-muted-foreground">
          {{ clock(clue.foundAt) }} · {{ sectorOf(clue) }} · {{ clue.foundBy.name ?? 'puesto' }}{{ clue.files.length ? ' · ' + clue.files.length + (clue.files.length === 1 ? ' foto' : ' fotos') : '' }}{{ clue.custody.length ? ' · entregado' : '' }}
        </span>
      </button>
    } @empty {
      <p class="text-body text-muted-foreground">Sin indicios todavía.</p>
    }
  `,
})
export class SearchCluesComponent {
  readonly $board = input.required<SearchBoard>({ alias: 'board' });
  readonly $canCommand = input(false, { alias: 'canCommand', transform: booleanAttribute });
  readonly $open = output<SearchClue>({ alias: 'open' });
  readonly $create = output<void>({ alias: 'create' });

  protected readonly types = CLUE_TYPE_LABELS;
  protected readonly statuses = CLUE_STATUS_LABELS;
  protected readonly clock = clock;
  protected readonly $toReview = computed(() => this.$board().clues.filter((clue) => clue.status === 'REPORTED').length);
  protected readonly $clues = computed(() =>
    [...this.$board().clues].sort((a, b) => Number(a.status !== 'REPORTED') - Number(b.status !== 'REPORTED') || b.foundAt.localeCompare(a.foundAt)),
  );

  protected sectorOf(clue: SearchClue): string {
    const sector = this.$board().sectors.find((item) => item.id === clue.sectorId);
    return sector ? `Sector ${sector.code}` : 'fuera de los sectores';
  }
}
