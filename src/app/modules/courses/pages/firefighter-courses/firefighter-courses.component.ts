import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, EMPTY, finalize, Observable, switchMap, tap } from 'rxjs';
import { readApiError } from 'src/app/core/utils';
import { Certification, CourseSheetComponent, CourseSheetTarget, courseErrorText, courseName, CoursesApi, PersonCourses, PersonCoursesComponent } from 'src/app/shared/courses';
import { NoteSheetComponent, NoteSheetRequest } from 'src/app/shared/service-record';
import { ButtonComponent, HeadingComponent, IconComponent, ListSkeletonComponent, NoticeComponent, ToastService } from 'src/ui';

/**
 * Los cursos de un voluntario para el oficial (contrato 48, `courses:manage` de su compañía): «Registrar curso» (queda
 * validado), «Validar» o «Rechazar» con motivo lo que cargó el voluntario, y «Anular» con motivo.
 */
@Component({
  selector: 'app-firefighter-courses',
  imports: [ButtonComponent, CourseSheetComponent, HeadingComponent, IconComponent, ListSkeletonComponent, NoteSheetComponent, NoticeComponent, PersonCoursesComponent, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-3.5' },
  template: `
    <a app-button variant="text" class="self-start" routerLink="/company-courses">
      <app-icon name="arrow-left" [size]="20" />
      Cursos de la compañía
    </a>
    <h1 app-heading>{{ $name() || 'Cursos del voluntario' }}</h1>
    @if ($error(); as error) {
      <app-notice variant="warning">{{ error }}</app-notice>
    }
    @if ($courses(); as courses) {
      <app-person-courses
        officer
        [courses]="courses"
        [busy]="$busy()"
        (add)="$sheet.set({ firefighterId: $id(), name: $name() })"
        (validate)="review($event, 'VALIDATE', null)"
        (reject)="$asking.set({ kind: 'reject', c: $event })"
        (voided)="$asking.set({ kind: 'void', c: $event })" />
    } @else if (!$error()) {
      <app-list-skeleton rows="4" label="Cargando los cursos…" />
    }
    <app-course-sheet [target]="$sheet()" (saved)="changed()" (dismiss)="$sheet.set(null)" />
    <app-note-sheet [request]="$request()" [busy]="!!$busy()" (send)="sendNote($event)" (dismiss)="$asking.set(null)" />
  `,
})
export class FirefighterCoursesComponent {
  readonly #api = inject(CoursesApi);
  readonly #toast = inject(ToastService);

  readonly $id = input.required<string>({ alias: 'id' });
  /** `?name=` desde la tabla, para el título. */
  readonly $name = input<string>('', { alias: 'name' });
  protected readonly $courses = signal<PersonCourses | null>(null);
  protected readonly $error = signal<string | null>(null);
  protected readonly $busy = signal<string | null>(null);
  protected readonly $sheet = signal<CourseSheetTarget | null>(null);
  protected readonly $asking = signal<{ kind: 'reject' | 'void'; c: Certification } | null>(null);
  readonly #reload = signal(0);
  protected readonly $request = computed<NoteSheetRequest | null>(() => {
    const asking = this.$asking();
    if (!asking) return null;
    return asking.kind === 'reject'
      ? { title: 'Rechazar el curso', description: `${courseName(asking.c)}. Le avisamos con el motivo.`, label: 'Motivo', required: true, hint: 'Por ejemplo: el certificado no se lee.', confirm: 'Rechazar', variant: 'destructive' }
      : { title: 'Anular el curso', description: `${courseName(asking.c)}. Queda en el registro, pero ya no cuenta.`, label: 'Motivo', required: true, confirm: 'Anular', variant: 'destructive' };
  });

  constructor() {
    toObservable(this.$id)
      .pipe(
        switchMap((id) => this.#load(id)),
        takeUntilDestroyed(),
      )
      .subscribe();
    toObservable(this.#reload)
      .pipe(
        switchMap((n) => (n ? this.#load(this.$id()) : EMPTY)),
        takeUntilDestroyed(),
      )
      .subscribe();
  }

  protected changed() {
    this.$sheet.set(null);
    this.#reload.update((n) => n + 1);
  }

  protected review(c: Certification, decision: 'VALIDATE' | 'REJECT', reason: string | null) {
    this.#run(c.id, this.#api.review(c.id, decision, reason), decision === 'VALIDATE' ? `Validaste «${courseName(c)}». Le avisamos.` : `Rechazaste «${courseName(c)}». Le avisamos.`);
  }

  protected sendNote(reason: string | null) {
    const asking = this.$asking();
    if (!asking || !reason) return;
    if (asking.kind === 'reject') this.review(asking.c, 'REJECT', reason);
    else this.#run(asking.c.id, this.#api.void(asking.c.id, reason), `Anulaste «${courseName(asking.c)}».`);
  }

  #run(key: string, request: Observable<unknown>, success: string) {
    if (this.$busy()) return;
    this.$busy.set(key);
    request.pipe(finalize(() => this.$busy.set(null))).subscribe({
      next: () => {
        this.#toast.show(success, 'success');
        this.$asking.set(null);
        this.#reload.update((n) => n + 1);
      },
      error: (error) => {
        const { code, status, details } = readApiError(error);
        this.#toast.show(courseErrorText(code, status, details), 'error');
      },
    });
  }

  #load(id: string) {
    return this.#api.ofFirefighter(id).pipe(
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
