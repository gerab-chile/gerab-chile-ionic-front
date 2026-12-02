import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, debounceTime, EMPTY, switchMap, tap } from 'rxjs';
import { readApiError } from 'src/app/core/utils';
import { dueText, LearningApi, learningErrorText, PROGRESS_TAG, StudyCourseSummary } from 'src/app/shared/learning';
import { ChipComponent, EmptyStateComponent, FieldComponent, IconComponent, InputComponent, ListSkeletonComponent, NoticeComponent, ProgressBarComponent } from 'src/ui';

/**
 * «Estudiar» en «Mis cursos» (contrato 49): los cursos asignados primero (con la fecha límite) y después los publicados,
 * con un buscador. Cada uno con su estado (texto e ícono) y su avance.
 */
@Component({
  selector: 'app-study-list',
  imports: [ChipComponent, EmptyStateComponent, FieldComponent, IconComponent, InputComponent, ListSkeletonComponent, NoticeComponent, ProgressBarComponent, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-3' },
  template: `
    <app-field label="Buscar curso" for="study-search">
      <input app-input id="study-search" type="search" autocomplete="off" enterkeyhint="search" [value]="$search()" (input)="$search.set($any($event.target).value)" />
    </app-field>
    @if ($error(); as error) {
      <app-notice variant="warning">{{ error }}</app-notice>
    }
    @if ($items(); as items) {
      @for (course of items; track course.courseId) {
        <a class="bg-card border-border rounded-card material:border-0 material:shadow-xs flex flex-col gap-2 border p-4" [routerLink]="['/my-courses/study', course.courseId]" [attr.aria-label]="'Estudiar ' + course.name">
          <div class="flex items-start gap-2">
            <app-icon name="book-open" [size]="20" class="text-muted-foreground mt-0.5" />
            <span class="flex min-w-0 grow flex-col">
              <b class="text-body">{{ course.name }}</b>
              <span class="text-caption text-muted-foreground">{{ course.progress.lessonsDone }} de {{ course.progress.lessons }} lecciones · {{ course.progress.percent }} %</span>
            </span>
            <app-chip [variant]="tag(course).tone"><app-icon [name]="tag(course).icon" [size]="14" />{{ tag(course).label }}</app-chip>
          </div>
          <app-progress-bar [value]="course.progress.percent" [tone]="course.progress.state === 'COMPLETED' ? 'success' : 'primary'" [label]="'Avance ' + course.progress.percent + ' %'" />
          @if (course.assignment; as assignment) {
            <span class="text-caption inline-flex items-center gap-1.5" [class]="assignment.overdue ? 'text-accent' : 'text-muted-foreground'">
              <app-icon [name]="assignment.overdue ? 'triangle-alert' : 'calendar-days'" [size]="14" />
              Asignado{{ assignment.dueOn ? (assignment.overdue ? ' · venció el ' : ' · hasta el ') + due(assignment.dueOn) : '' }}
            </span>
          }
          @if (course.certification) {
            <span class="text-caption text-success inline-flex items-center gap-1.5"><app-icon name="circle-check" [size]="14" />Ya tienes este curso</span>
          }
        </a>
      } @empty {
        <app-empty-state icon="book-open" title="Sin cursos para estudiar" [description]="$search() ? 'Nada con ese nombre.' : 'Cuando el cuerpo publique material de un curso, aparece aquí.'" />
      }
    } @else if (!$error()) {
      <app-list-skeleton rows="3" label="Cargando los cursos…" />
    }
  `,
})
export class StudyListComponent {
  readonly #api = inject(LearningApi);

  protected readonly $search = signal('');
  protected readonly $items = signal<readonly StudyCourseSummary[] | null>(null);
  protected readonly $error = signal<string | null>(null);

  constructor() {
    toObservable(this.$search)
      .pipe(
        debounceTime(250),
        switchMap((search) =>
          this.#api.courses(search.trim() || undefined).pipe(
            tap(() => this.$error.set(null)),
            catchError((error) => {
              const { code, status, details } = readApiError(error);
              this.$error.set(learningErrorText(code, status, details));
              return EMPTY;
            }),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((items) => this.$items.set(items));
  }

  protected tag = (course: StudyCourseSummary) => PROGRESS_TAG[course.progress.state];
  protected due = dueText;
}
