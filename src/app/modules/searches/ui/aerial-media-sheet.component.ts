import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { readApiError } from 'src/app/core/utils';
import { AerialMedia, AerialReviewStatus, aerialErrorText, clock, MEDIA_STATUS_LABELS, REVIEW_STATUS_LABELS, SearchesApi } from 'src/app/shared/searches';
import { ButtonComponent, FormSheetComponent, IconComponent, NoticeComponent, SegmentedComponent, SegmentedOption, SignedImageComponent } from 'src/ui';

/** De qué se muestra el material: un sector, un vuelo o todo. */
export type AerialMediaFilter = Readonly<{ title: string; sectorId?: string | null; flightId?: string | null }>;
type StatusFilter = 'ALL' | AerialReviewStatus;

/**
 * El material aéreo de un sector o de un vuelo (contrato 65), en miniaturas, filtrado por su revisión. Tocar una abre
 * la revisión; «Revisar lo siguiente» parte la cola con ese filtro.
 */
@Component({
  selector: 'app-aerial-media-sheet',
  imports: [ButtonComponent, FormSheetComponent, IconComponent, NoticeComponent, SegmentedComponent, SignedImageComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    <app-form-sheet [open]="!!$filter()" [autofocus]="false" [title]="$filter()?.title ?? 'Material aéreo'" [description]="$total() === null ? '' : $total() + ($total() === 1 ? ' pieza' : ' piezas')" (dismiss)="$dismiss.emit()">
      <app-segmented label="Revisión" [options]="statuses" [value]="$status()" (valueChange)="$status.set($event)" />
      @if ($items().length) {
        <ul class="grid grid-cols-2 gap-2 sm:grid-cols-3" aria-label="Fotos y videos">
          @for (media of $items(); track media.id) {
            <li>
              <button type="button" class="border-border rounded-tile active:bg-muted flex w-full flex-col overflow-hidden border text-left" [attr.aria-label]="label(media)" (click)="open.emit(media.id)">
                <app-signed-image class="h-28 w-full" [alt]="label(media)" [src]="media.thumbnailUrl" [expiresAt]="media.thumbnailUrlExpiresAt">
                  <app-icon [name]="media.kind === 'VIDEO' ? 'video' : 'camera'" [size]="24" />
                </app-signed-image>
                <span class="text-caption flex items-center gap-1 p-1.5">
                  <app-icon [name]="media.kind === 'VIDEO' ? 'video' : 'camera'" [size]="14" class="shrink-0" />
                  <span class="truncate">{{ media.takenAt ? clock(media.takenAt) : 'Sin hora' }} · {{ media.sectorCode ?? 'sin sector' }}</span>
                </span>
                <span class="text-caption px-1.5 pb-1.5 font-bold" [class]="media.reviewStatus === 'POSSIBLE_CLUE' ? 'text-destructive' : media.reviewStatus === 'PENDING' ? 'text-warning' : 'text-muted-foreground'">
                  {{ media.status === 'READY' ? reviewLabels[media.reviewStatus] : mediaStatus[media.status] }}
                </span>
              </button>
            </li>
          }
        </ul>
        @if ($cursor()) {
          <button app-button type="button" variant="text" class="self-center" [loading]="$loading()" (click)="load(true)">Cargar más</button>
        }
      } @else if (!$loading()) {
        <p class="text-body text-muted-foreground">Nada {{ $status() === 'ALL' ? 'subido todavía' : 'con ese filtro' }}.</p>
      }
      @if ($problem(); as problem) {
        <app-notice variant="critical">{{ problem }}</app-notice>
      }
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$dismiss.emit()">Cerrar</button>
        @if ($canReview()) {
          <button app-button type="button" (click)="queue.emit({ sectorId: $filter()?.sectorId ?? null })">
            <app-icon name="scan-eye" [size]="18" />
            Revisar lo siguiente
          </button>
        }
      </ng-container>
    </app-form-sheet>
  `,
})
export class AerialMediaSheetComponent {
  readonly #api = inject(SearchesApi);

  readonly $incidentId = input.required<string>({ alias: 'incidentId' });
  readonly $filter = input<AerialMediaFilter | null>(null, { alias: 'filter' });
  readonly $canReview = input(false, { alias: 'canReview' });
  /** Para volver a leer después de una revisión. */
  readonly $refresh = input<unknown>(null, { alias: 'refresh' });
  readonly $dismiss = output<void>({ alias: 'dismiss' });
  readonly open = output<string>();
  readonly queue = output<Readonly<{ sectorId: string | null }>>();

  protected readonly clock = clock;
  protected readonly reviewLabels = REVIEW_STATUS_LABELS;
  protected readonly mediaStatus = MEDIA_STATUS_LABELS;
  protected readonly statuses: SegmentedOption<StatusFilter>[] = [
    { value: 'ALL', label: 'Todo' },
    { value: 'PENDING', label: 'Sin revisar' },
    { value: 'POSSIBLE_CLUE', label: 'Posible indicio' },
  ];
  protected readonly $status = signal<StatusFilter>('ALL');
  protected readonly $items = signal<readonly AerialMedia[]>([]);
  protected readonly $cursor = signal<string | null>(null);
  protected readonly $total = signal<number | null>(null);
  protected readonly $loading = signal(false);
  protected readonly $problem = signal<string | null>(null);
  readonly #key = computed(() => ({ filter: this.$filter(), status: this.$status(), refresh: this.$refresh() }));

  constructor() {
    effect(() => {
      const { filter } = this.#key();
      untracked(() => {
        if (filter) this.load(false);
      });
    });
  }

  protected label(media: AerialMedia): string {
    return `${media.kind === 'VIDEO' ? 'Video' : 'Foto'}${media.takenAt ? ' de las ' + clock(media.takenAt) : ''}, ${media.sectorCode ?? 'sin sector'}, ${media.status === 'READY' ? REVIEW_STATUS_LABELS[media.reviewStatus] : MEDIA_STATUS_LABELS[media.status]}`;
  }

  protected load(more: boolean) {
    const filter = this.$filter();
    if (!filter) return;
    const status = this.$status();
    this.$loading.set(true);
    this.$problem.set(null);
    this.#api
      .aerialMedia(this.$incidentId(), {
        ...(more && this.$cursor() ? { cursor: this.$cursor()! } : {}),
        ...(filter.sectorId ? { sectorId: filter.sectorId } : {}),
        ...(filter.flightId ? { flightId: filter.flightId } : {}),
        ...(status !== 'ALL' ? { reviewStatus: status } : {}),
      })
      .subscribe({
        next: (page) => {
          this.$loading.set(false);
          this.$items.update((items) => (more ? [...items, ...page.items] : page.items));
          this.$cursor.set(page.nextCursor);
          this.$total.set(page.total);
        },
        error: (error) => {
          this.$loading.set(false);
          const { code, details, status: http } = readApiError(error);
          this.$problem.set(http === 0 || http === -1 ? 'No hay conexión. Inténtalo de nuevo.' : aerialErrorText(code, details));
        },
      });
  }
}
