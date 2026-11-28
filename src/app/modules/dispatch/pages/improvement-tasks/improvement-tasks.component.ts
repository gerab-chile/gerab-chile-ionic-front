import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { WhoamiService } from 'src/app/core/services/whoami';
import { readApiError } from 'src/app/core/utils';
import { AuthService } from 'src/app/modules/auth/pages/data-access';
import { ImprovementTask, ImprovementTaskComponent, ImprovementTaskStatus, REVIEW_CATEGORIES, ReviewCategory, reviewErrorText, ReviewsApi } from 'src/app/shared/reviews';
import { ButtonComponent, CentralHeaderComponent, EmptyStateComponent, FieldComponent, HeadingComponent, NoticeComponent, SelectComponent, SKELETONS, ToastService, ToggleComponent, TplStationScreenComponent } from 'src/ui';
import { centralNavFor } from '../../data-access';
import { ReportsNavComponent } from '../reports/ui/reports-nav.component';

type StatusFilter = 'OPEN' | 'DONE' | 'CANCELLED' | 'ALL';

/**
 * Informes › Tareas de mejora (contrato 39): las tareas de todas las revisiones, ordenadas por fecha, con filtros por
 * estado, categoría y vencidas. Cada una lleva a su revisión. «Hecha» en un toque para quien puede.
 */
@Component({
  selector: 'app-improvement-tasks',
  imports: [...SKELETONS, ButtonComponent, CentralHeaderComponent, EmptyStateComponent, FieldComponent, HeadingComponent, ImprovementTaskComponent, NoticeComponent, ReportsNavComponent, SelectComponent, ToggleComponent, TplStationScreenComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-tpl-station-screen>
      <app-central-header tplHeader [tenantName]="$tenantName()" [crestUrl]="$crestUrl()" subtitle="Informes · tareas de mejora" [nav]="$central().nav" [homeLink]="$central().homeLink" />
      <ng-container tplAside>
        <app-reports-nav />
        <section class="bg-card border-border rounded-card flex flex-col gap-3 border p-4" aria-label="Filtros">
          <app-field label="Estado" for="tasks-status">
            <select app-select id="tasks-status" [value]="$status()" (change)="setFilter('status', $any($event.target).value)">
              <option value="OPEN">Abiertas</option>
              <option value="DONE">Hechas</option>
              <option value="CANCELLED">Canceladas</option>
              <option value="ALL">Todas</option>
            </select>
          </app-field>
          <app-field label="Categoría" for="tasks-category">
            <select app-select id="tasks-category" [value]="$category()" (change)="setFilter('category', $any($event.target).value)">
              <option value="">Todas</option>
              @for (category of categories; track category.value) {
                <option [value]="category.value">{{ category.label }}</option>
              }
            </select>
          </app-field>
          <div class="flex items-center gap-3">
            <span class="text-body grow font-bold">Solo vencidas</span>
            <app-toggle ariaLabel="Solo vencidas" [checked]="$overdue()" (changed)="setFilter('overdue', $event)" />
          </div>
        </section>
      </ng-container>

      <h1 app-heading>Tareas de mejora</h1>
      @if (tasks.value(); as page) {
        <div class="grid gap-3 xl:grid-cols-2">
          @for (task of $rows(); track task.id) {
            <app-improvement-task [task]="task" showIncident [incidentLink]="['/dispatch/reports/reviews', task.incidentId]" [canComplete]="$canReview()" [busy]="$busy() === task.id" (complete)="complete($event)" />
          } @empty {
            <app-empty-state class="xl:col-span-2" icon="list-checks" title="Sin tareas con estos filtros" description="Las tareas se crean en la revisión de cada emergencia." />
          }
        </div>
        @if (page.hasMore) {
          <button app-button type="button" variant="tonal" class="self-start" [loading]="tasks.isLoading()" (click)="more()">Ver más</button>
        }
      } @else if (tasks.error()) {
        <app-notice variant="critical">No pudimos cargar las tareas. Revisa la conexión.</app-notice>
      } @else {
        <app-list-skeleton [rows]="5" label="Cargando las tareas…" />
      }
    </app-tpl-station-screen>
  `,
})
export class ImprovementTasksComponent {
  readonly #api = inject(ReviewsApi);
  readonly #toast = inject(ToastService);
  readonly #whoami = inject(WhoamiService);
  readonly #auth = inject(AuthService);

  readonly $tenantName = computed(() => this.#whoami.$whoami()?.user.tenantName ?? this.#auth.$user()?.tenantName ?? '');
  readonly $crestUrl = computed(() => this.#whoami.$whoami()?.user.tenantLogoUrl ?? null);
  readonly $central = computed(() => centralNavFor(this.#whoami.$permissions()));
  /** Quien firma partes puede marcar cualquiera hecha; el backend decide igual (403). */
  protected readonly $canReview = computed(() => this.#whoami.$permissions().has('incidents:close'));

  protected readonly categories = REVIEW_CATEGORIES;
  protected readonly $status = signal<StatusFilter>('OPEN');
  protected readonly $category = signal<ReviewCategory | ''>('');
  protected readonly $overdue = signal(false);
  protected readonly $busy = signal<string | null>(null);
  readonly #cursor = signal<string | undefined>(undefined);
  readonly #previous = signal<readonly ImprovementTask[]>([]);

  protected readonly tasks = rxResource({
    params: () => ({
      ...(this.$status() === 'ALL' ? {} : { status: [this.$status() as ImprovementTaskStatus] }),
      ...(this.$category() ? { category: this.$category() as ReviewCategory } : {}),
      ...(this.$overdue() ? { overdue: true } : {}),
      cursor: this.#cursor(),
    }),
    stream: ({ params }) => this.#api.tasks(params),
  });
  protected readonly $rows = computed(() => [...this.#previous(), ...(this.tasks.value()?.items ?? [])]);

  protected setFilter(key: 'status' | 'category' | 'overdue', value: string | boolean) {
    this.#previous.set([]);
    this.#cursor.set(undefined);
    if (key === 'status') this.$status.set(value as StatusFilter);
    if (key === 'category') this.$category.set(value as ReviewCategory | '');
    if (key === 'overdue') this.$overdue.set(value as boolean);
  }

  protected more() {
    const page = this.tasks.value();
    if (!page?.cursor) return;
    this.#previous.update((rows) => [...rows, ...page.items]);
    this.#cursor.set(page.cursor);
  }

  protected complete(task: ImprovementTask) {
    this.$busy.set(task.id);
    this.#api.setTaskStatus(task.id, 'DONE').subscribe({
      next: () => {
        this.$busy.set(null);
        this.#toast.show('Tarea hecha.', 'success');
        this.#previous.set([]);
        this.#cursor.set(undefined);
        this.tasks.reload();
      },
      error: (error) => {
        this.$busy.set(null);
        const { code, status } = readApiError(error);
        this.#toast.show(reviewErrorText(code, status), 'error');
      },
    });
  }
}
