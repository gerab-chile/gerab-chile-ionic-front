import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { PaginationMeta } from 'src/app/core/standarized-response/standardized-pagination/pagination-meta.dto';
import { IconComponent } from '../../atoms';

/** Paginación compacta bajo una tabla: «1–10 de 37» + página anterior / siguiente. */
@Component({
  selector: 'app-pagination-table',
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'text-caption text-muted-foreground flex items-center gap-2 px-1 pt-3' },
  template: `
    @let p = $pagination();
    <span class="grow font-mono">{{ $from() }}–{{ $to() }} de {{ p.totalItems }}</span>
    <span class="hidden @md:inline">Página {{ p.page }} de {{ $totalPages() }}</span>
    <button
      type="button"
      class="text-foreground flex size-touch items-center justify-center rounded-full active:bg-muted disabled:opacity-40"
      aria-label="Página anterior"
      [disabled]="p.page <= 1"
      (click)="$pageChange.emit(p.page - 1)">
      <app-icon name="chevron-left" />
    </button>
    <button
      type="button"
      class="text-foreground flex size-touch items-center justify-center rounded-full active:bg-muted disabled:opacity-40"
      aria-label="Página siguiente"
      [disabled]="p.page >= $totalPages()"
      (click)="$pageChange.emit(p.page + 1)">
      <app-icon name="chevron-right" />
    </button>
  `,
})
export class PaginationTableComponent {
  readonly $pagination = input.required<PaginationMeta>({ alias: 'pagination' });
  readonly $pageChange = output<number>({ alias: 'pageChange' });

  protected readonly $totalPages = computed(() => Math.max(1, this.$pagination().totalPages));
  protected readonly $from = computed(() => {
    const { page, perPage, totalItems } = this.$pagination();
    return totalItems ? (page - 1) * perPage + 1 : 0;
  });
  protected readonly $to = computed(() => {
    const { page, perPage, totalItems } = this.$pagination();
    return Math.min(page * perPage, totalItems);
  });
}
