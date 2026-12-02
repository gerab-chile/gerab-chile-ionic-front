import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { readApiError } from 'src/app/core/utils';
import { ANSWERS_REVEAL, AnswersReveal, EditorQuestion, ExamSettings, LearningApi, learningErrorText, QUESTION_KINDS, QuestionKind } from 'src/app/shared/learning';
import {
  ButtonComponent,
  CheckboxComponent,
  ChipComponent,
  ConfirmService,
  FieldComponent,
  FormSheetComponent,
  IconButtonComponent,
  IconComponent,
  InputComponent,
  NoticeComponent,
  RadioComponent,
  SectionLabelComponent,
  SegmentedComponent,
  SegmentedOption,
  SelectComponent,
  ToastService,
  ToggleComponent,
} from 'src/ui';

interface OptionDraft {
  id?: string;
  text: string;
  correct: boolean;
}

const TRUE_FALSE: OptionDraft[] = [
  { text: 'Verdadero', correct: true },
  { text: 'Falso', correct: false },
];

/**
 * La evaluación de un curso en el editor (contrato 49, etapa B): activa o no, nota para aprobar, intentos, tiempo,
 * preguntas por intento (sorteo), mezclar, cuándo se muestran las correctas y si exige terminar las lecciones; y las
 * preguntas (una correcta, varias o verdadero o falso) con su explicación, en orden. Al aprobar, el curso queda
 * registrado solo en «Mis certificaciones».
 */
