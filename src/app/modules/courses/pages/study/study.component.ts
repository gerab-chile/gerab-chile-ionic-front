import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { catchError, EMPTY, finalize, firstValueFrom, switchMap, tap } from 'rxjs';
import { registerPullToRefresh } from 'src/app/core/services/pull-to-refresh';
import { readApiError } from 'src/app/core/utils';
import { LearningApi, learningErrorText, StudyCourse, StudyCourseComponent } from 'src/app/shared/learning';
import { ButtonComponent, IconComponent, ListSkeletonComponent, NoticeComponent, ToastService } from 'src/ui';

/**
 * Un curso para estudiar (contrato 49): `/my-courses/study/<courseId>`. Al marcar un material como visto se vuelve a
 * pedir el curso para el avance. Sin sala en vivo: se pide al abrir y al deslizar.
 */
@Component({
  selector: 'app-study',
  imports: [ButtonComponent, IconComponent, ListSkeletonComponent, NoticeComponent, RouterLink, StudyCourseComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-3.5' },
  template: `
    <a app-button variant="text" class="self-start" routerLink="/my-courses" [queryParams]="{ tab: 'study' }">
      <app-icon name="arrow-left" [size]="20" />
      Estudiar
    </a>
    @if ($error(); as error) {
      <app-notice variant="warning">{{ error }}</app-notice>
    }
    @if ($course(); as course) {
      <app-study-course [course]="course" [starting]="$starting()" (seen)="reload()" (startExam)="startExam(course.courseId)" (continueExam)="openAttempt(course.courseId, $event)" />
    } @else if (!$error()) {
      <app-list-skeleton rows="4" label="Cargando el curso…" />
    }
  `,
})
export class StudyComponent {
  readonly #api = inject(LearningApi);
  readonly #router = inject(Router);
  readonly #toast = inject(ToastService);
  protected readonly $starting = signal(false);

  readonly $id = input.required<string>({ alias: 'courseId' });
  protected readonly $course = signal<StudyCourse | null>(null);
  protected readonly $error = signal<string | null>(null);

  constructor() {
    toObservable(this.$id)
      .pipe(
        switchMap((id) => this.#load(id)),
        takeUntilDestroyed(),
      )
      .subscribe();
    registerPullToRefresh(() => firstValueFrom(this.#load(this.$id()), { defaultValue: null }));
  }

  /** Crea el intento (o devuelve el abierto) y lo abre. */
  protected startExam(courseId: string) {
    if (this.$starting()) return;
    this.$starting.set(true);
    this.#api
      .startAttempt(courseId)
      .pipe(finalize(() => this.$starting.set(false)))
      .subscribe({
        next: (attempt) => this.openAttempt(courseId, attempt.id),
        error: (error) => {
          const { code, status, details } = readApiError(error);
          this.#toast.show(learningErrorText(code, status, details), 'error');
          this.reload();
        },
      });
  }

  protected openAttempt(courseId: string, attemptId: string) {
    void this.#router.navigate(['/my-courses/study', courseId, 'exam', attemptId]);
  }

  reload() {
    this.#load(this.$id()).subscribe();
  }

  #load(id: string) {
    return this.#api.course(id).pipe(
      tap((course) => {
        this.$error.set(null);
        this.$course.set(course);
      }),
      catchError((error) => {
        const { code, status, details } = readApiError(error);
        this.$error.set(learningErrorText(code, status, details));
        return EMPTY;
      }),
    );
  }
}
