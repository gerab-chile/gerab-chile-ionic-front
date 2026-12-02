import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, EMPTY, finalize, firstValueFrom, Observable, skip, switchMap, tap } from 'rxjs';
import { PERMISSIONS } from 'src/app/core/permissions';
import { registerPullToRefresh } from 'src/app/core/services/pull-to-refresh';
import { RealtimeService } from 'src/app/core/services/realtime';
import { readApiError } from 'src/app/core/utils';
import { AssignmentsPanelComponent } from 'src/app/modules/courses/ui/assignments-panel.component';
import { AttendanceCompany, AttendanceScope } from 'src/app/modules/service-record/data-access';
import { EditorLesson, EditorMaterial, LearningApi, learningErrorText, materialIcon, materialMeta, sizeText, Space, SPACE_STATUS, StudyCourse, StudyCourseComponent } from 'src/app/shared/learning';
import {
  ButtonComponent,
  ChipComponent,
  ConfirmService,
  FieldComponent,
  FormSheetComponent,
  HeadingComponent,
  IconButtonComponent,
  IconComponent,
  InputComponent,
  ListSkeletonComponent,
  NoticeComponent,
  ProgressBarComponent,
  SectionLabelComponent,
  SelectComponent,
  ToastService,
  ToggleComponent,
} from 'src/ui';
import { ExamEditorComponent } from './exam-editor.component';
import { MaterialAddSheetComponent, MaterialHistorySheetComponent, MaterialVersionSheetComponent } from './material-sheets.component';

interface LessonForm {
  lesson: EditorLesson | null;
}

/**
 * El contenido de un curso (contrato 49, `learning:manage`): `/admin/learning/<courseId>`. Lecciones en orden con su
 * material (archivos, enlaces y textos), versiones con nota y «cambio importante», ocultar, archivar, mover de lección,
 * «Solo asignados», publicar o volver a borrador, «Ver como voluntario» y las asignaciones. El orden se manda como lista
 * completa con `version`; si otro editor cambió algo, se carga lo último (`STALE_UPDATE`).
 */
