import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, filter, map, of, switchMap } from 'rxjs';
import { RealtimeService } from 'src/app/core/services/realtime';
import { readApiError } from 'src/app/core/utils';
import { ButtonComponent, ChipComponent, ConfirmService, IconComponent, InputComponent, NoticeComponent, SectionLabelComponent, SelectComponent, SKELETONS, ToastService } from 'src/ui';
import { ImprovementTaskComponent } from './improvement-task.component';
import { ReviewTaskSheetComponent } from './review-task-sheet.component';
import {
  CATEGORY_LABELS,
  ImprovementTask,
  IncidentReview,
  REVIEW_CATEGORIES,
  ReviewCategory,
  reviewDuration,
  reviewErrorText,
  ReviewItem,
  ReviewItemKind,
  ReviewSignal,
  SEVERITY_ICONS,
  SEVERITY_LABELS,
  shortDate,
  signalCategory,
  signalKind,
} from './reviews';
import { ReviewsApi } from './reviews.api';
import { WildfireQuestionAnswer, WildfireQuestionCode, WildfireQuestionResponseDto } from 'src/app/core/api/operations/models';

type WildfireQuestion = Readonly<WildfireQuestionResponseDto>;
const QUESTION_ANSWERS: readonly Readonly<{ value: WildfireQuestionAnswer; label: string }>[] = [
  { value: 'YES', label: 'Sí' },
  { value: 'PARTIAL', label: 'En parte' },
  { value: 'NO', label: 'No' },
  { value: 'NA', label: 'No aplica' },
];

/** Sin conexión al tiempo real, se consulta cada 30 s. */
const POLL_MS = 30_000;

const OUTCOME_LABELS: Record<string, string> = { RESCUED: 'rescatado', SELF_EXITED: 'salió por sus medios', FALSE_ALARM: 'falsa alarma' };
const LOG_LABELS: Record<string, string> = { OPEN: 'sin cerrar', PENDING_VALIDATION: 'por validar', RETURNED: 'devuelta', APPROVED: 'validada', CLOSED: 'cerrada' };

/**
 * La revisión post-emergencia (T-071, contrato 39): nace sola con el cierre operativo. Arriba, lo que GERAB ya sabe
 * (tiempos contra la meta, mando, personal y ERA, MAYDAY, búsqueda, carros) y las señales, que se vuelven «Qué
 * funcionó» o «Qué mejorar» en un toque. Abajo, lo que escribe quien revisa y las tareas de mejora. `layout`: `columns`
 * en la central, `stacked` en el celular del oficial.
 */
