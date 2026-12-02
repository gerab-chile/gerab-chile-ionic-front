import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { catchError, EMPTY, finalize, firstValueFrom, tap } from 'rxjs';
import { registerPullToRefresh } from 'src/app/core/services/pull-to-refresh';
import { readApiError } from 'src/app/core/utils';
import { Certification, CourseSheetComponent, CourseSheetTarget, courseErrorText, CoursesApi, PersonCourses, PersonCoursesComponent } from 'src/app/shared/courses';
import { HeadingComponent, ListSkeletonComponent, NoticeComponent, SegmentedComponent, SegmentedOption, ToastService } from 'src/ui';
import { ActivatedRoute } from '@angular/router';
import { StudyListComponent } from '../../ui/study-list.component';

/**
 * «Mis cursos» del celular (T-076 · contrato 48): los requeridos que me faltan, mis cursos con su vencimiento y su
 * certificado, y «Agregar curso» (queda por validar). Sin sala en vivo: se pide al abrir, al deslizar y después de cada
 * acción.
 */
@Component({
  selector: 'app-my-courses',
  imports: [CourseSheetComponent, HeadingComponent, ListSkeletonComponent, NoticeComponent, PersonCoursesComponent, SegmentedComponent, StudyListComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-3.5' },
  template: `
    <h1 app-heading>Mis cursos</h1>
    <!-- Contrato 49: «Estudiar» los cursos con material. -->
    <app-segmented class="w-full @2xl:w-96" label="Sección" [options]="tabs" [(value)]="$tab" />
    @if ($tab() === 'study') {
      <app-study-list />
    } @else {
      @if ($error(); as error) {
        <app-notice variant="warning">{{ error }}</app-notice>
      }
      @if ($courses(); as courses) {
        <app-person-courses self [courses]="courses" [busy]="$busy()" (add)="$sheet.set({ firefighterId: null })" (withdraw)="withdraw($event)" />
      } @else if (!$error()) {
        <app-list-skeleton rows="4" label="Cargando tus cursos…" />
      }
    }
    <app-course-sheet [target]="$sheet()" (saved)="saved()" (dismiss)="$sheet.set(null)" />
  `,
})
export class MyCoursesComponent {
  readonly #api = inject(CoursesApi);
  readonly #toast = inject(ToastService);

  protected readonly tabs: SegmentedOption<'certifications' | 'study'>[] = [
    { value: 'certifications', label: 'Mis certificaciones' },
    { value: 'study', label: 'Estudiar' },
  ];
  protected readonly $tab = signal<'certifications' | 'study'>(inject(ActivatedRoute).snapshot.queryParamMap.get('tab') === 'study' ? 'study' : 'certifications');
  protected readonly $courses = signal<PersonCourses | null>(null);
  protected readonly $error = signal<string | null>(null);
  protected readonly $busy = signal<string | null>(null);
  protected readonly $sheet = signal<CourseSheetTarget | null>(null);

  constructor() {
    this.#load().subscribe();
    registerPullToRefresh(() => firstValueFrom(this.#load(), { defaultValue: null }));
  }

  protected saved() {
    this.$sheet.set(null);
    this.#load().subscribe();
  }

  protected withdraw(c: Certification) {
    this.$busy.set(c.id);
    this.#api
      .withdraw(c.id)
      .pipe(finalize(() => this.$busy.set(null)))
      .subscribe({
        next: () => {
          this.#toast.show('Retiraste el curso.', 'success');
          this.#load().subscribe();
        },
        error: (error) => {
          const { code, status, details } = readApiError(error);
          this.#toast.show(courseErrorText(code, status, details), 'error');
        },
      });
  }

  #load() {
    return this.#api.mine().pipe(
      tap((courses) => {
        this.$error.set(null);
        this.$courses.set(courses);
      }),
      catchError((error) => {
        const { code, status, details } = readApiError(error);
        this.$error.set(courseErrorText(code, status, details));
        return EMPTY;
      }),
    );
  }
}