@Component({
  selector: 'app-exam-editor',
  imports: [
    ButtonComponent,
    CheckboxComponent,
    ChipComponent,
    FieldComponent,
    FormSheetComponent,
    IconButtonComponent,
    IconComponent,
    InputComponent,
    NoticeComponent,
    RadioComponent,
    SectionLabelComponent,
    SegmentedComponent,
    SelectComponent,
    ToggleComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'bg-card border-border rounded-card material:border-0 material:shadow-xs flex flex-col gap-2 border p-4' },
  template: `
    @let exam = $exam();
    <div class="flex flex-wrap items-center gap-2">
      <app-icon name="list-checks" [size]="20" class="text-muted-foreground" />
      <app-section-label class="grow">Evaluación</app-section-label>
      @if (exam.enabled) {
        <app-chip variant="success"><app-icon name="circle-check" [size]="14" />Activa</app-chip>
      } @else {
        <app-chip><app-icon name="circle-dashed" [size]="14" />Sin evaluación</app-chip>
      }
      <button app-button type="button" variant="text" (click)="openSettings()">Ajustes</button>
    </div>
    <span class="text-caption text-muted-foreground">{{ summary() }}</span>
    <span class="text-caption text-muted-foreground">Al aprobar, el curso queda registrado y validado en «Mis certificaciones».</span>

    @for (q of exam.questions; track q.id; let i = $index, first = $first) {
      <div class="border-border flex flex-wrap items-start gap-x-2 gap-y-1 border-t py-2" [class.opacity-60]="q.archived">
        <b class="text-body w-6 pt-0.5 font-mono">{{ i + 1 }}</b>
        <span class="flex min-w-0 grow basis-48 flex-col">
          <span class="text-body">{{ q.text }}</span>
          <span class="text-caption text-muted-foreground">{{ kindLabel(q.kind) }} · correcta{{ correctCount(q) === 1 ? '' : 's' }}: {{ correctText(q) }}</span>
        </span>
        @if (q.archived) {
          <app-chip><app-icon name="archive" [size]="14" />Archivada</app-chip>
        } @else {
          <button app-icon-button type="button" icon="chevron-up" label="Subir pregunta" aria-label="Subir pregunta" [disabled]="first || !!$busy()" (click)="move(q, -1)"></button>
          <button app-icon-button type="button" icon="chevron-down" label="Bajar pregunta" aria-label="Bajar pregunta" [disabled]="i >= $active().length - 1 || !!$busy()" (click)="move(q, 1)"></button>
        }
        <div class="flex w-full flex-wrap gap-1 pl-8">
          @if (!q.archived) {
            <button app-button type="button" variant="text" (click)="openQuestion(q)">Editar</button>
          }
          <button app-button type="button" variant="text" [loading]="$busy() === q.id" (click)="archive(q)">{{ q.archived ? 'Restaurar' : 'Archivar' }}</button>
        </div>
      </div>
    } @empty {
      <span class="text-body text-muted-foreground">Sin preguntas. Agrega al menos una para activar la evaluación.</span>
    }
    <button app-button type="button" variant="tonal" class="self-start" (click)="openQuestion(null)">
      <app-icon name="plus" [size]="20" />
      Nueva pregunta
    </button>

    <!-- Ajustes -->
    <app-form-sheet [open]="$settingsOpen()" title="Ajustes de la evaluación" (dismiss)="$settingsOpen.set(false)">
      <form id="exam-settings-form" class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); saveSettings()">
        <div class="min-h-touch text-body flex items-center gap-2">
          <app-toggle ariaLabel="Evaluación activa" [checked]="$enabled()" (changed)="$enabled.set($event)" />
          <span class="flex flex-col">
            Evaluación activa
            <span class="text-caption text-muted-foreground">Necesita al menos una pregunta.</span>
          </span>
        </div>
        <div class="grid grid-cols-2 gap-3">
          <app-field label="Aprueba con (%)" for="exam-pass">
            <input app-input mono id="exam-pass" type="number" inputmode="numeric" min="1" max="100" enterkeyhint="next" [value]="$pass()" (input)="$pass.set($any($event.target).value)" />
          </app-field>
          <app-field label="Intentos" for="exam-attempts" hint="De 1 a 10. Vacío: sin tope.">
            <input app-input mono id="exam-attempts" type="number" inputmode="numeric" min="1" max="10" [value]="$attempts()" (input)="$attempts.set($any($event.target).value)" />
          </app-field>
          <app-field label="Tiempo (minutos)" for="exam-time" hint="De 5 a 180. Vacío: sin tiempo.">
            <input app-input mono id="exam-time" type="number" inputmode="numeric" min="5" max="180" [value]="$time()" (input)="$time.set($any($event.target).value)" />
          </app-field>
          <app-field label="Preguntas por intento" for="exam-per" hint="Se sortean. Vacío: todas.">
            <input app-input mono id="exam-per" type="number" inputmode="numeric" min="1" [value]="$perAttempt()" (input)="$perAttempt.set($any($event.target).value)" />
          </app-field>
        </div>
        <app-field label="Mostrar las respuestas correctas" for="exam-reveal">
          <select app-select id="exam-reveal" [value]="$reveal()" (change)="$reveal.set($any($event.target).value)">
            @for (item of reveals; track item.value) {
              <option [value]="item.value">{{ item.label }}</option>
            }
          </select>
        </app-field>
        <div class="min-h-touch text-body flex items-center gap-2">
          <app-toggle ariaLabel="Exigir terminar las lecciones" [checked]="$requiresLessons()" (changed)="$requiresLessons.set($event)" />
          Exigir terminar las lecciones antes de rendir
        </div>
        <div class="min-h-touch text-body flex items-center gap-2">
          <app-toggle ariaLabel="Mezclar las preguntas" [checked]="$shuffleQuestions()" (changed)="$shuffleQuestions.set($event)" />
          Mezclar las preguntas
        </div>
        <div class="min-h-touch text-body flex items-center gap-2">
          <app-toggle ariaLabel="Mezclar las opciones" [checked]="$shuffleOptions()" (changed)="$shuffleOptions.set($event)" />
          Mezclar las opciones
        </div>
        @if ($error(); as error) {
          <app-notice variant="warning">{{ error }}</app-notice>
        }
      </form>
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$settingsOpen.set(false)">Volver</button>
        <button app-button type="submit" form="exam-settings-form" [loading]="$busy() === 'settings'">Guardar</button>
      </ng-container>
    </app-form-sheet>

    <!-- Pregunta -->
    <app-form-sheet [open]="$questionOpen()" [title]="$editing() ? 'Editar pregunta' : 'Nueva pregunta'" (dismiss)="$questionOpen.set(false)">
      <form id="exam-question-form" class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); saveQuestion()">
        <app-field label="Pregunta" for="question-text">
          <textarea app-input id="question-text" rows="3" maxlength="500" [value]="$text()" (input)="$text.set($any($event.target).value)"></textarea>
        </app-field>
        <app-segmented label="Tipo de pregunta" [options]="kinds" [value]="$kind()" (valueChange)="setKind($event)" />
        <span class="text-caption text-muted-foreground">{{ kindHint() }}</span>
        <div class="flex flex-col gap-2" role="group" aria-label="Opciones">
          @for (option of $options(); track $index; let i = $index) {
            <div class="flex items-center gap-2">
              <input
                app-input
                class="min-w-0 grow"
                autocomplete="off"
                maxlength="200"
                [attr.aria-label]="'Opción ' + (i + 1)"
                [readonly]="$kind() === 'TRUE_FALSE'"
                [value]="option.text"
                (input)="setText(i, $any($event.target).value)" />
              @if ($kind() === 'MULTIPLE') {
                <app-checkbox [checked]="option.correct" (checkedChange)="setCorrect(i, $event)">Correcta</app-checkbox>
              } @else {
                <label class="min-h-touch text-body flex shrink-0 cursor-pointer items-center gap-2">
                  <input app-radio type="radio" name="question-correct" [checked]="option.correct" (change)="setCorrect(i, true)" />
                  Correcta
                </label>
              }
              @if ($kind() !== 'TRUE_FALSE' && $options().length > 2) {
                <button app-icon-button type="button" icon="x" [label]="'Quitar opción ' + (i + 1)" [attr.aria-label]="'Quitar opción ' + (i + 1)" (click)="removeOption(i)"></button>
              }
            </div>
          }
        </div>
        @if ($kind() !== 'TRUE_FALSE' && $options().length < 8) {
          <button app-button type="button" variant="text" class="self-start" (click)="addOption()">
            <app-icon name="plus" [size]="20" />
            Agregar opción
          </button>
        }
        <app-field label="Explicación (opcional)" for="question-explanation" hint="Se muestra en la revisión, si los ajustes lo permiten.">
          <input app-input id="question-explanation" autocomplete="off" maxlength="500" enterkeyhint="done" [value]="$explanation()" (input)="$explanation.set($any($event.target).value)" />
        </app-field>
        @if ($editing()) {
          <span class="text-caption text-muted-foreground">Los intentos ya empezados mantienen la versión anterior.</span>
        }
        @if ($error(); as error) {
          <app-notice variant="warning">{{ error }}</app-notice>
        }
      </form>
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$questionOpen.set(false)">Volver</button>
        <button app-button type="submit" form="exam-question-form" [loading]="$busy() === 'question'">Guardar pregunta</button>
      </ng-container>
    </app-form-sheet>
  `,
})
export class ExamEditorComponent {
  readonly #api = inject(LearningApi);
  readonly #toast = inject(ToastService);
  readonly #confirm = inject(ConfirmService);

