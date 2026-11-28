import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { WhoamiService } from 'src/app/core/services/whoami';
import { AuthService } from 'src/app/modules/auth/pages/data-access';
import { incidentNumber, IncidentReviewRow, ReviewsApi, shortDate } from 'src/app/shared/reviews';
import { ButtonComponent, CentralHeaderComponent, ChipComponent, EmptyStateComponent, HeadingComponent, IconComponent, NoticeComponent, SegmentedComponent, SKELETONS, TplStationScreenComponent } from 'src/ui';
import { centralNavFor } from '../../data-access';
import { ReportsNavComponent } from '../reports/ui/reports-nav.component';

/**
 * Informes › Revisiones (contrato 39): «Por hacer» (las que nacieron con el cierre operativo y nadie cerró) y
 * «Cerradas», con lo que GERAB notó (críticas y a revisar), lo anotado y las tareas abiertas de cada una.
 */
@Component({
  selector: 'app-reviews',
  imports: [...SKELETONS, ButtonComponent, CentralHeaderComponent, ChipComponent, EmptyStateComponent, HeadingComponent, IconComponent, NoticeComponent, ReportsNavComponent, RouterLink, SegmentedComponent, TplStationScreenComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-tpl-station-screen>
      <app-central-header tplHeader [tenantName]="$tenantName()" [crestUrl]="$crestUrl()" subtitle="Informes · revisiones post-emergencia" [nav]="$central().nav" [homeLink]="$central().homeLink" />
      <ng-container tplAside>
        <app-reports-nav />
        <p class="text-body text-muted-foreground">Cada emergencia deja su revisión al hacer el cierre operativo. La escriben quien firma el parte y quien estuvo a cargo.</p>
      </ng-container>

      <div class="flex flex-wrap items-center justify-between gap-3">
        <h1 app-heading>Revisiones</h1>
        <app-segmented label="Estado" [options]="tabs" [value]="$status()" (valueChange)="setStatus($event)" />
      </div>
      @if (reviews.value(); as page) {
        <ul class="flex flex-col gap-2">
          @for (row of $rows(); track row.incidentId) {
            <li>
              <a class="bg-card border-border rounded-card hover:bg-muted flex items-center gap-4 border p-4" [routerLink]="['/dispatch/reports/reviews', row.incidentId]">
                <span class="text-card-title w-24 shrink-0 font-mono whitespace-nowrap">{{ number(row) }}</span>
                <span class="flex min-w-0 grow flex-col">
                  <span class="text-body-lg font-bold">{{ row.type ? row.type.code + ' ' + row.type.name : 'Sin clave' }}</span>
                  <span class="text-caption text-muted-foreground">{{ day(row.receivedAt) }} · {{ row.items }} {{ row.items === 1 ? 'anotación' : 'anotaciones' }} · {{ row.openTasks }} {{ row.openTasks === 1 ? 'tarea abierta' : 'tareas abiertas' }}{{ row.completedAt ? ' · cerrada el ' + day(row.completedAt) : '' }}</span>
                </span>
                <span class="flex max-w-56 shrink-0 flex-wrap justify-end gap-2">
                  @if (row.isDrill) {
                    <app-chip variant="warning" dot>Simulacro</app-chip>
                  }
                  @if (row.critical) {
                    <app-chip variant="critical" dot>{{ row.critical }} {{ row.critical === 1 ? 'crítica' : 'críticas' }}</app-chip>
                  }
                  @if (row.warnings) {
                    <app-chip variant="warning" dot>{{ row.warnings }} a revisar</app-chip>
                  }
                </span>
                <app-icon name="chevron-right" [size]="20" class="text-muted-foreground shrink-0" />
              </a>
            </li>
          } @empty {
            <li>
              <app-empty-state icon="clipboard-check" [title]="$status() === 'DRAFT' ? 'Sin revisiones por hacer' : 'Sin revisiones cerradas'" description="Nacen solas con el cierre operativo de cada emergencia." />
            </li>
          }
        </ul>
        @if ($cursor()) {
          <button app-button type="button" variant="tonal" class="self-start" [loading]="reviews.isLoading()" (click)="more()">Ver más</button>
        }
      } @else if (reviews.error()) {
        <app-notice variant="critical">No pudimos cargar las revisiones. Revisa la conexión.</app-notice>
      } @else {
        <app-list-skeleton [rows]="5" label="Cargando las revisiones…" />
      }
    </app-tpl-station-screen>
  `,
})
export class ReviewsComponent {
  readonly #api = inject(ReviewsApi);
  readonly #whoami = inject(WhoamiService);
  readonly #auth = inject(AuthService);

  readonly $tenantName = computed(() => this.#whoami.$whoami()?.user.tenantName ?? this.#auth.$user()?.tenantName ?? '');
  readonly $crestUrl = computed(() => this.#whoami.$whoami()?.user.tenantLogoUrl ?? null);
  readonly $central = computed(() => centralNavFor(this.#whoami.$permissions()));

  protected readonly tabs = [
    { value: 'DRAFT' as const, label: 'Por hacer' },
    { value: 'COMPLETED' as const, label: 'Cerradas' },
  ];
  protected readonly $status = signal<'DRAFT' | 'COMPLETED'>('DRAFT');
  readonly #pageCursor = signal<string | undefined>(undefined);
  readonly #previous = signal<readonly IncidentReviewRow[]>([]);
  protected readonly reviews = rxResource({
    params: () => ({ status: this.$status(), cursor: this.#pageCursor() }),
    stream: ({ params }) => this.#api.reviews(params),
  });
  protected readonly $rows = computed(() => [...this.#previous(), ...(this.reviews.value()?.items ?? [])]);
  protected readonly $cursor = computed(() => (this.reviews.value()?.hasMore ? this.reviews.value()?.cursor : null));

  /** Otra pestaña: vuelve a la primera página. */
  protected setStatus(status: 'DRAFT' | 'COMPLETED') {
    this.#previous.set([]);
    this.#pageCursor.set(undefined);
    this.$status.set(status);
  }

  protected more() {
    const page = this.reviews.value();
    if (!page?.cursor) return;
    this.#previous.update((rows) => [...rows, ...page.items]);
    this.#pageCursor.set(page.cursor);
  }

  protected number(row: IncidentReviewRow): string {
    return incidentNumber(row);
  }

  protected day(iso: string): string {
    return shortDate(iso);
  }
}
