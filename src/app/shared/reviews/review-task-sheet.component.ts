import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { rxResource, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { catchError, debounceTime, distinctUntilChanged, finalize, of } from 'rxjs';
import { readApiError } from 'src/app/core/utils';
import { WildfireQuestionCode } from 'src/app/core/api/operations/models';
import { ButtonComponent, FieldComponent, FormSheetComponent, InputComponent, NoticeComponent, SelectComponent, ToastService } from 'src/ui';
import { ImprovementTask, REVIEW_CATEGORIES, ReviewCategory, reviewErrorText, ReviewItem } from './reviews';
import { ReviewsApi } from './reviews.api';

/**
 * Crear o editar una tarea de mejora (contrato 39): qué hay que hacer (listo para escribir al abrir), categoría,
 * responsable (una persona del cuerpo o un cargo), fecha y, si salió de un «Qué mejorar», cuál. Enter guarda.
 */
@Component({
  selector: 'app-review-task-sheet',
  imports: [ButtonComponent, FieldComponent, FormSheetComponent, InputComponent, NoticeComponent, SelectComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-form-sheet [open]="$open()" [title]="$task() ? 'Editar tarea' : 'Nueva tarea de mejora'" description="Con responsable y fecha, para que no se pierda." (dismiss)="$dismiss.emit()">
      <form class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); save()">
        <app-field label="Qué hay que hacer" for="task-title" [error]="$tried() && !$title().trim() ? 'Escribe la tarea.' : null">
          <input app-input id="task-title" maxlength="200" enterkeyhint="done" autocomplete="off" [value]="$title()" (input)="$title.set($any($event.target).value)" />
        </app-field>
        <app-field label="Detalle (opcional)" for="task-detail">
          <textarea app-input id="task-detail" rows="2" maxlength="1000" [value]="$detail()" (input)="$detail.set($any($event.target).value)"></textarea>
        </app-field>
        <div class="grid gap-3 sm:grid-cols-2">
          <app-field label="Categoría" for="task-category">
            <select app-select id="task-category" [value]="$category()" (change)="$category.set($any($event.target).value)">
              @for (category of categories; track category.value) {
                <option [value]="category.value">{{ category.label }}</option>
              }
            </select>
          </app-field>
          <app-field label="Para cuándo" for="task-due" [error]="$tried() && !$dueOn() ? 'Elige la fecha.' : null">
            <input app-input id="task-due" type="date" [min]="$min()" [value]="$dueOn()" (change)="$dueOn.set($any($event.target).value)" />
          </app-field>
        </div>
        <app-field label="Responsable" for="task-owner" [hint]="$ownerHint()">
          <input app-input id="task-owner" autocomplete="off" enterkeyhint="done" [value]="$ownerText()" (input)="typeOwner($any($event.target).value)" />
        </app-field>
        @if ($matches().length) {
          <ul class="-mt-2 flex flex-col gap-1" aria-label="Personas del cuerpo">
            @for (person of $matches(); track person.id) {
              <li>
                <button type="button" class="hover:bg-muted min-h-touch w-full rounded-lg px-3 text-left" (click)="pickOwner(person)">{{ person.name }}</button>
              </li>
            }
          </ul>
        }
        @if ($items().length) {
          <app-field label="Sale de (opcional)" for="task-item">
            <select app-select id="task-item" [value]="$itemId() ?? ''" (change)="$itemId.set($any($event.target).value || null)">
              <option value="">Ninguno</option>
              @for (item of $items(); track item.id) {
                <option [value]="item.id">{{ item.text }}</option>
              }
            </select>
          </app-field>
        }
        @if ($problem()) {
          <app-notice variant="critical">{{ $problem() }}</app-notice>
        }
      </form>
      <ng-container sheetActions>
        @if ($task()?.status === 'OPEN') {
          <button app-button type="button" variant="text" [disabled]="$saving()" (click)="$cancelTask.emit($task()!)">Cancelar la tarea</button>
        } @else if ($task()) {
          <button app-button type="button" variant="text" [disabled]="$saving()" (click)="$reopenTask.emit($task()!)">Reabrir la tarea</button>
        }
        <button app-button type="button" variant="outline" (click)="$dismiss.emit()">Volver</button>
        <button app-button type="button" [loading]="$saving()" (click)="save()">{{ $task() ? 'Guardar' : 'Crear tarea' }}</button>
      </ng-container>
    </app-form-sheet>
  `,
})
export class ReviewTaskSheetComponent {
  readonly #api = inject(ReviewsApi);
  readonly #toast = inject(ToastService);

  readonly $open = input(false, { alias: 'open' });
  readonly $incidentId = input.required<string>({ alias: 'incidentId' });
  /** La fecha de la emergencia: la tarea vence desde ese día. */
  readonly $min = input<string | null>(null, { alias: 'min' });
  readonly $task = input<ImprovementTask | null>(null, { alias: 'task' });
  /** Los «Qué mejorar» de la revisión, para ligar la tarea. */
  readonly $items = input<readonly ReviewItem[]>([], { alias: 'items' });
  /** Al crear desde un «Qué mejorar»: su texto, su categoría y su id. */
  readonly $from = input<ReviewItem | null>(null, { alias: 'from' });
  /** Contrato 56: la tarea nace de una pregunta forestal respondida «No» o «En parte». */
  readonly $question = input<Readonly<{ code: WildfireQuestionCode; topic: string; text: string }> | null>(null, { alias: 'question' });
  readonly $saved = output<ImprovementTask>({ alias: 'saved' });
  readonly $cancelTask = output<ImprovementTask>({ alias: 'cancelTask' });
  readonly $reopenTask = output<ImprovementTask>({ alias: 'reopenTask' });
  readonly $dismiss = output<void>({ alias: 'dismiss' });

  protected readonly categories = REVIEW_CATEGORIES;
  protected readonly $title = signal('');
  protected readonly $detail = signal('');
  protected readonly $category = signal<ReviewCategory>('OTHER');
  protected readonly $dueOn = signal('');
  protected readonly $itemId = signal<string | null>(null);
  /** Lo escrito en «Responsable»: una persona elegida de la lista, o un cargo en texto. */
  protected readonly $ownerText = signal('');
  readonly #ownerId = signal<string | null>(null);
  protected readonly $saving = signal(false);
  protected readonly $tried = signal(false);
  protected readonly $problem = signal<string | null>(null);

  readonly #query = toSignal(toObservable(computed(() => (this.#ownerId() ? '' : this.$ownerText().trim()))).pipe(debounceTime(250), distinctUntilChanged()), { initialValue: '' });
  /** Sin `personnel:see` la búsqueda responde 403: queda el cargo en texto. */
  readonly #people = rxResource({
    params: () => this.#query(),
    stream: ({ params }) => (params.length >= 2 ? this.#api.people(params).pipe(catchError(() => of([]))) : of([])),
  });
  protected readonly $matches = computed(() => (this.#ownerId() ? [] : (this.#people.value() ?? [])));
  protected readonly $ownerHint = computed(() =>
    this.#ownerId() ? 'Persona del cuerpo: le llega un aviso al asignarla y antes de que venza.' : 'Busca por nombre o escribe un cargo, como «Teniente de máquinas».',
  );

  constructor() {
    // Al abrir: lo de la tarea, o lo del «Qué mejorar» de origen; la fecha sugerida, en dos semanas.
    effect(() => {
      if (!this.$open()) return;
      const task = this.$task();
      const from = this.$from();
      const question = this.$question();
      untracked(() => {
        this.$tried.set(false);
        this.$problem.set(null);
        this.$title.set(task?.title ?? from?.text ?? (question ? `Mejorar: ${question.topic.toLowerCase()}` : ''));
        this.$detail.set(task?.detail ?? (question ? question.text : ''));
        this.$category.set(task?.category ?? from?.category ?? (question ? QUESTION_CATEGORY[question.code] : 'OTHER'));
        this.$dueOn.set(task?.dueOn?.slice(0, 10) ?? inDays(14));
        this.$itemId.set(task?.itemId ?? from?.id ?? null);
        this.#ownerId.set(task?.owner?.firefighterId ?? null);
        this.$ownerText.set(task?.owner?.name ?? task?.ownerRole ?? '');
      });
    });
  }

  protected typeOwner(value: string) {
    this.#ownerId.set(null);
    this.$ownerText.set(value);
  }

  protected pickOwner(person: Readonly<{ id: string; name: string }>) {
    this.#ownerId.set(person.id);
    this.$ownerText.set(person.name);
  }

  protected save() {
    this.$tried.set(true);
    const title = this.$title().trim();
    if (!title || !this.$dueOn() || this.$saving()) return;
    const task = this.$task();
    const owner = this.$ownerText().trim();
    this.$saving.set(true);
    this.$problem.set(null);
    this.#api
      .saveTask(this.$incidentId(), task?.id ?? crypto.randomUUID(), {
        title,
        detail: this.$detail().trim() || null,
        category: this.$category(),
        dueOn: this.$dueOn(),
        itemId: this.$itemId(),
        ...(this.#ownerId() ? { ownerFirefighterId: this.#ownerId() } : { ownerRole: owner || null }),
        ...(task ? { version: task.version } : {}),
        ...(!task && this.$question() ? { wildfireQuestionCode: this.$question()!.code } : {}),
      })
      .pipe(finalize(() => this.$saving.set(false)))
      .subscribe({
        next: (saved) => {
          this.#toast.show(task ? 'Tarea guardada.' : `Tarea creada${saved.owner ? ': le llega un aviso a ' + saved.owner.name : ''}.`, 'success');
          this.$saved.emit(saved);
        },
        error: (error) => {
          const { code, status } = readApiError(error);
          this.$problem.set(reviewErrorText(code, status));
        },
      });
  }
}

/** La categoría de la revisión que corresponde a cada pregunta forestal. */
const QUESTION_CATEGORY: Record<WildfireQuestionCode, ReviewCategory> = {
  WIND: 'SAFETY',
  ESCAPE_ROUTES: 'SAFETY',
  WATER: 'WATER',
  LOGISTICS: 'EQUIPMENT',
  CONAF: 'COMMAND',
  INTERFACE: 'OTHER',
};

function inDays(days: number): string {
  const date = new Date(Date.now() + days * 86_400_000);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}
