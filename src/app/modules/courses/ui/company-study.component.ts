import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { catchError, combineLatest, EMPTY, finalize, of, skip, switchMap, tap } from 'rxjs';
import { RealtimeService } from 'src/app/core/services/realtime';
import { readApiError } from 'src/app/core/utils';
import { saveFile } from 'src/app/modules/dispatch/data-access/fleet.api';
import { AttendanceCompany } from 'src/app/modules/service-record/data-access';
import { CompanyLearning, dueText, LearningApi, learningErrorText, PROGRESS_TAG, ProgressState } from 'src/app/shared/learning';
import {
  ButtonComponent,
  ChipComponent,
  ChoiceChipComponent,
  EmptyStateComponent,
  FieldComponent,
  FormSheetComponent,
  IconComponent,
  InputComponent,
  ListSkeletonComponent,
  NoticeComponent,
  ProgressBarComponent,
  SectionLabelComponent,
  TableCardComponent,
  TableComponent,
  TdComponent,
  ThComponent,
  ToastService,
  ToggleComponent,
  TrComponent,
} from 'src/ui';
import { AssignmentsPanelComponent } from './assignments-panel.component';

type Row = CompanyLearning['rows'][number];

/**
 * «Estudio» en «Cursos» de la compañía (contrato 49, `courses:manage` en su compañía): los cursos publicados con alguien
 * asignado o que lo empezó (asignados, sin empezar, en curso y cumplidos) y, al elegir uno, cada voluntario con su
 * avance, la fecha límite y su última actividad, cuántos vieron cada material, las asignaciones de la compañía con
 * «Recordar» y la planilla.
 */