  readonly $courseId = input.required<string>({ alias: 'courseId' });
  readonly $exam = input.required<ExamSettings>({ alias: 'exam' });
  /** El espacio se crea antes de la primera pregunta (el padre lo hace). */
  readonly $ensureSpace = input.required<() => Promise<unknown>>({ alias: 'ensureSpace' });
  readonly changed = output<void>();

  protected readonly kinds: SegmentedOption<QuestionKind>[] = QUESTION_KINDS.map((k) => ({ value: k.value, label: k.label }));
  protected readonly reveals = ANSWERS_REVEAL;
  protected readonly $busy = signal<string | null>(null);
  protected readonly $error = signal<string | null>(null);
  protected readonly $active = computed(() => this.$exam().questions.filter((q) => !q.archived));

  protected readonly $settingsOpen = signal(false);
  protected readonly $enabled = signal(false);
  protected readonly $pass = signal('70');
  protected readonly $attempts = signal('');
  protected readonly $time = signal('');
  protected readonly $perAttempt = signal('');
  protected readonly $reveal = signal<AnswersReveal>('AFTER_SUBMIT');
  protected readonly $requiresLessons = signal(true);
  protected readonly $shuffleQuestions = signal(true);
  protected readonly $shuffleOptions = signal(true);

  protected readonly $questionOpen = signal(false);
  protected readonly $editing = signal<EditorQuestion | null>(null);
  protected readonly $text = signal('');
  protected readonly $kind = signal<QuestionKind>('SINGLE');
  protected readonly $options = signal<OptionDraft[]>([]);
  protected readonly $explanation = signal('');

