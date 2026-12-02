import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { catchError, debounceTime, EMPTY, finalize, interval, Subject, switchMap, tap } from 'rxjs';
import { readApiError } from 'src/app/core/utils';
import { Attempt, LearningApi, learningErrorText } from 'src/app/shared/learning';
import { AnswerOptionComponent, AnswerVerdict, ButtonComponent, ChipComponent, ConfirmService, HeadingComponent, IconComponent, ListSkeletonComponent, NoticeComponent, ProgressBarComponent, ToastService } from 'src/ui';

type Question = Attempt['questions'][number];

/**
 * Un intento de evaluación (contrato 49, etapa B): `/my-courses/study/<courseId>/exam/<attemptId>`. Una pregunta a la
 * vez con su número («Pregunta 2 de 5»), las respondidas marcadas, la cuenta regresiva si tiene tiempo, guardado
 * automático de cada respuesta y «Enviar». Al vencer el tiempo se envía solo. Enviado o vencido: el resultado, si
 * quedó registrado el curso, los intentos que quedan y la revisión con las correctas y la explicación (según lo que
 * definió el cuerpo).
 */
@Component({
  selector: 'app-exam',
  imports: [AnswerOptionComponent, ButtonComponent, ChipComponent, HeadingComponent, IconComponent, ListSkeletonComponent, NoticeComponent, ProgressBarComponent, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'mx-auto flex w-full max-w-3xl flex-col gap-3.5' },
  template: `
    <a app-button variant="text" class="self-start" [routerLink]="['/my-courses/study', $courseId()]">
      <app-icon name="arrow-left" [size]="20" />
      Volver al curso
    </a>
    @if ($error(); as error) {
      <app-notice variant="warning">{{ error }}</app-notice>
    }
    @if ($attempt(); as attempt) {
      @if (attempt.status === 'OPEN') {
        <div class="flex flex-wrap items-center gap-3">
          <h1 app-heading class="grow">Evaluación</h1>
          @if ($remaining() !== null) {
            <span class="text-body inline-flex items-center gap-1.5 font-mono" [class]="$remaining()! <= 120 ? 'text-accent font-bold' : ''" role="timer" [attr.aria-label]="'Tiempo restante ' + clock()">
              <app-icon name="clock" [size]="18" />
              Quedan {{ clock() }}
            </span>
          }
        </div>
        <app-progress-bar [value]="($answeredCount() / attempt.questions.length) * 100" [label]="$answeredCount() + ' de ' + attempt.questions.length + ' respondidas'" />
        <span class="text-caption text-muted-foreground">{{ $answeredCount() }} de {{ attempt.questions.length }} respondidas · se guardan solas</span>

        <nav class="flex flex-wrap gap-2" aria-label="Preguntas">
          @for (q of attempt.questions; track q.id; let i = $index) {
            <button
              type="button"
              class="size-touch rounded-button border-field-border flex items-center justify-center gap-0.5 border-2 font-mono"
              [class]="i === $current() ? 'border-primary bg-primary-muted' : ''"
              [attr.aria-current]="i === $current() ? 'step' : null"
              [attr.aria-label]="'Pregunta ' + (i + 1) + (answered(q) ? ', respondida' : ', sin responder')"
              (click)="$current.set(i)">
              {{ i + 1 }}
              @if (answered(q)) {
                <app-icon name="check" [size]="12" [strokeWidth]="3" />
              }
            </button>
          }
        </nav>

        @if ($question(); as q) {
          <fieldset class="bg-card border-border rounded-card material:border-0 material:shadow-xs flex flex-col gap-3 border p-4">
            <legend class="sr-only">Pregunta {{ $current() + 1 }} de {{ attempt.questions.length }}</legend>
            <span class="text-caption text-muted-foreground">Pregunta {{ $current() + 1 }} de {{ attempt.questions.length }}{{ q.kind === 'MULTIPLE' ? ' · marca todas las correctas' : '' }}</span>
            <p class="font-display text-card-title font-bold">{{ q.text }}</p>
            @for (option of q.options; track option.id) {
              <app-answer-option [text]="option.text" [name]="q.id" [multiple]="q.kind === 'MULTIPLE'" [checked]="chosen(q).includes(option.id)" [disabled]="$submitting()" (changed)="choose(q, option.id, $event)" />
            }
          </fieldset>
        }

        <div class="flex flex-wrap items-center gap-2">
          <button app-button type="button" variant="outline" [disabled]="$current() === 0" (click)="$current.set($current() - 1)">
            <app-icon name="chevron-left" [size]="20" />
            Anterior
          </button>
          @if ($current() < attempt.questions.length - 1) {
            <button app-button type="button" variant="tonal" (click)="$current.set($current() + 1)">
              Siguiente
              <app-icon name="chevron-right" [size]="20" />
            </button>
          }
          <span class="grow"></span>
          <button app-button type="button" [loading]="$submitting()" (click)="send()">
            <app-icon name="send" [size]="20" />
            Enviar
          </button>
        </div>
      } @else {
        @let result = attempt.result;
        <section class="bg-card border-border rounded-card material:border-0 material:shadow-xs flex flex-col items-start gap-2 border p-4" aria-labelledby="result-title">
          @if (attempt.status === 'EXPIRED') {
            <app-chip variant="warning"><app-icon name="clock" [size]="14" />Se acabó el tiempo</app-chip>
          }
          @if (result) {
            <h1 id="result-title" class="font-display text-screen-title font-bold">{{ result.passed ? 'Aprobaste' : 'No aprobaste' }}</h1>
            <span class="font-display text-alarm-title font-bold" [class]="result.passed ? 'text-success' : 'text-accent'">{{ result.percent }} %</span>
            <span class="text-body">{{ result.correct }} de {{ result.total }} correctas · se aprueba con {{ result.passPercent }} %</span>
            @if (result.passed) {
              <app-notice variant="success" icon="award">Aprobaste con {{ result.percent }} %. Tu curso quedó registrado.</app-notice>
            } @else if (attempt.attemptsLeft === 0) {
              <app-notice variant="warning" icon="ban">No te quedan intentos. Habla con tu oficial para que te dé otro.</app-notice>
            } @else {
              <span class="text-body text-muted-foreground">{{ attempt.attemptsLeft === null ? 'Puedes volver a rendir.' : attempt.attemptsLeft === 1 ? 'Te queda 1 intento.' : 'Te quedan ' + attempt.attemptsLeft + ' intentos.' }} Repasa el material antes.</span>
            }
          } @else {
            <h1 id="result-title" class="font-display text-screen-title font-bold">Evaluación enviada</h1>
          }
          <div class="flex flex-wrap gap-2 pt-1">
            @if (result?.passed) {
              <a app-button routerLink="/my-courses">
                <app-icon name="graduation-cap" [size]="20" />
                Ver mis certificaciones
              </a>
            } @else if (attempt.attemptsLeft !== 0) {
              <button app-button type="button" [loading]="$submitting()" (click)="retry()">
                <app-icon name="rotate-ccw" [size]="20" />
                Rendir de nuevo
              </button>
            }
            <a app-button variant="outline" [routerLink]="['/my-courses/study', $courseId()]">Volver al curso</a>
          </div>
        </section>

        @if (attempt.review; as review) {
          @for (q of attempt.questions; track q.id; let i = $index) {
            @let item = reviewOf(q.id);
            <section class="bg-card border-border rounded-card material:border-0 material:shadow-xs flex flex-col gap-2 border p-4" [attr.aria-label]="'Pregunta ' + (i + 1)">
              <div class="flex flex-wrap items-center gap-2">
                <span class="text-caption text-muted-foreground grow">Pregunta {{ i + 1 }} de {{ attempt.questions.length }}</span>
                @if (item?.correct) {
                  <app-chip variant="success"><app-icon name="circle-check" [size]="14" />Bien</app-chip>
                } @else {
                  <app-chip variant="critical"><app-icon name="x" [size]="14" />Mal</app-chip>
                }
              </div>
              <p class="text-body-lg font-bold">{{ q.text }}</p>
              @for (option of q.options; track option.id) {
                <app-answer-option [text]="option.text" [name]="'review-' + q.id" [multiple]="q.kind === 'MULTIPLE'" [checked]="!!item?.chosenOptionIds?.includes(option.id)" [disabled]="true" [review]="true" [verdict]="verdict(item, option.id)" />
              }
              @if (item?.explanation) {
                <p class="text-body text-muted-foreground inline-flex gap-1.5"><app-icon name="info" [size]="18" class="mt-0.5 shrink-0" />{{ item!.explanation }}</p>
              }
            </section>
          }
        } @else if (result) {
          <span class="text-body text-muted-foreground">Las respuestas correctas no se muestran en este intento.</span>
        }
      }
    } @else if (!$error()) {
      <app-list-skeleton rows="4" label="Cargando la evaluación…" />
    }
  `,
})
export class ExamComponent {
  readonly #api = inject(LearningApi);
  readonly #toast = inject(ToastService);
  readonly #confirm = inject(ConfirmService);
  readonly #router = inject(Router);