@Component({
  selector: 'app-company-study',
  imports: [
    AssignmentsPanelComponent,
    ButtonComponent,
    ChipComponent,
    ChoiceChipComponent,
    EmptyStateComponent,
    FieldComponent,
    FormSheetComponent,
    IconComponent,
    InputComponent,
    ListSkeletonComponent,
    NoticeComponent,
    ProgressBarComponent,
    SectionLabelComponent,
    TableCardComponent,
    TableComponent,
    TdComponent,
    ThComponent,
    ToggleComponent,
    TrComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-3.5' },
  template: `
    @if ($error(); as error) {
      <app-notice variant="warning">{{ error }}</app-notice>
    }
    @if ($data(); as data) {
      @if (data.courses.length) {
        <div class="flex flex-wrap items-center gap-2" role="group" aria-label="Curso">
          @for (course of data.courses; track course.courseId) {
            <button app-choice-chip [selected]="$courseId() === course.courseId" (click)="$pick.set(course.courseId)">{{ course.name }} · {{ course.fulfilled }}/{{ course.assigned }}</button>
          }
        </div>
      } @else {
        <app-empty-state icon="book-open" title="Sin cursos en estudio" description="Cuando la compañía tenga un curso asignado o alguien empiece uno, aparece aquí." />
      }

      @if ($course(); as course) {
        <section class="bg-card border-border rounded-card material:border-0 material:shadow-xs grid grid-cols-2 gap-3 border p-4 @2xl:grid-cols-4" [attr.aria-label]="'Resumen de ' + course.name">
          <span class="flex flex-col"><b class="font-display text-card-title font-mono">{{ course.assigned }}</b><span class="text-caption text-muted-foreground">Asignados</span></span>
          <span class="flex flex-col"><b class="font-display text-card-title font-mono">{{ course.notStarted }}</b><span class="text-caption text-muted-foreground">Sin empezar</span></span>
          <span class="flex flex-col"><b class="font-display text-card-title font-mono">{{ course.inProgress }}</b><span class="text-caption text-muted-foreground">En curso</span></span>
          <span class="flex flex-col"><b class="font-display text-card-title font-mono">{{ course.fulfilled }}</b><span class="text-caption text-muted-foreground">Cumplidos</span></span>
          @if ($hasExam()) {
            <span class="flex flex-col"><b class="font-display text-card-title font-mono">{{ course.readyForExam }}</b><span class="text-caption text-muted-foreground">Listos para rendir</span></span>
            <span class="flex flex-col"><b class="font-display text-card-title font-mono">{{ course.passed }}</b><span class="text-caption text-muted-foreground">Aprobados</span></span>
            <span class="flex flex-col"><b class="font-display text-card-title font-mono">{{ course.failed }}</b><span class="text-caption text-muted-foreground">Reprobados</span></span>
          }
          @if (course.dueOn) {
            <span class="text-caption text-muted-foreground col-span-full inline-flex items-center gap-1.5"><app-icon name="calendar-days" [size]="14" />Fecha límite más próxima: {{ due(course.dueOn) }}</span>
          }
        </section>

        <div class="flex flex-wrap items-center gap-3">
          <div class="min-h-touch text-body flex items-center gap-2">
            <app-toggle ariaLabel="Solo pendientes" [checked]="$onlyPending()" (changed)="$onlyPending.set($event)" />
            Solo pendientes
          </div>
          <span class="grow"></span>
          <button app-button type="button" variant="tonal" [loading]="$exporting()" [disabled]="!data.rows.length" (click)="export(course.name)">
            <app-icon name="download" [size]="20" />
            Exportar a planilla
          </button>
        </div>

        @if ($rows().length) {
          <div app-table-card>
            <table app-table>
              <thead>
                <tr>
                  <th app-th>Voluntario</th>
                  <th app-th>Avance</th>
                  @if ($hasExam()) {
                    <th app-th>Evaluación</th>
                  }
                  <th app-th>Fecha límite</th>
                  <th app-th>Última actividad</th>
                </tr>
              </thead>
              <tbody>
                @for (row of $rows(); track row.firefighterId) {
                  <tr app-tr>
                    <td app-td>
                      <span class="flex flex-col">
                        <b>{{ row.name }}</b>
                        @if (row.registryNumber) {
                          <span class="text-caption text-muted-foreground font-mono">{{ row.registryNumber }}</span>
                        }
                      </span>
                    </td>
                    <td app-td>
                      <span class="flex min-w-40 flex-col items-start gap-1">
                        @if (row.fulfilled) {
                          <app-chip variant="success"><app-icon name="circle-check" [size]="14" />Cumplido</app-chip>
                        } @else {
                          <app-chip [variant]="tag(row.progress.state).tone"><app-icon [name]="tag(row.progress.state).icon" [size]="14" />{{ tag(row.progress.state).label }}</app-chip>
                        }
                        <app-progress-bar class="w-full" [value]="row.progress.percent" [label]="row.name + ': ' + row.progress.percent + ' %'" />
                        <span class="text-caption text-muted-foreground">{{ row.progress.materialsSeen }} de {{ row.progress.materials }} materiales · {{ row.progress.percent }} %</span>
                      </span>
                    </td>
                    @if ($hasExam()) {
                      <td app-td>
                        @if (row.exam; as exam) {
                          <span class="flex flex-col items-start gap-0.5">
                            <span class="text-body font-mono">{{ exam.bestPercent === null ? '—' : exam.bestPercent + ' %' }}</span>
                            <span class="text-caption text-muted-foreground">
                              {{ exam.attemptsUsed }} {{ exam.attemptsUsed === 1 ? 'intento' : 'intentos' }}{{ exam.attemptsLeft === null ? '' : exam.attemptsLeft === 0 ? ' · sin intentos' : ' · quedan ' + exam.attemptsLeft }}
                            </span>
                            @if (exam.attemptsLeft === 0 && !row.fulfilled) {
                              <button app-button type="button" variant="text" (click)="openGrant(row)">Dar intentos</button>
                            }
                          </span>
                        } @else {
                          <span class="text-muted-foreground">—</span>
                        }
                      </td>
                    }
                    <td app-td>
                      @if (!row.assigned) {
                        <span class="text-caption text-muted-foreground">No asignado</span>
                      } @else if (row.overdue) {
                        <span class="text-caption text-accent inline-flex items-center gap-1"><app-icon name="triangle-alert" [size]="14" />Venció el {{ due(row.dueOn) }}</span>
                      } @else {
                        <span class="text-caption">{{ row.dueOn ? due(row.dueOn) : 'Sin fecha' }}</span>
                      }
                    </td>
                    <td app-td class="text-caption text-muted-foreground">{{ row.lastActivityAt ? day(row.lastActivityAt) : '—' }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        } @else {
          <app-empty-state icon="circle-check" title="Nada en este filtro" [description]="$onlyPending() ? 'Todos los asignados lo cumplieron.' : 'La compañía no tiene voluntarios activos.'" />
        }

        <div class="grid items-start gap-3.5 @4xl:grid-cols-2">
          <section class="bg-card border-border rounded-card material:border-0 material:shadow-xs flex flex-col gap-1 border p-4" aria-labelledby="study-materials">
            <app-section-label id="study-materials">Quiénes vieron cada material</app-section-label>
            @for (material of data.materials; track material.materialId) {
              <div class="border-border flex items-center gap-3 border-t py-2">
                <span class="flex min-w-0 grow flex-col">
                  <span class="text-body">{{ material.title }}</span>
                  <span class="text-caption text-muted-foreground">{{ material.lessonTitle }}</span>
                </span>
                <span class="text-body font-mono">{{ material.seenBy }} de {{ material.of }}</span>
              </div>
            } @empty {
              <span class="text-caption text-muted-foreground">Sin material visible.</span>
            }
          </section>
          <section class="bg-card border-border rounded-card material:border-0 material:shadow-xs flex flex-col border p-4">
            <app-assignments-panel [courseId]="course.courseId" [published]="true" [companyId]="$companyId()" [companies]="$companies()" (changed)="reload()" />
          </section>
        </div>
      }
    } @else if (!$error()) {
      <app-list-skeleton rows="4" label="Cargando el estudio…" />
    }

    <app-form-sheet [open]="!!$grantFor()" title="Dar intentos" [description]="$grantFor() ? $grantFor()!.name + ' · ' + ($course()?.name ?? '') : null" (dismiss)="$grantFor.set(null)">
      <form id="grant-form" class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); grant()">
        <app-field label="Intentos extra" for="grant-extra" hint="De 1 a 5.">
          <input app-input mono id="grant-extra" type="number" inputmode="numeric" min="1" max="5" enterkeyhint="next" [value]="$extra()" (input)="$extra.set($any($event.target).value)" />
        </app-field>
        <app-field label="Motivo (opcional)" for="grant-reason">
          <input app-input id="grant-reason" autocomplete="off" maxlength="200" enterkeyhint="done" [value]="$reason()" (input)="$reason.set($any($event.target).value)" />
        </app-field>
        @if ($grantError(); as error) {
          <app-notice variant="warning">{{ error }}</app-notice>
        }
      </form>
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$grantFor.set(null)">Volver</button>
        <button app-button type="submit" form="grant-form" [loading]="$granting()">Dar intentos</button>
      </ng-container>
    </app-form-sheet>
  `,
})
export class CompanyStudyComponent {
  readonly #api = inject(LearningApi);
  readonly #toast = inject(ToastService);
  readonly #realtime = inject(RealtimeService);

  readonly $companyId = input.required<string>({ alias: 'companyId' });
  readonly $companies = input<readonly AttendanceCompany[]>([], { alias: 'companies' });

  protected readonly $data = signal<CompanyLearning | null>(null);
  protected readonly $error = signal<string | null>(null);
  /** El curso que eligió la persona; sin elegir, el primero de la lista. */
  protected readonly $pick = signal<string | null>(null);
  protected readonly $courseId = computed(() => this.$data()?.courseId ?? null);
  protected readonly $onlyPending = signal(false);
  protected readonly $exporting = signal(false);
  readonly #reload = signal(0);
  /** Con evaluación activa, las filas traen `exam`. */
  protected readonly $hasExam = computed(() => (this.$data()?.rows ?? []).some((r) => !!r.exam));
  protected readonly $grantFor = signal<Row | null>(null);
  protected readonly $extra = signal('1');
  protected readonly $reason = signal('');
  protected readonly $grantError = signal<string | null>(null);
  protected readonly $granting = signal(false);
  protected readonly $course = computed(() => this.$data()?.courses.find((c) => c.courseId === this.$courseId()) ?? null);
  /** Los atrasados primero, después los asignados pendientes y al final el resto. */
  protected readonly $rows = computed(() => {
    const rows = this.$data()?.rows ?? [];
    const rank = (r: Row) => (r.overdue ? 0 : r.assigned && !r.fulfilled ? 1 : r.fulfilled ? 3 : 2);
    return rows.filter((r) => !this.$onlyPending() || (r.assigned && !r.fulfilled)).sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name, 'es'));
  });

  constructor() {
    combineLatest([toObservable(this.$companyId), toObservable(this.$pick), toObservable(this.#reload)])
      .pipe(
        switchMap(([companyId, pick]) =>
          !companyId
            ? EMPTY
            : this.#api.company(companyId, pick).pipe(
                // Sin curso elegido (o ya no está en la lista): se piden los datos del primero.
                switchMap((data) => (data.courseId || !data.courses.length ? of(data) : this.#api.company(companyId, data.courses[0].courseId))),
                tap((data) => {
                  this.$error.set(null);
                  this.$data.set(data);
                }),
                catchError((error) => {
                  const { code, status, details } = readApiError(error);
                  this.$error.set(learningErrorText(code, status, details));
                  return EMPTY;
                }),
              ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe();
    this.#realtime
      .watch({ rooms: () => [this.#realtime.tenantRoom()], types: ['learning.updated'], pollMs: 120_000 })
      .pipe(skip(1), takeUntilDestroyed())
      .subscribe(() => this.reload());
  }

  reload() {
    this.#reload.update((n) => n + 1);
  }

  protected openGrant(row: Row) {
    this.$extra.set('1');
    this.$reason.set('');
    this.$grantError.set(null);
    this.$grantFor.set(row);
  }

  protected grant() {
    const row = this.$grantFor();
    const courseId = this.$courseId();
    const extra = Number(this.$extra());
    if (!row || !courseId || this.$granting()) return;
    if (!(extra >= 1 && extra <= 5)) return this.$grantError.set('Puedes dar de 1 a 5 intentos.');
    this.$granting.set(true);
    this.#api
      .grantAttempts(courseId, row.firefighterId, extra, this.$reason().trim() || null)
      .pipe(finalize(() => this.$granting.set(false)))
      .subscribe({
        next: (left) => {
          this.#toast.show(`Le diste ${extra} ${extra === 1 ? 'intento' : 'intentos'} a ${row.name}${left === null ? '' : `. Le quedan ${left}`}.`, 'success');
          this.$grantFor.set(null);
          this.reload();
        },
        error: (error) => {
          const { code, status, details } = readApiError(error);
          this.$grantError.set(learningErrorText(code, status, details));
        },
      });
  }

  protected export(name: string) {
    const courseId = this.$courseId();
    if (!courseId) return;
    this.$exporting.set(true);
    this.#api
      .exportCompany(this.$companyId(), courseId, `estudio-${name.toLocaleLowerCase('es').replace(/[^a-z0-9áéíóúñ]+/g, '-')}.csv`)
      .pipe(finalize(() => this.$exporting.set(false)))
      .subscribe({
        next: (file) => saveFile(file),
        error: (error) => {
          const { code, status, details } = readApiError(error);
          this.#toast.show(learningErrorText(code, status, details), 'error');
        },
      });
  }

  protected tag = (state: ProgressState) => PROGRESS_TAG[state];
  protected due = (date: string | null) => dueText(date);
  protected day = (iso: string) => new Date(iso).toLocaleDateString('es-CL', { day: 'numeric', month: 'short' });
}