  protected summary(): string {
    const exam = this.$exam();
    const active = this.$active().length;
    return [
      `${active} ${active === 1 ? 'pregunta' : 'preguntas'}${exam.questionsPerAttempt ? ` (se sortean ${exam.questionsPerAttempt})` : ''}`,
      `aprueba con ${exam.passPercent} %`,
      exam.maxAttempts ? `${exam.maxAttempts} ${exam.maxAttempts === 1 ? 'intento' : 'intentos'}` : 'intentos sin tope',
      exam.timeLimitMinutes ? `${exam.timeLimitMinutes} minutos` : 'sin tiempo',
      exam.requiresLessons ? 'exige las lecciones' : '',
    ]
      .filter(Boolean)
      .join(' · ');
  }

  // ---------- Ajustes ----------
  protected openSettings() {
    const exam = this.$exam();
    this.$enabled.set(exam.version ? exam.enabled : this.$active().length > 0);
    this.$pass.set(String(exam.passPercent || 70));
    this.$attempts.set(exam.maxAttempts ? String(exam.maxAttempts) : '');
    this.$time.set(exam.timeLimitMinutes ? String(exam.timeLimitMinutes) : '');
    this.$perAttempt.set(exam.questionsPerAttempt ? String(exam.questionsPerAttempt) : '');
    this.$reveal.set(exam.answersReveal);
    this.$requiresLessons.set(exam.requiresLessons);
    this.$shuffleQuestions.set(exam.shuffleQuestions);
    this.$shuffleOptions.set(exam.shuffleOptions);
    this.$error.set(null);
    this.$settingsOpen.set(true);
  }