@Component({
  selector: 'app-learning-content',
  imports: [
    AssignmentsPanelComponent,
    ButtonComponent,
    ExamEditorComponent,
    ChipComponent,
    FieldComponent,
    FormSheetComponent,
    HeadingComponent,
    IconButtonComponent,
    IconComponent,
    InputComponent,
    ListSkeletonComponent,
    MaterialAddSheetComponent,
    MaterialHistorySheetComponent,
    MaterialVersionSheetComponent,
    NoticeComponent,
    ProgressBarComponent,
    RouterLink,
    SectionLabelComponent,
    SelectComponent,
    StudyCourseComponent,
    ToggleComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'grid items-start gap-3.5 @5xl:grid-cols-[2fr_1fr]' },
  template: `
    <a app-button variant="text" class="col-span-full self-start justify-self-start" routerLink="/admin/learning">
      <app-icon name="arrow-left" [size]="20" />
      Estudio de cursos
    </a>
    @if ($error(); as error) {
      <app-notice class="col-span-full" variant="warning">{{ error }}</app-notice>
    }
    @if ($space(); as space) {
      @if ($previewCourse(); as preview) {
        <div class="col-span-full flex flex-col gap-3.5">
          <app-notice variant="info" icon="eye">Así lo ve un voluntario. Lo oculto y lo archivado no aparece; nada se marca como visto.</app-notice>
          <button app-button type="button" variant="outline" class="self-start" (click)="$previewCourse.set(null)">
            <app-icon name="x" [size]="20" />
            Cerrar vista previa
          </button>
          <app-study-course preview [course]="preview" />
        </div>
      } @else {
        <div class="flex flex-col gap-3.5">
          <section class="bg-card border-border rounded-card material:border-0 material:shadow-xs flex flex-col gap-2 border p-4" aria-labelledby="content-title">
            <div class="flex flex-wrap items-start gap-2">
              <h1 app-heading id="content-title" class="min-w-0 grow">{{ space.name }}</h1>
              <app-chip [variant]="status().tone"><app-icon [name]="status().icon" [size]="14" />{{ status().label }}</app-chip>
            </div>
            @if (space.courseArchived) {
              <app-notice variant="warning" icon="archive">El curso está archivado en el catálogo: nadie lo puede estudiar.</app-notice>
            }
            <span class="text-caption text-muted-foreground">
              {{ space.lessonCount }} {{ space.lessonCount === 1 ? 'lección' : 'lecciones' }} · {{ space.materialCount }} material{{ space.materialCount === 1 ? '' : 'es' }}{{
                space.publishedAt ? ' · publicado el ' + day(space.publishedAt) : ''
              }}
            </span>
            <div class="min-h-touch text-body flex items-center gap-2">
              <app-toggle ariaLabel="Solo para asignados" [checked]="space.audience === 'ASSIGNED_ONLY'" [disabled]="!!$busy()" (changed)="setAudience($event)" />
              <span class="flex flex-col">
                Solo para asignados
                <span class="text-caption text-muted-foreground">Apagado: lo puede estudiar cualquier voluntario activo.</span>
              </span>
            </div>
            <div class="flex flex-wrap gap-2">
              @if (space.status === 'PUBLISHED') {
                <button app-button type="button" variant="outline" [loading]="$busy() === 'publish'" (click)="publish(false)">Volver a borrador</button>
              } @else {
                <button app-button type="button" [loading]="$busy() === 'publish'" [disabled]="space.status === 'NONE'" (click)="publish(true)">
                  <app-icon name="send" [size]="20" />
                  Publicar
                </button>
              }
              <button app-button type="button" variant="tonal" [loading]="$busy() === 'preview'" [disabled]="space.status === 'NONE'" (click)="preview()">
                <app-icon name="eye" [size]="20" />
                Ver como voluntario
              </button>
            </div>
          </section>

          @for (lesson of space.lessons; track lesson.id; let i = $index, first = $first) {
            <section class="bg-card border-border rounded-card material:border-0 material:shadow-xs flex flex-col gap-1 border p-4" [attr.aria-label]="'Lección ' + (i + 1) + ': ' + lesson.title">
              <div class="flex flex-wrap items-center gap-2">
                <app-section-label class="min-w-0 grow">{{ i + 1 }}. {{ lesson.title }}</app-section-label>
                @if (lesson.archived) {
                  <app-chip><app-icon name="archive" [size]="14" />Archivada</app-chip>
                } @else if (lesson.hidden) {
                  <app-chip variant="warning"><app-icon name="eye-off" [size]="14" />Oculta</app-chip>
                }
                @if (!lesson.archived) {
                  <button app-icon-button type="button" icon="chevron-up" label="Subir lección" aria-label="Subir lección" [disabled]="first || !!$busy()" (click)="moveLesson(lesson, -1)"></button>
                  <button app-icon-button type="button" icon="chevron-down" label="Bajar lección" aria-label="Bajar lección" [disabled]="!canMoveDown(lesson) || !!$busy()" (click)="moveLesson(lesson, 1)"></button>
                }
              </div>
              @if (lesson.description) {
                <p class="text-caption text-muted-foreground">{{ lesson.description }}</p>
              }
              @for (material of lesson.materials; track material.id; let mFirst = $first, mLast = $last) {
                <div class="border-border flex flex-wrap items-center gap-x-2 gap-y-1 border-t py-2" [class.opacity-60]="material.archived">
                  <app-icon [name]="icon(material)" [size]="20" class="text-muted-foreground" />
                  <span class="flex min-w-0 grow basis-40 flex-col">
                    <span class="text-body">{{ material.title }}</span>
                    <span class="text-caption text-muted-foreground">
                      {{ meta(material) }} · v{{ material.contentVersion }}{{ material.versionNote ? ' · ' + material.versionNote : '' }}{{ material.kind === 'FILE' && !material.downloadable ? ' · solo ver' : '' }}
                    </span>
                  </span>
                  @if (material.archived) {
                    <app-chip><app-icon name="archive" [size]="14" />Archivado</app-chip>
                  } @else if (material.hidden) {
                    <app-chip variant="warning"><app-icon name="eye-off" [size]="14" />Oculto</app-chip>
                  }
                  @if (!material.archived) {
                    <button app-icon-button type="button" icon="chevron-up" label="Subir material" aria-label="Subir material" [disabled]="mFirst || !!$busy()" (click)="moveMaterial(lesson, material, -1)"></button>
                    <button app-icon-button type="button" icon="chevron-down" label="Bajar material" aria-label="Bajar material" [disabled]="!canMoveMaterialDown(lesson, material) || mLast || !!$busy()" (click)="moveMaterial(lesson, material, 1)"></button>
                  }
                  <div class="flex w-full flex-wrap gap-1">
                    @if (!material.archived) {
                      <button app-button type="button" variant="text" (click)="openMaterial(material)">Editar</button>
                      <button app-button type="button" variant="text" (click)="$versionFor.set(material)">Versión nueva</button>
                    }
                    @if (material.versionCount > 1) {
                      <button app-button type="button" variant="text" (click)="$historyFor.set(material)">Versiones ({{ material.versionCount }})</button>
                    }
                    <button app-button type="button" variant="text" [loading]="$busy() === material.id" (click)="archiveMaterial(material)">{{ material.archived ? 'Restaurar' : 'Archivar' }}</button>
                  </div>
                </div>
              } @empty {
                <span class="text-caption text-muted-foreground">Sin material todavía.</span>
              }
              <div class="flex flex-wrap gap-2 pt-1">
                @if (!lesson.archived) {
                  <button app-button type="button" variant="tonal" (click)="$addTo.set(lesson)">
                    <app-icon name="plus" [size]="20" />
                    Agregar material
                  </button>
                  <button app-button type="button" variant="text" (click)="openLesson(lesson)">Editar lección</button>
                }
                <button app-button type="button" variant="text" [loading]="$busy() === lesson.id" (click)="archiveLesson(lesson)">{{ lesson.archived ? 'Restaurar' : 'Archivar' }}</button>
              </div>
            </section>
          } @empty {
            <span class="text-body text-muted-foreground">Este curso todavía no tiene lecciones. Agrega la primera y sube su material.</span>
          }
          <button app-button type="button" variant="outline" class="self-start" (click)="openLesson(null)">
            <app-icon name="plus" [size]="20" />
            Nueva lección
          </button>
          <!-- Etapa B: la evaluación que registra el curso. -->
          <app-exam-editor [courseId]="space.courseId" [exam]="space.exam" [ensureSpace]="ensureSpace" (changed)="reload()" />
        </div>

        <div class="flex flex-col gap-3.5">
          <section class="bg-card border-border rounded-card material:border-0 material:shadow-xs flex flex-col gap-2 border p-4" aria-labelledby="storage-title">
            <app-section-label id="storage-title">Espacio del cuerpo</app-section-label>
            <app-progress-bar [value]="storagePercent()" [tone]="storagePercent() >= 90 ? 'alarm' : 'primary'" [label]="'Espacio usado ' + storagePercent() + ' %'" />
            <span class="text-caption text-muted-foreground">{{ size(space.usedBytes) || '0 KB' }} de {{ size(space.maxBytes) }} usados (todos los cursos, con versiones anteriores).</span>
          </section>
          <section class="bg-card border-border rounded-card material:border-0 material:shadow-xs flex flex-col border p-4">
            <app-assignments-panel [courseId]="space.courseId" [published]="space.status === 'PUBLISHED'" [openToAll]="space.audience === 'OPEN'" [companies]="$companies()" [refresh]="$reloads()" />
          </section>
        </div>
      }

      <app-form-sheet [open]="!!$lessonForm()" [title]="$lessonForm()?.lesson ? 'Editar lección' : 'Nueva lección'" (dismiss)="$lessonForm.set(null)">
        <form id="lesson-form" class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); saveLesson()">
          <app-field label="Título" for="lesson-title" [error]="$formError()">
            <input app-input id="lesson-title" autocomplete="off" maxlength="160" enterkeyhint="next" [value]="$title()" [invalid]="!!$formError()" (input)="$title.set($any($event.target).value)" />
          </app-field>
          <app-field label="Descripción (opcional)" for="lesson-description">
            <input app-input id="lesson-description" autocomplete="off" maxlength="300" enterkeyhint="done" [value]="$description()" (input)="$description.set($any($event.target).value)" />
          </app-field>
          @if ($lessonForm()?.lesson) {
            <div class="min-h-touch text-body flex items-center gap-2">
              <app-toggle ariaLabel="Oculta" [checked]="$hidden()" (changed)="$hidden.set($event)" />
              <span class="flex flex-col">
                Oculta
                <span class="text-caption text-muted-foreground">No se ve ni cuenta para el avance.</span>
              </span>
            </div>
          }
        </form>
        <ng-container sheetActions>
          <button app-button type="button" variant="outline" (click)="$lessonForm.set(null)">Volver</button>
          <button app-button type="submit" form="lesson-form" [loading]="$busy() === 'lesson'">Guardar</button>
        </ng-container>
      </app-form-sheet>

      <app-form-sheet [open]="!!$materialForm()" title="Editar material" [description]="$materialForm()?.title ?? null" (dismiss)="$materialForm.set(null)">
        <form id="material-form" class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); saveMaterial()">
          <app-field label="Título" for="material-edit-title" [error]="$formError()">
            <input app-input id="material-edit-title" autocomplete="off" maxlength="160" enterkeyhint="done" [value]="$title()" [invalid]="!!$formError()" (input)="$title.set($any($event.target).value)" />
          </app-field>
          <app-field label="Lección" for="material-lesson">
            <select app-select id="material-lesson" [value]="$lessonId()" (change)="$lessonId.set($any($event.target).value)">
              @for (lesson of activeLessons(); track lesson.id) {
                <option [value]="lesson.id">{{ lesson.title }}</option>
              }
            </select>
          </app-field>
          @if ($materialForm()?.kind === 'FILE') {
            <div class="min-h-touch text-body flex items-center gap-2">
              <app-toggle ariaLabel="Se puede descargar" [checked]="$downloadable()" (changed)="$downloadable.set($event)" />
              Se puede descargar
            </div>
          }
          <div class="min-h-touch text-body flex items-center gap-2">
            <app-toggle ariaLabel="Oculto" [checked]="$hidden()" (changed)="$hidden.set($event)" />
            <span class="flex flex-col">
              Oculto
              <span class="text-caption text-muted-foreground">No se ve ni cuenta para el avance.</span>
            </span>
          </div>
        </form>
        <ng-container sheetActions>
          <button app-button type="button" variant="outline" (click)="$materialForm.set(null)">Volver</button>
          <button app-button type="submit" form="material-form" [loading]="$busy() === 'material'">Guardar</button>
        </ng-container>
      </app-form-sheet>

      <app-material-add-sheet [lessonId]="$addTo()?.id ?? null" [lessonTitle]="$addTo()?.title ?? ''" (added)="reload()" (dismiss)="$addTo.set(null)" />
      <app-material-version-sheet [material]="$versionFor()" (saved)="$versionFor.set(null); reload()" (dismiss)="$versionFor.set(null)" />
      <app-material-history-sheet [material]="$historyFor()" (dismiss)="$historyFor.set(null)" />
    } @else if (!$error()) {
      <app-list-skeleton class="col-span-full" rows="5" label="Cargando el contenido…" />
    }
  `,
})
export class LearningContentComponent {
  readonly #api = inject(LearningApi);
  readonly #toast = inject(ToastService);
  readonly #confirm = inject(ConfirmService);
  readonly #realtime = inject(RealtimeService);