@Component({
  selector: 'app-incident-review',
  imports: [...SKELETONS, RouterLink, ButtonComponent, ChipComponent, IconComponent, ImprovementTaskComponent, InputComponent, NoticeComponent, ReviewTaskSheetComponent, SectionLabelComponent, SelectComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-4' },
  template: `
    @if ($review(); as review) {
      @let editable = review.canEdit && review.status === 'DRAFT';
      <div class="flex flex-wrap items-center gap-3">
        <app-chip [variant]="review.status === 'COMPLETED' ? 'success' : 'warning'" dot class="text-body!">{{ review.status === 'COMPLETED' ? 'Revisión cerrada' : 'Revisión por cerrar' }}</app-chip>
        @if (review.isDrill) {
          <app-chip variant="warning" dot>Simulacro</app-chip>
        }
        <span class="text-body text-muted-foreground grow">
          {{ review.frozenAt ? 'Datos congelados al firmar el parte (' + day(review.frozenAt) + ').' : 'Los datos se actualizan solos hasta firmar el parte.' }}
          {{ review.completedAt ? 'Cerrada por ' + (review.completedBy ?? 'sin dato') + ' el ' + day(review.completedAt) + '.' : '' }}
        </span>
        <!-- T-155 · contrato 71: la emergencia en el mapa, con sus hitos y los comentarios en su momento. -->
        <a app-button variant="tonal" [routerLink]="['/replay', incidentId()]"><app-icon name="history" [size]="20" />Ver la repetición</a>
        @if (review.canEdit) {
          <button app-button type="button" [variant]="review.status === 'DRAFT' ? 'primary' : 'outline'" [loading]="$busy() === 'status'" (click)="toggleStatus(review)">
            <app-icon [name]="review.status === 'DRAFT' ? 'circle-check' : 'rotate-ccw'" [size]="20" />
            {{ review.status === 'DRAFT' ? 'Cerrar revisión' : 'Reabrir' }}
          </button>
        }
      </div>
      @if (!review.canEdit) {
        <app-notice variant="info">La escriben quien firma el parte y quien estuvo a cargo. Tú la puedes leer.</app-notice>
      }

      <div [class]="$layout() === 'columns' ? 'grid gap-4 xl:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]' : 'flex flex-col gap-4'">
        <!-- Lo que GERAB ya sabe. -->
        <div class="flex flex-col gap-4">
          <section class="bg-card border-border rounded-card flex flex-col gap-2 border p-4" aria-labelledby="review-times">
            <h2 id="review-times"><app-section-label>Tiempos contra la meta</app-section-label></h2>
            <dl class="flex flex-col gap-2">
              @for (time of review.times; track time.key) {
                <div class="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                  <dt class="text-body">{{ time.label }}</dt>
                  <dd class="flex items-center gap-2">
                    <span class="font-mono text-body-lg" [class]="time.overTarget ? 'text-accent font-bold' : ''">{{ duration(time.seconds) }}</span>
                    @if (time.targetSeconds !== null) {
                      <span class="text-caption text-muted-foreground">meta {{ duration(time.targetSeconds) }}</span>
                      @if (time.seconds !== null) {
                        <app-chip [variant]="time.overTarget ? 'critical' : 'success'" dot>{{ time.overTarget ? 'Sobre la meta' : 'En meta' }}</app-chip>
                      }
                    } @else {
                      <span class="text-caption text-muted-foreground">sin meta</span>
                    }
                  </dd>
                </div>
              }
            </dl>
          </section>

          <section class="bg-card border-border rounded-card flex flex-col gap-2 border p-4" aria-labelledby="review-signals">
            <h2 id="review-signals"><app-section-label>Lo que GERAB notó · {{ review.signals.length }}</app-section-label></h2>
            @if (editable && review.signals.length) {
              <p class="text-caption text-muted-foreground">«Anotar» lo pasa a «Qué funcionó» o a «Qué mejorar», según lo que fue.</p>
            }
            @for (signal of review.signals; track $index) {
              <div class="flex flex-wrap items-start gap-2 border-t border-border pt-2 first-of-type:border-t-0 first-of-type:pt-0">
                <app-icon [name]="severityIcons[signal.severity]" [size]="18" class="mt-0.5 shrink-0" [class]="signal.severity === 'GOOD' ? 'text-success' : signal.severity === 'CRITICAL' ? 'text-accent' : 'text-warning'" />
                <p class="text-body grow"><span class="sr-only">{{ severityLabels[signal.severity] }}: </span>{{ signal.text }}</p>
                @if (signal.taken) {
                  <span class="text-caption text-muted-foreground inline-flex items-center gap-1"><app-icon name="check" [size]="14" />Anotada</span>
                } @else if (editable) {
                  <!-- Lo que salió bien va a «Qué funcionó»; lo demás, a «Qué mejorar». -->
                  <button app-button type="button" variant="text" [attr.aria-label]="'Anotar en ' + (signal.severity === 'GOOD' ? 'qué funcionó' : 'qué mejorar') + ': ' + signal.text" (click)="takeSignal(signal)">
                    <app-icon name="plus" [size]="16" />
                    Anotar
                  </button>
                }
              </div>
            } @empty {
              <p class="text-body text-muted-foreground">Nada que destacar en los datos.</p>
            }
          </section>

          <!-- T-138 · contrato 56: las seis preguntas forestales, con «Crear tarea» desde un «No» o «En parte». -->
          @if (review.wildfireQuestions; as questions) {
            <section class="bg-card border-border rounded-card flex flex-col gap-3 border p-4" aria-labelledby="review-wildfire">
              <h2 id="review-wildfire" class="inline-flex items-center gap-1.5"><app-icon name="flame" [size]="18" /><app-section-label>Preguntas forestales</app-section-label></h2>
              @for (q of questions; track q.code) {
                <div class="border-border flex flex-col gap-2 border-t pt-3 first-of-type:border-t-0 first-of-type:pt-0">
                  <p class="text-body"><b>{{ q.topic }}.</b> {{ q.text }}</p>
                  @if (editable) {
                    <div class="flex flex-wrap gap-2" role="radiogroup" [attr.aria-label]="q.topic">
                      @for (option of answers; track option.value) {
                        <button app-button type="button" role="radio" [variant]="q.answer === option.value ? 'primary' : 'tonal'" [attr.aria-checked]="q.answer === option.value" [disabled]="$busy() === 'q:' + q.code" (click)="answer(q.code, option.value, q.note)">
                          {{ option.label }}
                        </button>
                      }
                    </div>
                    <input app-input [attr.aria-label]="'Nota sobre ' + q.topic" placeholder="Nota (opcional)" maxlength="500" autocomplete="off" enterkeyhint="done" [value]="q.note ?? ''" (change)="q.answer && answer(q.code, q.answer, $any($event.target).value)" />
                  } @else {
                    <p class="text-body text-muted-foreground">{{ q.answer ? answerLabels[q.answer] : 'Sin responder' }}{{ q.note ? ' · ' + q.note : '' }}</p>
                  }
                  @if (q.taskId) {
                    <span class="text-caption text-muted-foreground inline-flex items-center gap-1"><app-icon name="list-checks" [size]="14" />Tiene tarea de mejora</span>
                  } @else if (editable && (q.answer === 'NO' || q.answer === 'PARTIAL')) {
                    <button app-button type="button" variant="text" class="self-start" (click)="taskFromQuestion(q)"><app-icon name="plus" [size]="16" />Crear tarea</button>
                  }
                </div>
              }
            </section>
          }
          <section class="bg-card border-border rounded-card flex flex-col gap-3 border p-4" aria-labelledby="review-facts">
            <h2 id="review-facts"><app-section-label>Resumen</app-section-label></h2>
            @if (review.command; as command) {
              <div class="flex flex-col gap-0.5">
                <h3 class="text-body font-bold inline-flex items-center gap-1.5"><app-icon name="flag" [size]="16" />Mando</h3>
                <p class="text-body">{{ command.commanderName ? command.commanderName + (command.commanderAt ? ' desde las ' + clock(command.commanderAt) : '') : 'Nadie tomó el mando' }}{{ command.transfers ? ' · ' + command.transfers + (command.transfers === 1 ? ' transferencia' : ' transferencias') : '' }}</p>
                <p class="text-caption text-muted-foreground">Reevaluaciones: {{ command.reassessments.done }}{{ command.reassessments.late ? ', ' + command.reassessments.late + ' atrasadas' : '' }} · pedidos a la central: {{ command.requests.done }} de {{ command.requests.made }}</p>
              </div>
            }
            @if (review.personnel; as personnel) {
              <div class="flex flex-col gap-0.5">
                <h3 class="text-body font-bold inline-flex items-center gap-1.5"><app-icon name="users" [size]="16" />Personal y ERA</h3>
                <p class="text-body">{{ personnel.peopleInZone }} en zona{{ personnel.eraLowAlerts ? ' · ' + personnel.eraLowAlerts + ' avisos de ERA baja' : '' }}{{ personnel.rescueTeamMissingMinutes ? ' · ' + personnel.rescueTeamMissingMinutes + ' min sin equipo de rescate' : '' }}</p>
                @if (personnel.checks; as checks) {
                  <p class="text-caption text-muted-foreground">Controles: {{ checks.done }}{{ checks.late ? ', ' + checks.late + ' atrasados' : '' }}{{ checks.unconfirmed ? ' · ' + checks.unconfirmed + ' sin confirmar' : '' }}</p>
                }
              </div>
            }
            @for (mayday of review.maydays; track mayday.id) {
              <div class="flex flex-col gap-0.5">
                <h3 class="text-body text-accent font-bold inline-flex items-center gap-1.5"><app-icon name="siren" [size]="16" />MAYDAY a las {{ clock(mayday.declaredAt) }}</h3>
                <p class="text-body">Equipo de rescate {{ after(mayday.rescueSentSeconds) }} · ubicado {{ after(mayday.locatedSeconds) }} · terminó {{ after(mayday.resolvedSeconds) }}{{ mayday.outcome ? ' (' + outcome(mayday.outcome) + ')' : '' }}</p>
              </div>
            }
            <!-- Contrato 61: el apoyo pedido a otros cuerpos. -->
            @for (aid of review.mutualAid ?? []; track aid.requestId) {
              <div class="flex flex-col gap-0.5">
                <h3 class="text-body font-bold inline-flex items-center gap-1.5"><app-icon name="handshake" [size]="16" />Apoyo de {{ aid.tenantName }} · pedido {{ clock(aid.requestedAt) }}</h3>
                <p class="text-body">
                  {{ aid.decision === 'ACCEPT' ? 'Aceptado' : aid.decision === 'REJECT' ? 'Rechazado' : 'Sin respuesta' }}{{ aid.answerMinutes !== null ? ' en ' + aid.answerMinutes + ' min' : '' }}{{ aid.vehicles ? ' · ' + aid.vehicles + (aid.vehicles === 1 ? ' carro' : ' carros') : '' }}{{ aid.firstArrivalMinutes !== null ? ' · primer 6-3 a los ' + aid.firstArrivalMinutes + ' min' : '' }}
                </p>
              </div>
            }
            @if (review.search; as search) {
              <div class="flex flex-col gap-0.5">
                <h3 class="text-body font-bold inline-flex items-center gap-1.5"><app-icon name="user-search" [size]="16" />Búsqueda</h3>
                <p class="text-body">{{ hours(search.personHours) }} horas-hombre · {{ search.reliefs }} relevos · {{ search.lateReports }} reportes atrasados</p>
                <p class="text-caption text-muted-foreground">{{ search.findingHidden ? 'Hallazgo registrado' : search.finding === 'ALIVE' ? 'Hallazgo con vida' : search.finding === 'DECEASED' ? 'Hallazgo sin vida' : 'Sin hallazgo' }}</p>
              </div>
            }
            @if (review.vehicles.length) {
              <div class="flex flex-col gap-1">
                <h3 class="text-body font-bold inline-flex items-center gap-1.5"><app-icon name="truck" [size]="16" />Carros</h3>
                @for (vehicle of review.vehicles; track vehicle.dispatchId) {
                  <p class="text-body"><span class="font-mono font-bold">{{ vehicle.vehicleCode }}</span> · salió {{ after(vehicle.departureSeconds) }} · 6-3 {{ after(vehicle.onSceneSeconds) }}{{ vehicle.waterUsedLiters ? ' · ' + liters(vehicle.waterUsedLiters) + ' L' : '' }}{{ vehicle.hydrantCode ? ' · grifo ' + vehicle.hydrantCode : '' }} · bitácora {{ log(vehicle.logStatus) }}</p>
                }
              </div>
            }
          </section>
        </div>

        <!-- Lo que escribe quien revisa. -->
        <div class="flex flex-col gap-4">
          @for (kind of kinds; track kind.value) {
            @let list = itemsOf(review, kind.value);
            <section class="bg-card border-border rounded-card flex flex-col gap-2 border p-4" [attr.aria-labelledby]="'review-' + kind.value">
              <h2 [id]="'review-' + kind.value" class="inline-flex items-center gap-1.5"><app-icon [name]="kind.icon" [size]="18" /><app-section-label>{{ kind.label }} · {{ list.length }}</app-section-label></h2>
              @for (item of list; track item.id) {
                <div class="flex items-start gap-2 border-t border-border pt-2 first-of-type:border-t-0 first-of-type:pt-0">
                  <div class="flex grow flex-col">
                    <p class="text-body">{{ item.text }}</p>
                    <p class="text-caption text-muted-foreground">{{ categories[item.category] }}{{ item.createdBy ? ' · ' + item.createdBy : '' }}{{ item.signalCode ? ' · de una señal' : '' }}</p>
                    @if (item.at) {
                      <a app-button variant="text" class="self-start" [routerLink]="['/replay', incidentId()]" [queryParams]="{ at: item.at }" [attr.aria-label]="'Ver en la repetición: ' + item.text">Ver en la repetición · {{ clock(item.at) }}</a>
                    }
                  </div>
                  @if (editable) {
                    @if (kind.value === 'IMPROVE') {
                      <button app-button type="button" variant="text" [attr.aria-label]="'Crear una tarea para: ' + item.text" (click)="openTask(null, item)">Tarea</button>
                    }
                    <button app-button type="button" variant="text" [attr.aria-label]="'Quitar: ' + item.text" (click)="removeItem(item)">Quitar</button>
                  }
                </div>
              } @empty {
                <p class="text-body text-muted-foreground">{{ kind.value === 'WORKED' ? 'Lo que salió bien y conviene repetir.' : 'Lo que hay que cambiar para la próxima.' }}</p>
              }
              @if (editable) {
                <form class="flex flex-wrap gap-2 pt-1" novalidate (submit)="$event.preventDefault(); addItem(kind.value)">
                  <input app-input class="min-w-0 grow basis-60" maxlength="500" enterkeyhint="done" autocomplete="off" [attr.aria-label]="'Agregar a ' + kind.label" [placeholder]="kind.value === 'WORKED' ? 'Por ejemplo: la primera salida en menos de 2 min' : 'Por ejemplo: el grifo G-112 tenía poca presión'" [value]="drafts()[kind.value]" (input)="setDraft(kind.value, $any($event.target).value)" />
                  <select app-select class="basis-44" [attr.aria-label]="'Categoría de ' + kind.label" [value]="draftCategories()[kind.value]" (change)="setDraftCategory(kind.value, $any($event.target).value)">
                    @for (category of categoryOptions; track category.value) {
                      <option [value]="category.value">{{ category.label }}</option>
                    }
                  </select>
                  <button app-button type="submit" variant="tonal" [loading]="$busy() === kind.value" [disabled]="!drafts()[kind.value].trim()">Agregar</button>
                </form>
              }
            </section>
          }

          <section class="flex flex-col gap-2" aria-labelledby="review-tasks">
            <div class="flex items-center gap-2">
              <h2 id="review-tasks" class="grow inline-flex items-center gap-1.5"><app-icon name="list-checks" [size]="18" /><app-section-label>Tareas de mejora · {{ review.tasks.length }}</app-section-label></h2>
              @if (editable) {
                <button app-button type="button" variant="text" (click)="openTask(null, null)">
                  <app-icon name="plus" [size]="18" />
                  Nueva tarea
                </button>
              }
            </div>
            @for (task of review.tasks; track task.id) {
              <app-improvement-task [task]="task" [canComplete]="review.canEdit" [canEdit]="editable" [busy]="$busy() === task.id" (complete)="complete($event)" (edit)="openTask($event, null)" />
            } @empty {
              <p class="text-body text-muted-foreground">Sin tareas. Cada «Qué mejorar» puede volverse una tarea con responsable y fecha.</p>
            }
          </section>
        </div>
      </div>

      <app-review-task-sheet
        [open]="$sheetOpen()"
        [incidentId]="incidentId()"
        [min]="$minDue()"
        [task]="$editing()"
        [from]="$fromItem()"
        [question]="$fromQuestion()"
        [items]="itemsOf(review, 'IMPROVE')"
        (saved)="taskSaved()"
        (cancelTask)="changeTask($event, 'CANCELLED')"
        (reopenTask)="changeTask($event, 'OPEN')"
        (dismiss)="$sheetOpen.set(false)" />
    } @else if ($error(); as error) {
      <app-notice [variant]="error.notFound ? 'info' : 'critical'">{{ error.text }}</app-notice>
    } @else {
      <div role="status" class="flex flex-col gap-4">
        <span class="sr-only">Cargando la revisión…</span>
        <app-card-skeleton [lines]="4" />
        <app-card-skeleton [lines]="6" />
      </div>
    }
  `,
})
export class IncidentReviewComponent {
  readonly #api = inject(ReviewsApi);
  readonly #toast = inject(ToastService);
  readonly #confirm = inject(ConfirmService);

  readonly incidentId = input.required<string>();
  readonly $layout = input<'columns' | 'stacked'>('columns', { alias: 'layout' });

  protected readonly $review = signal<IncidentReview | null>(null);
  protected readonly $error = signal<Readonly<{ text: string; notFound: boolean }> | null>(null);
  protected readonly $busy = signal<string | null>(null);
  protected readonly $sheetOpen = signal(false);
  protected readonly $editing = signal<ImprovementTask | null>(null);
  protected readonly $fromItem = signal<ReviewItem | null>(null);
  protected readonly $fromQuestion = signal<WildfireQuestion | null>(null);
  protected readonly answers = QUESTION_ANSWERS;
  protected readonly answerLabels = Object.fromEntries(QUESTION_ANSWERS.map((a) => [a.value, a.label])) as Record<WildfireQuestionAnswer, string>;
  protected readonly drafts = signal<Record<ReviewItemKind, string>>({ WORKED: '', IMPROVE: '' });
  protected readonly draftCategories = signal<Record<ReviewItemKind, ReviewCategory>>({ WORKED: 'RESPONSE', IMPROVE: 'RESPONSE' });

  protected readonly kinds = [
    { value: 'WORKED' as const, label: 'Qué funcionó', icon: 'circle-check' },
    { value: 'IMPROVE' as const, label: 'Qué mejorar', icon: 'triangle-alert' },
  ];
  protected readonly categories = CATEGORY_LABELS;
  protected readonly categoryOptions = REVIEW_CATEGORIES;
  protected readonly severityIcons = SEVERITY_ICONS;
  protected readonly severityLabels = SEVERITY_LABELS;
  /** La tarea vence desde el día de la emergencia (la generación es ese día o después). */
  protected readonly $minDue = computed(() => this.$review()?.generatedAt?.slice(0, 10) ?? null);

  constructor() {
    const ticks = inject(RealtimeService).watch({ rooms: () => [`incident:${this.incidentId()}`], types: ['review.updated'], pollMs: POLL_MS });
    toObservable(this.incidentId)
      .pipe(
        filter(Boolean),
        switchMap((id) =>
          ticks.pipe(
            switchMap(() =>
              this.#api.review(id).pipe(
                map((review) => ({ review, error: null as unknown })),
                catchError((error: unknown) => of({ review: null, error })),
              ),
            ),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe(({ review, error }) => {
        if (review) {
          this.$review.set(review);
          this.$error.set(null);
          return;
        }
        if (this.$review()) return; // Sin señal: se queda lo último.
        const { code, status } = readApiError(error);
        const notFound = status === 404;
        this.$error.set({
          notFound,
          text: notFound
            ? code === 'REVIEW_NOT_FOUND'
              ? 'Esta emergencia todavía no tiene revisión: nace sola con el cierre operativo.'
              : 'No encontramos la revisión, o no estuviste a cargo de esta emergencia.'
            : status === 403
              ? 'No tienes permiso para ver esta revisión.'
              : 'No hay conexión. Lo intentamos de nuevo en un momento.',
        });
      });
  }

  protected itemsOf(review: IncidentReview, kind: ReviewItemKind): readonly ReviewItem[] {
    return review.items.filter((item) => item.kind === kind);
  }

  protected setDraft(kind: ReviewItemKind, value: string) {
    this.drafts.update((drafts) => ({ ...drafts, [kind]: value }));
  }

  protected setDraftCategory(kind: ReviewItemKind, value: ReviewCategory) {
    this.draftCategories.update((drafts) => ({ ...drafts, [kind]: value }));
  }

  protected addItem(kind: ReviewItemKind) {
    const text = this.drafts()[kind].trim();
    if (!text) return;
    this.#saveItem(kind, { kind, text, category: this.draftCategories()[kind] }, () => this.setDraft(kind, ''));
  }

  /** Una señal se vuelve «Qué funcionó» o «Qué mejorar» con su texto y su categoría; la señal queda anotada. */
  protected takeSignal(signal: ReviewSignal, kind: ReviewItemKind = signalKind(signal)) {
    this.#saveItem(kind, { kind, text: signal.text, category: signalCategory(signal), signalCode: signal.code, signalRef: signal.ref });
  }

  #saveItem(busy: string, body: Parameters<ReviewsApi['saveItem']>[2], done?: () => void) {
    this.$busy.set(busy);
    this.#api.saveItem(this.incidentId(), crypto.randomUUID(), body).subscribe({
      next: (review) => {
        this.$busy.set(null);
        this.$review.set(review);
        done?.();
      },
      error: (error) => this.#fail(error),
    });
  }

  protected async removeItem(item: ReviewItem) {
    const tasks = this.$review()?.tasks.filter((task) => task.itemId === item.id).length ?? 0;
    const accepted = await this.#confirm.ask({
      title: 'Quitar de la revisión',
      message: `«${item.text}» sale de la revisión.${tasks ? ' Sus tareas se quedan.' : ''}`,
      confirmText: 'Quitar',
      destructive: true,
    });
    if (!accepted) return;
    this.#api.deleteItem(this.incidentId(), item.id).subscribe({
      next: () => this.#reload(),
      error: (error) => this.#fail(error),
    });
  }

  protected answer(code: WildfireQuestionCode, answer: WildfireQuestionAnswer, note: string | null) {
    this.$busy.set(`q:${code}`);
    this.#api.answerQuestion(this.incidentId(), code, answer, note?.trim() || null).subscribe({
      next: (review) => {
        this.$busy.set(null);
        this.$review.set(review);
      },
      error: (error) => this.#fail(error),
    });
  }

  protected taskFromQuestion(question: WildfireQuestion) {
    this.$editing.set(null);
    this.$fromItem.set(null);
    this.$fromQuestion.set(question);
    this.$sheetOpen.set(true);
  }

  protected openTask(task: ImprovementTask | null, from: ReviewItem | null) {
    this.$fromQuestion.set(null);
    this.$editing.set(task);
    this.$fromItem.set(from);
    this.$sheetOpen.set(true);
  }

  protected taskSaved() {
    this.$sheetOpen.set(false);
    this.#reload();
  }

  protected complete(task: ImprovementTask) {
    this.changeTask(task, 'DONE');
  }

  protected changeTask(task: ImprovementTask, status: 'DONE' | 'OPEN' | 'CANCELLED') {
    this.$busy.set(task.id);
    this.#api.setTaskStatus(task.id, status).subscribe({
      next: () => {
        this.$busy.set(null);
        this.$sheetOpen.set(false);
        this.#toast.show(status === 'DONE' ? 'Tarea hecha.' : status === 'CANCELLED' ? 'Tarea cancelada.' : 'Tarea abierta otra vez.', 'success');
        this.#reload();
      },
      error: (error) => this.#fail(error),
    });
  }

  protected async toggleStatus(review: IncidentReview) {
    const closing = review.status === 'DRAFT';
    if (closing) {
      const open = review.tasks.filter((task) => task.status === 'OPEN').length;
      const accepted = await this.#confirm.ask({
        title: 'Cerrar la revisión',
        message: `Ya no se agregan ítems ni tareas hasta reabrirla.${open ? ` Las ${open} tareas abiertas siguen su curso con sus responsables.` : ''}`,
        confirmText: 'Cerrar revisión',
      });
      if (!accepted) return;
    }
    this.$busy.set('status');
    this.#api.setStatus(this.incidentId(), closing ? 'COMPLETED' : 'DRAFT').subscribe({
      next: (updated) => {
        this.$busy.set(null);
        this.$review.set(updated);
        this.#toast.show(closing ? 'Revisión cerrada.' : 'Revisión abierta otra vez.', 'success');
      },
      error: (error) => this.#fail(error),
    });
  }

  #reload() {
    this.#api.review(this.incidentId()).subscribe({ next: (review) => this.$review.set(review), error: () => undefined });
  }

  #fail(error: unknown) {
    this.$busy.set(null);
    const { code, status } = readApiError(error);
    this.#toast.show(reviewErrorText(code, status), 'error');
    if (code === 'REVIEW_COMPLETED' || code === 'STALE_IMPROVEMENT_TASK') this.#reload();
  }

  protected duration(seconds: number | null): string {
    return reviewDuration(seconds);
  }

  /** «a los 1:35» desde el llamado (o el MAYDAY); «—» sin dato. */
  protected after(seconds: number | null): string {
    return seconds === null ? '—' : `a los ${reviewDuration(seconds)}`;
  }

  protected clock(iso: string): string {
    return new Date(iso).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', hour12: false });
  }

  protected day(iso: string): string {
    return shortDate(iso);
  }

  protected outcome(value: string): string {
    return OUTCOME_LABELS[value] ?? value;
  }

  protected log(value: string | null): string {
    return value ? (LOG_LABELS[value] ?? value.toLowerCase()) : 'sin bitácora';
  }

  protected hours(value: number): string {
    return value.toLocaleString('es-CL', { maximumFractionDigits: 1 });
  }

  protected liters(value: number): string {
    return value.toLocaleString('es-CL');
  }
}