  readonly $courseId = input.required<string>({ alias: 'courseId' });
  readonly $attemptId = input.required<string>({ alias: 'attemptId' });

  protected readonly $attempt = signal<Attempt | null>(null);
  protected readonly $error = signal<string | null>(null);
  protected readonly $current = signal(0);
  protected readonly $submitting = signal(false);
  /** Las respuestas de esta pantalla (las guardadas más las nuevas). */
  readonly #answers = signal<ReadonlyMap<string, readonly string[]>>(new Map());
  readonly #now = signal(Date.now());
  /** Las preguntas cambiadas que faltan por guardar. */
  readonly #dirty = new Set<string>();
  readonly #save$ = new Subject<void>();

  protected readonly $question = computed<Question | null>(() => this.$attempt()?.questions[this.$current()] ?? null);
  protected readonly $answeredCount = computed(() => (this.$attempt()?.questions ?? []).filter((q) => this.answered(q)).length);
  /** Segundos que quedan (null = sin tiempo). */
  protected readonly $remaining = computed(() => {
    const attempt = this.$attempt();
    if (!attempt?.deadlineAt || attempt.status !== 'OPEN') return null;
    return Math.max(0, Math.floor((new Date(attempt.deadlineAt).getTime() - this.#now()) / 1000));
  });

  constructor() {
    toObservable(this.$attemptId)
      .pipe(
        switchMap((id) => this.#load(id)),
        takeUntilDestroyed(),
      )
      .subscribe();
    interval(1000)
      .pipe(takeUntilDestroyed())
      .subscribe(() => {
        this.#now.set(Date.now());
        // Se acabó el tiempo: se envía con lo que haya.
        if (this.$remaining() === 0 && !this.$submitting()) this.#submit();
      });
    this.#save$
      .pipe(
        debounceTime(400),
        switchMap(() => this.#flush()),
        takeUntilDestroyed(),
      )
      .subscribe();
    // Al salir de la pantalla, lo que falte se guarda igual.
    inject(DestroyRef).onDestroy(() => {
      if (this.#dirty.size && this.$attempt()?.status === 'OPEN') this.#flush().subscribe();
    });
  }

  protected chosen(q: Question): readonly string[] {
    return this.#answers().get(q.id) ?? [];
  }

  protected answered = (q: Question) => (this.#answers().get(q.id)?.length ?? 0) > 0;

  protected choose(q: Question, optionId: string, checked: boolean) {
    const current = this.chosen(q);
    const next = q.kind === 'MULTIPLE' ? (checked ? [...current, optionId] : current.filter((id) => id !== optionId)) : [optionId];
    this.#answers.update((map) => new Map(map).set(q.id, next));
    this.#dirty.add(q.id);
    this.#save$.next();
  }

  protected async send() {
    const attempt = this.$attempt();
    if (!attempt || this.$submitting()) return;
    const missing = attempt.questions.length - this.$answeredCount();
    const message = missing
      ? `Te ${missing === 1 ? 'falta 1 pregunta' : `faltan ${missing} preguntas`}: cuentan como incorrectas. Después de enviar no se puede cambiar.`
      : 'Después de enviar no se puede cambiar.';
    if (!(await this.#confirm.ask({ title: 'Enviar la evaluación', message, confirmText: 'Enviar' }))) return;
    this.#submit();
  }

  protected retry() {
    if (this.$submitting()) return;
    this.$submitting.set(true);
    this.#api
      .startAttempt(this.$courseId())
      .pipe(finalize(() => this.$submitting.set(false)))
      .subscribe({
        next: (attempt) => void this.#router.navigate(['/my-courses/study', this.$courseId(), 'exam', attempt.id], { replaceUrl: true }),
        error: (error) => this.#fail(error),
      });
  }

  #submit() {
    const attempt = this.$attempt();
    if (!attempt || attempt.status !== 'OPEN') return;
    this.$submitting.set(true);
    this.#dirty.clear();
    this.#api
      .submit(attempt.id, this.#all())
      .pipe(finalize(() => this.$submitting.set(false)))
      .subscribe({
        next: (result) => {
          this.$attempt.set(result.attempt);
          window.scrollTo({ top: 0 });
        },
        error: (error) => this.#expiredOrFail(error),
      });
  }

  #flush() {
    const attempt = this.$attempt();
    if (!attempt || attempt.status !== 'OPEN' || !this.#dirty.size) return EMPTY;
    const answers = [...this.#dirty].map((questionId) => ({ questionId, optionIds: [...(this.#answers().get(questionId) ?? [])] }));
    this.#dirty.clear();
    return this.#api.saveAnswers(attempt.id, answers).pipe(
      catchError((error) => {
        answers.forEach((a) => this.#dirty.add(a.questionId));
        this.#expiredOrFail(error);
        return EMPTY;
      }),
    );
  }

  #all() {
    return [...this.#answers()].map(([questionId, optionIds]) => ({ questionId, optionIds: [...optionIds] }));
  }

  /** `ATTEMPT_EXPIRED`: el backend corrigió con lo guardado; se vuelve a leer el intento ya cerrado. */
  #expiredOrFail(error: unknown) {
    const { code } = readApiError(error);
    if (code === 'ATTEMPT_EXPIRED') {
      this.#toast.show('Se acabó el tiempo. Se enviaron tus respuestas.', 'warning');
      this.#load(this.$attemptId()).subscribe();
      return;
    }
    this.#fail(error);
  }

  #fail(error: unknown) {
    const { code, status, details } = readApiError(error);
    this.#toast.show(learningErrorText(code, status, details), 'error');
  }

  #load(id: string) {
    return this.#api.attempt(id).pipe(
      tap((attempt) => {
        this.$error.set(null);
        this.$attempt.set(attempt);
        this.#answers.set(new Map(attempt.answers.map((a) => [a.questionId, a.optionIds])));
        // Se sigue en la primera sin responder.
        const first = attempt.questions.findIndex((q) => !attempt.answers.some((a) => a.questionId === q.id && a.optionIds.length));
        this.$current.set(first < 0 ? 0 : first);
      }),
      catchError((error) => {
        const { code, status, details } = readApiError(error);
        this.$error.set(learningErrorText(code, status, details));
        return EMPTY;
      }),
    );
  }

  protected reviewOf(questionId: string) {
    return this.$attempt()?.review?.find((r) => r.questionId === questionId) ?? null;
  }

  protected verdict(item: ReturnType<ExamComponent['reviewOf']>, optionId: string): AnswerVerdict {
    if (!item) return null;
    const chosen = item.chosenOptionIds.includes(optionId);
    const correct = item.correctOptionIds.includes(optionId);
    return chosen && correct ? 'correct' : chosen ? 'wrong' : correct ? 'missed' : null;
  }

  protected clock(): string {
    const s = this.$remaining() ?? 0;
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  }
}
