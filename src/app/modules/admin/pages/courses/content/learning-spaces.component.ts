import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { skip } from 'rxjs';
import { registerPullToRefresh } from 'src/app/core/services/pull-to-refresh';
import { RealtimeService } from 'src/app/core/services/realtime';
import { readApiError } from 'src/app/core/utils';
import { LearningApi, learningErrorText, SPACE_STATUS, SpaceSummary, updatedText } from 'src/app/shared/learning';
import { ChipComponent, EmptyStateComponent, FieldComponent, HeadingComponent, IconComponent, InputComponent, ListSkeletonComponent, NoticeComponent } from 'src/ui';

/**
 * Administración › «Estudio de cursos» (contrato 49, `learning:manage`): cada curso del catálogo con su estado
 * (sin contenido, borrador o publicado), lecciones, material y asignaciones. Tocar uno abre su contenido.
 */
@Component({
  selector: 'app-learning-spaces',
  imports: [ChipComponent, EmptyStateComponent, FieldComponent, HeadingComponent, IconComponent, InputComponent, ListSkeletonComponent, NoticeComponent, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-3.5' },
  template: `
    <h1 app-heading>Estudio de cursos</h1>
    <p class="text-body text-muted-foreground">Sube el material de cada curso del catálogo, ordénalo en lecciones, publícalo y asígnalo.</p>
    <app-field label="Buscar curso" for="spaces-search">
      <input app-input id="spaces-search" type="search" autocomplete="off" enterkeyhint="search" [value]="$search()" (input)="$search.set($any($event.target).value)" />
    </app-field>
    @if ($error(); as error) {
      <app-notice variant="warning">{{ error }}</app-notice>
    }
    @if ($shown(); as list) {
      @for (space of list; track space.courseId) {
        <a class="bg-card border-border rounded-card material:border-0 material:shadow-xs flex flex-col gap-1 border p-4" [routerLink]="['/admin/learning', space.courseId]" [attr.aria-label]="'Contenido de ' + space.name">
          <div class="flex flex-wrap items-start gap-2">
            <b class="text-body min-w-0 grow">{{ space.name }}</b>
            @if (space.courseArchived) {
              <app-chip><app-icon name="archive" [size]="14" />Archivado</app-chip>
            }
            <app-chip [variant]="status(space).tone"><app-icon [name]="status(space).icon" [size]="14" />{{ status(space).label }}</app-chip>
          </div>
          <span class="text-caption text-muted-foreground">
            {{ space.lessonCount }} {{ space.lessonCount === 1 ? 'lección' : 'lecciones' }} · {{ space.materialCount }} material{{ space.materialCount === 1 ? '' : 'es' }} ·
            {{ space.assignmentCount }} asignaci{{ space.assignmentCount === 1 ? 'ón' : 'ones' }}{{ space.audience === 'ASSIGNED_ONLY' ? ' · solo asignados' : '' }}{{
              space.contentUpdatedAt ? ' · ' + updated(space.contentUpdatedAt) : ''
            }}
          </span>
        </a>
      } @empty {
        <app-empty-state icon="book-open" title="Sin cursos" [description]="$search() ? 'Nada con ese nombre.' : 'Agrega cursos en el catálogo para subirles material.'" />
      }
    } @else if (!$error()) {
      <app-list-skeleton rows="4" label="Cargando los cursos…" />
    }
  `,
})
export class LearningSpacesComponent {
  readonly #api = inject(LearningApi);
  readonly #realtime = inject(RealtimeService);

  protected readonly $search = signal('');
  protected readonly $list = signal<readonly SpaceSummary[] | null>(null);
  protected readonly $error = signal<string | null>(null);
  /** Los publicados y borradores primero; los archivados del catálogo al final. */
  protected readonly $shown = computed(() => {
    const list = this.$list();
    if (!list) return null;
    const q = this.$search().trim().toLocaleLowerCase('es');
    const rank = (s: SpaceSummary) => (s.courseArchived ? 3 : s.status === 'NONE' ? 2 : s.status === 'DRAFT' ? 1 : 0);
    return list.filter((s) => !q || s.name.toLocaleLowerCase('es').includes(q)).sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name, 'es'));
  });

  constructor() {
    this.#load();
    this.#realtime
      .watch({ rooms: () => [this.#realtime.tenantRoom()], types: ['learning.updated'], pollMs: 120_000 })
      .pipe(skip(1), takeUntilDestroyed())
      .subscribe(() => this.#load());
    registerPullToRefresh(() => this.#load());
  }

  #load(): Promise<void> {
    return new Promise((resolve) =>
      this.#api.spaces().subscribe({
        next: (list) => {
          this.$error.set(null);
          this.$list.set(list);
          resolve();
        },
        error: (error) => {
          const { code, status, details } = readApiError(error);
          this.$error.set(learningErrorText(code, status, details));
          resolve();
        },
      }),
    );
  }

  protected status = (space: SpaceSummary) => SPACE_STATUS[space.status];
  protected updated = updatedText;
}