  protected async saveSettings() {
    const pass = Number(this.$pass());
    const attempts = this.$attempts() ? Number(this.$attempts()) : null;
    const time = this.$time() ? Number(this.$time()) : null;
    const per = this.$perAttempt() ? Number(this.$perAttempt()) : null;
    if (!(pass >= 1 && pass <= 100)) return this.$error.set('La nota para aprobar va de 1 a 100 %.');
    if (attempts !== null && !(attempts >= 1 && attempts <= 10)) return this.$error.set('Los intentos van de 1 a 10, o vacío para no poner tope.');
    if (time !== null && !(time >= 5 && time <= 180)) return this.$error.set('El tiempo va de 5 a 180 minutos, o vacío para no poner tiempo.');
    if (per !== null && !(per >= 1 && per <= this.$active().length)) return this.$error.set(`Las preguntas por intento van de 1 a ${this.$active().length}, o vacío para todas.`);
    if (this.$enabled() && !this.$active().length) return this.$error.set('Agrega al menos una pregunta para activar la evaluación.');
    const body = {
      version: this.$exam().version,
      enabled: this.$enabled(),
      passPercent: pass,
      maxAttempts: attempts,
      timeLimitMinutes: time,
      questionsPerAttempt: per,
      answersReveal: this.$reveal(),
      requiresLessons: this.$requiresLessons(),
      shuffleQuestions: this.$shuffleQuestions(),
      shuffleOptions: this.$shuffleOptions(),
    };
    await this.#run('settings', async () => {
      await this.$ensureSpace()();
      await firstValueFrom(this.#api.saveExam(this.$courseId(), body));
    }, 'Guardaste los ajustes de la evaluación.', () => this.$settingsOpen.set(false));
  }

  // ---------- Preguntas ----------
  protected openQuestion(q: EditorQuestion | null) {
    this.$editing.set(q);
    this.$text.set(q?.text ?? '');
    this.$kind.set(q?.kind ?? 'SINGLE');
    this.$options.set(
      q
        ? [...q.options].sort((a, b) => a.position - b.position).map((o) => ({ id: o.id, text: o.text, correct: o.correct }))
        : [
            { text: '', correct: true },
            { text: '', correct: false },
          ],
    );
    this.$explanation.set(q?.explanation ?? '');
    this.$error.set(null);
    this.$questionOpen.set(true);
  }

  protected setKind(kind: QuestionKind) {
    const previous = this.$kind();
    this.$kind.set(kind);
    if (kind === 'TRUE_FALSE') this.$options.set(TRUE_FALSE.map((o) => ({ ...o })));
    else if (previous === 'TRUE_FALSE')
      this.$options.set([
        { text: '', correct: true },
        { text: '', correct: false },
      ]);
    else if (kind === 'SINGLE') {
      // De varias a una: queda solo la primera correcta.
      const first = this.$options().findIndex((o) => o.correct);
      this.$options.update((list) => list.map((o, i) => ({ ...o, correct: i === Math.max(0, first) })));
    }
  }

  protected setText(index: number, text: string) {
    this.$options.update((list) => list.map((o, i) => (i === index ? { ...o, text } : o)));
  }

  protected setCorrect(index: number, correct: boolean) {
    const single = this.$kind() !== 'MULTIPLE';
    this.$options.update((list) => list.map((o, i) => (i === index ? { ...o, correct } : single ? { ...o, correct: false } : o)));
  }

  protected addOption() {
    this.$options.update((list) => [...list, { text: '', correct: false }]);
  }

  protected removeOption(index: number) {
    this.$options.update((list) => list.filter((_, i) => i !== index));
  }

  protected async saveQuestion() {
    const text = this.$text().trim();
    const options = this.$options().map((o) => ({ ...(o.id ? { id: o.id } : {}), text: o.text.trim(), correct: o.correct }));
    if (!text) return this.$error.set('Escribe la pregunta.');
    if (options.some((o) => !o.text)) return this.$error.set('Escribe el texto de cada opción, o quita las que sobran.');
    const correct = options.filter((o) => o.correct).length;
    if (!correct) return this.$error.set('Marca la respuesta correcta.');
    if (this.$kind() !== 'MULTIPLE' && correct > 1) return this.$error.set('Esta pregunta lleva una sola correcta.');
    const explanation = this.$explanation().trim() || null;
    const editing = this.$editing();
    await this.#run('question', async () => {
      if (editing) await firstValueFrom(this.#api.updateQuestion(editing.id, { version: editing.version, kind: this.$kind(), text, explanation, options }));
      else {
        await this.$ensureSpace()();
        await firstValueFrom(this.#api.addQuestion(this.$courseId(), { kind: this.$kind(), text, explanation, options }));
      }
    }, editing ? 'Guardaste la pregunta.' : 'Agregaste la pregunta.', () => this.$questionOpen.set(false));
  }

  protected async archive(q: EditorQuestion) {
    if (!q.archived && !(await this.#confirm.ask({ title: 'Archivar pregunta', message: 'Deja de salir en los intentos nuevos. Se puede restaurar.', confirmText: 'Archivar', destructive: true }))) return;
    await this.#run(q.id, () => firstValueFrom(this.#api.archiveQuestion(q.id, !q.archived)), q.archived ? 'Restauraste la pregunta.' : 'Archivaste la pregunta.');
  }

  protected async move(q: EditorQuestion, step: -1 | 1) {
    const ids = this.$active().map((x) => x.id);
    const i = ids.indexOf(q.id);
    if (i + step < 0 || i + step >= ids.length) return;
    [ids[i], ids[i + step]] = [ids[i + step], ids[i]];
    await this.#run('order', () => firstValueFrom(this.#api.orderQuestions(this.$courseId(), ids, this.$exam().version)));
  }

  async #run(key: string, action: () => Promise<unknown>, success?: string, done?: () => void) {
    if (this.$busy()) return;
    this.$busy.set(key);
    this.$error.set(null);
    try {
      await action();
      if (success) this.#toast.show(success, 'success');
      done?.();
      this.changed.emit();
    } catch (error) {
      const { code, status, details } = readApiError(error);
      const text = learningErrorText(code, status, details);
      if (this.$settingsOpen() || this.$questionOpen()) this.$error.set(text);
      else this.#toast.show(text, 'error');
      if (code === 'STALE_UPDATE') this.changed.emit();
    } finally {
      this.$busy.set(null);
    }
  }

  protected kindLabel = (kind: QuestionKind) => QUESTION_KINDS.find((k) => k.value === kind)?.label ?? '';
  protected kindHint = () => QUESTION_KINDS.find((k) => k.value === this.$kind())?.hint ?? '';
  protected correctCount = (q: EditorQuestion) => q.options.filter((o) => o.correct).length;
  protected correctText = (q: EditorQuestion) =>
    q.options
      .filter((o) => o.correct)
      .map((o) => o.text)
      .join(', ');
}