  readonly $courseId = input.required<string>({ alias: 'courseId' });
  protected readonly $space = signal<Space | null>(null);
  protected readonly $error = signal<string | null>(null);
  protected readonly $busy = signal<string | null>(null);
  protected readonly $companies = signal<readonly AttendanceCompany[]>([]);
  protected readonly $previewCourse = signal<StudyCourse | null>(null);
  protected readonly $reloads = signal(0);
  protected readonly $lessonForm = signal<LessonForm | null>(null);
  protected readonly $materialForm = signal<EditorMaterial | null>(null);
  protected readonly $addTo = signal<EditorLesson | null>(null);
  protected readonly $versionFor = signal<EditorMaterial | null>(null);
  protected readonly $historyFor = signal<EditorMaterial | null>(null);
  protected readonly $title = signal('');
  protected readonly $description = signal('');
  protected readonly $hidden = signal(false);
  protected readonly $downloadable = signal(true);
  protected readonly $lessonId = signal('');
  protected readonly $formError = signal<string | null>(null);
  protected readonly activeLessons = computed(() => (this.$space()?.lessons ?? []).filter((l) => !l.archived));

  constructor() {
    toObservable(this.$courseId)
      .pipe(
        switchMap((id) => this.#load(id)),
        takeUntilDestroyed(),
      )
      .subscribe();
    inject(AttendanceScope)
      .load(PERMISSIONS.LEARNING.MANAGE)
      .subscribe({ next: (scope) => this.$companies.set(scope.companies), error: () => undefined });
    // Otro editor cambió algo: se recarga (sin pisar una hoja abierta, que guarda con su `version`).
    this.#realtime
      .watch({ rooms: () => [this.#realtime.tenantRoom()], types: ['learning.updated'], pollMs: 120_000 })
      .pipe(skip(1), takeUntilDestroyed())
      .subscribe(() => this.reload());
    registerPullToRefresh(() => firstValueFrom(this.#load(this.$courseId()), { defaultValue: null }));
  }

  reload() {
    this.#load(this.$courseId()).subscribe();
    this.$reloads.update((n) => n + 1);
  }

  #load(id: string) {
    return this.#api.space(id).pipe(
      tap((space) => {
        this.$error.set(null);
        this.$space.set(space);
      }),
      catchError((error) => {
        const { code, status, details } = readApiError(error);
        this.$error.set(learningErrorText(code, status, details));
        return EMPTY;
      }),
    );
  }

  /** Para la evaluación: crea el espacio antes de su primera pregunta o ajuste. */
  protected readonly ensureSpace = () => this.#ensureSpace();

  /** El espacio se crea con la primera acción (PUT con `version: 0`). */
  async #ensureSpace(): Promise<Space> {
    const space = this.$space()!;
    if (space.version > 0) return space;
    const created = await firstValueFrom(this.#api.setAudience(space.courseId, space.audience ?? 'OPEN', 0));
    this.$space.set(created);
    return created;
  }

  protected setAudience(assignedOnly: boolean) {
    const space = this.$space();
    if (!space) return;
    this.#run('audience', this.#api.setAudience(space.courseId, assignedOnly ? 'ASSIGNED_ONLY' : 'OPEN', space.version), assignedOnly ? 'Ahora es solo para asignados.' : 'Ahora lo puede estudiar cualquier voluntario activo.');
  }

  protected async publish(publish: boolean) {
    const space = this.$space();
    if (!space) return;
    if (!publish && !(await this.#confirm.ask({ title: 'Volver a borrador', message: 'Los voluntarios dejan de verlo hasta que lo publiques de nuevo. Su avance se guarda.', confirmText: 'Volver a borrador' }))) return;
    this.#run('publish', this.#api.publish(space.courseId, publish), publish ? 'Publicaste el curso. Ya se puede estudiar.' : 'El curso quedó en borrador.');
  }

  protected preview() {
    const space = this.$space();
    if (!space || this.$busy()) return;
    this.$busy.set('preview');
    this.#api
      .preview(space.courseId)
      .pipe(finalize(() => this.$busy.set(null)))
      .subscribe({ next: (course) => this.$previewCourse.set(course), error: (error) => this.#fail(error) });
  }

  // ---------- Lecciones ----------
  protected openLesson(lesson: EditorLesson | null) {
    this.$title.set(lesson?.title ?? '');
    this.$description.set(lesson?.description ?? '');
    this.$hidden.set(lesson?.hidden ?? false);
    this.$formError.set(null);
    this.$lessonForm.set({ lesson });
  }

  protected async saveLesson() {
    const form = this.$lessonForm();
    const title = this.$title().trim();
    if (!form || this.$busy()) return;
    if (!title) return this.$formError.set('Escribe el título.');
    const description = this.$description().trim() || null;
    if (form.lesson) {
      this.#run('lesson', this.#api.updateLesson(form.lesson.id, { version: form.lesson.version, title, description, hidden: this.$hidden() }), 'Guardaste la lección.', () => this.$lessonForm.set(null));
      return;
    }
    this.$busy.set('lesson');
    try {
      const space = await this.#ensureSpace();
      await firstValueFrom(this.#api.addLesson(space.courseId, title, description));
      this.#toast.show(`Agregaste la lección «${title}».`, 'success');
      this.$lessonForm.set(null);
      this.reload();
    } catch (error) {
      this.#fail(error);
    } finally {
      this.$busy.set(null);
    }
  }

  protected async archiveLesson(lesson: EditorLesson) {
    if (!lesson.archived && !(await this.#confirm.ask({ title: 'Archivar lección', message: `«${lesson.title}» y su material dejan de verse. Se puede restaurar.`, confirmText: 'Archivar', destructive: true }))) return;
    this.#run(lesson.id, this.#api.archiveLesson(lesson.id, !lesson.archived), lesson.archived ? 'Restauraste la lección.' : 'Archivaste la lección.');
  }

  protected canMoveDown(lesson: EditorLesson): boolean {
    const active = this.activeLessons();
    return active.indexOf(lesson) < active.length - 1;
  }

  protected moveLesson(lesson: EditorLesson, step: -1 | 1) {
    const space = this.$space();
    if (!space) return;
    const ids = this.activeLessons().map((l) => l.id);
    const i = ids.indexOf(lesson.id);
    if (i + step < 0 || i + step >= ids.length) return;
    [ids[i], ids[i + step]] = [ids[i + step], ids[i]];
    this.#run('order', this.#api.orderLessons(space.courseId, ids, space.version));
  }

  // ---------- Material ----------
  protected openMaterial(material: EditorMaterial) {
    this.$title.set(material.title);
    this.$hidden.set(material.hidden);
    this.$downloadable.set(material.downloadable);
    this.$lessonId.set(material.lessonId);
    this.$formError.set(null);
    this.$materialForm.set(material);
  }

  protected saveMaterial() {
    const material = this.$materialForm();
    const title = this.$title().trim();
    if (!material) return;
    if (!title) return this.$formError.set('Escribe el título.');
    const body = { version: material.version, title, downloadable: this.$downloadable(), hidden: this.$hidden(), ...(this.$lessonId() !== material.lessonId ? { lessonId: this.$lessonId() } : {}) };
    this.#run('material', this.#api.updateMaterial(material.id, body), 'Guardaste el material.', () => this.$materialForm.set(null));
  }

  protected async archiveMaterial(material: EditorMaterial) {
    if (!material.archived && !(await this.#confirm.ask({ title: 'Archivar material', message: `«${material.title}» deja de verse y no cuenta para el avance. Se puede restaurar.`, confirmText: 'Archivar', destructive: true }))) return;
    this.#run(material.id, this.#api.archiveMaterial(material.id, !material.archived), material.archived ? 'Restauraste el material.' : 'Archivaste el material.');
  }

  protected canMoveMaterialDown(lesson: EditorLesson, material: EditorMaterial): boolean {
    const active = lesson.materials.filter((m) => !m.archived);
    return active.indexOf(material) < active.length - 1;
  }

  protected moveMaterial(lesson: EditorLesson, material: EditorMaterial, step: -1 | 1) {
    const ids = lesson.materials.filter((m) => !m.archived).map((m) => m.id);
    const i = ids.indexOf(material.id);
    if (i + step < 0 || i + step >= ids.length) return;
    [ids[i], ids[i + step]] = [ids[i + step], ids[i]];
    this.#run('order', this.#api.orderMaterials(lesson.id, ids, lesson.version));
  }

  #run(key: string, request: Observable<unknown>, success?: string, done?: () => void) {
    if (this.$busy()) return;
    this.$busy.set(key);
    request.pipe(finalize(() => this.$busy.set(null))).subscribe({
      next: () => {
        if (success) this.#toast.show(success, 'success');
        done?.();
        this.reload();
      },
      error: (error) => this.#fail(error),
    });
  }

  #fail(error: unknown) {
    const { code, status, details } = readApiError(error);
    this.#toast.show(learningErrorText(code, status, details), 'error');
    if (code === 'STALE_UPDATE') this.reload();
  }

  protected status = () => SPACE_STATUS[this.$space()!.status];
  protected storagePercent = () => {
    const space = this.$space();
    return space?.maxBytes ? Math.min(100, Math.round((space.usedBytes / space.maxBytes) * 100)) : 0;
  };
  protected icon = materialIcon;
  protected meta = materialMeta;
  protected size = sizeText;
  protected day = (iso: string) => new Date(iso).toLocaleDateString('es-CL', { day: 'numeric', month: 'short', year: 'numeric' });
}
