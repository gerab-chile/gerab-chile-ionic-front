import { ChangeDetectionStrategy, Component, computed, ElementRef, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { catchError, combineLatest, EMPTY, finalize, skip, switchMap, tap } from 'rxjs';
import { PERMISSIONS } from 'src/app/core/permissions';
import { registerPullToRefresh } from 'src/app/core/services/pull-to-refresh';
import { RealtimeService } from 'src/app/core/services/realtime';
import { WhoamiService } from 'src/app/core/services/whoami';
import { readApiError } from 'src/app/core/utils';
import { saveFile } from 'src/app/modules/dispatch/data-access/fleet.api';
import { AttendanceScope, AttendanceScopeInfo } from 'src/app/modules/service-record/data-access';
import {
  CompanyCourses,
  Course,
  courseErrorText,
  courseName,
  CoursesApi,
  dayText,
  PendingCertification,
  STATUS_TAG,
} from 'src/app/shared/courses';
import { GuardPerson, NightGuardApi } from 'src/app/shared/night-guard';
import { CompanyStudyComponent } from '../../ui/company-study.component';
import { NoteSheetComponent, NoteSheetRequest, printSheet } from 'src/app/shared/service-record';
import {
  ButtonComponent,
  CheckboxComponent,
  ChipComponent,
  ChoiceChipComponent,
  EmptyStateComponent,
  FieldComponent,
  FormSheetComponent,
  HeadingComponent,
  IconComponent,
  InputComponent,
  ListSkeletonComponent,
  NoticeComponent,
  PrintFieldComponent,
  PrintTableComponent,
  PrintTdComponent,
  PrintThComponent,
  PrintTrComponent,
  SegmentedComponent,
  SegmentedOption,
  SelectComponent,
  TableCardComponent,
  TableComponent,
  TdComponent,
  ThComponent,
  ToastService,
  ToggleComponent,
  TplPrintDocumentComponent,
  TrComponent,
} from 'src/ui';

type Tab = 'table' | 'pending' | 'study';

/**
 * «Cursos» de la compañía (T-076 · contrato 48, `courses:manage`): la tabla por voluntario y curso con el estado de cada
 * uno (texto e ícono), «Solo vencidos y por vencer», «Por validar» con el certificado, «Registrar a varios», la planilla
 * y la versión para imprimir. Tocar una fila abre los cursos de ese voluntario.
 */
@Component({
  selector: 'app-company-courses',
  imports: [
    ButtonComponent,
    CompanyStudyComponent,
    CheckboxComponent,
    ChipComponent,
    ChoiceChipComponent,
    EmptyStateComponent,
    FieldComponent,
    FormSheetComponent,
    HeadingComponent,
    IconComponent,
    InputComponent,
    ListSkeletonComponent,
    NoteSheetComponent,
    NoticeComponent,
    PrintFieldComponent,
    PrintTableComponent,
    PrintTdComponent,
    PrintThComponent,
    PrintTrComponent,
    SegmentedComponent,
    SelectComponent,
    TableCardComponent,
    TableComponent,
    TdComponent,
    ThComponent,
    ToggleComponent,
    TplPrintDocumentComponent,
    TrComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-3.5' },
  template: `
    <div class="flex flex-wrap items-end gap-3">
      <div class="flex grow flex-col gap-0.5">
        <h1 app-heading>Cursos</h1>
        @if ($company(); as company) {
          <p class="text-body text-muted-foreground">{{ company.number }}ª Compañía · {{ company.name }}</p>
        }
      </div>
      @if (($scope()?.companies?.length ?? 0) > 1) {
        <app-field label="Compañía" for="courses-company">
          <select app-select id="courses-company" [value]="$companyId()" (change)="$companyId.set($any($event.target).value)">
            @for (company of $scope()!.companies; track company.id) {
              <option [value]="company.id">{{ company.number }}ª Compañía · {{ company.name }}</option>
            }
          </select>
        </app-field>
      }
    </div>

    <app-segmented class="w-full @2xl:w-96" label="Sección" [options]="tabs" [(value)]="$tab" />

    @if ($error(); as error) {
      <app-notice variant="warning">{{ error }}</app-notice>
    }

    @if ($tab() === 'table') {
      <div class="flex flex-wrap items-center gap-3">
        <div class="min-h-touch text-body flex items-center gap-2">
          <app-toggle ariaLabel="Solo vencidos y por vencer" [checked]="$onlyAlerts()" (changed)="$onlyAlerts.set($event)" />
          Solo vencidos y por vencer
        </div>
        <span class="grow"></span>
        <button app-button type="button" (click)="openBatch()">
          <app-icon name="users" [size]="20" />
          Registrar a varios
        </button>
        <button app-button type="button" variant="tonal" [loading]="$exporting()" [disabled]="!$table()?.rows?.length" (click)="export()">
          <app-icon name="download" [size]="20" />
          Exportar a planilla
        </button>
        <button app-button type="button" variant="tonal" [disabled]="!$table()?.rows?.length" (click)="print()">
          <app-icon name="printer" [size]="20" />
          Imprimir
        </button>
      </div>

      @if ($catalog().length) {
        <div class="flex flex-wrap items-center gap-2" role="group" aria-label="Cursos en la tabla">
          <span class="text-caption text-muted-foreground">Cursos en la tabla:</span>
          @for (course of $catalog(); track course.id) {
            <button app-choice-chip [selected]="$columns().includes(course.id)" (click)="toggleColumn(course.id)">{{ course.name }}</button>
          }
        </div>
      }
      @if ($table(); as table) {
        @if (table.rows.length) {
          <div app-table-card>
            <table app-table>
              <thead>
                <tr>
                  <th app-th>Voluntario</th>
                  @for (column of table.columns; track column.courseId) {
                    <th app-th>{{ column.name }}{{ column.required ? ' *' : '' }}</th>
                  }
                  <th app-th class="text-right">Faltan</th>
                </tr>
              </thead>
              <tbody>
                @for (row of table.rows; track row.firefighterId) {
                  <tr app-tr selectable (click)="openPerson(row.firefighterId, row.name)">
                    <td app-td>
                      <span class="flex flex-col">
                        <b>{{ row.name }}</b>
                        @if (row.registryNumber) {
                          <span class="text-caption text-muted-foreground font-mono">{{ row.registryNumber }}</span>
                        }
                      </span>
                    </td>
                    @for (cell of row.cells; track cell.courseId) {
                      <td app-td>
                        @if (cell.status !== 'NOT_REQUIRED') {
                          <span class="flex flex-col items-start gap-0.5">
                            <app-chip [variant]="tag(cell.status).tone"><app-icon [name]="tag(cell.status).icon" [size]="14" />{{ tag(cell.status).label }}</app-chip>
                            @if (cell.validation === 'PENDING') {
                              <span class="text-caption text-info">Por validar</span>
                            } @else if (cell.expiresOn) {
                              <span class="text-caption text-muted-foreground">{{ day(cell.expiresOn) }}</span>
                            }
                          </span>
                        } @else {
                          <span class="text-muted-foreground" aria-label="No se le exige">—</span>
                        }
                      </td>
                    }
                    <td app-td class="text-right font-mono">{{ row.missing || '—' }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
          <p class="text-caption text-muted-foreground">* Requerido. «—»: no se le exige y no lo tiene.</p>
        } @else {
          <app-empty-state icon="graduation-cap" title="Nada en este filtro" [description]="$onlyAlerts() ? 'Nadie tiene cursos vencidos ni por vencer.' : 'La compañía no tiene voluntarios.'" />
        }
      } @else if (!$error()) {
        <app-list-skeleton rows="6" label="Cargando los cursos…" />
      }
    } @else if ($tab() === 'study') {
      @if ($companyId()) {
        <app-company-study [companyId]="$companyId()" [companies]="$scope()?.companies ?? []" />
      }
    } @else {
      @if ($pending(); as pending) {
        <div class="grid gap-3.5 @4xl:grid-cols-2">
          @for (c of pending; track c.id) {
            <article class="bg-card border-border rounded-card material:border-0 material:shadow-xs flex flex-col gap-2 border p-4" [attr.aria-label]="c.firefighter.name">
              <b class="text-body-lg">{{ c.firefighter.name }}</b>
              <span class="text-body">{{ name(c) }}</span>
              <span class="text-caption text-muted-foreground">Aprobado el {{ day(c.passedOn) }}{{ c.certificateNumber ? ' · N° ' + c.certificateNumber : '' }}{{ c.result ? ' · ' + c.result : '' }}</span>
              <div class="flex flex-wrap gap-2">
                @if (c.file) {
                  <button app-button type="button" variant="text" (click)="openFile(c)">
                    <app-icon name="paperclip" [size]="18" />
                    Ver certificado
                  </button>
                } @else {
                  <span class="text-caption text-warning inline-flex items-center gap-1"><app-icon name="circle-alert" [size]="16" />Sin certificado</span>
                }
                <span class="grow"></span>
                <button app-button type="button" variant="success" [loading]="$busy() === c.id" (click)="validate(c)">
                  <app-icon name="check" [size]="18" />
                  Validar
                </button>
                <button app-button type="button" variant="outline" (click)="$rejecting.set(c)">Rechazar</button>
              </div>
            </article>
          } @empty {
            <app-empty-state class="@4xl:col-span-2" icon="circle-check" title="Nada por validar" description="Cuando un voluntario cargue un curso, aparece aquí." />
          }
        </div>
      } @else {
        <app-list-skeleton rows="3" label="Cargando…" />
      }
    }

    <app-note-sheet [request]="$rejectRequest()" [busy]="!!$busy()" (send)="reject($event)" (dismiss)="$rejecting.set(null)" />

    <app-form-sheet [open]="$batchOpen()" title="Registrar a varios" description="Un curso que aprobó un grupo. Queda validado para cada uno." (dismiss)="$batchOpen.set(false)">
      <form id="batch-form" class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); saveBatch()">
        <app-field label="Curso" for="batch-course">
          <select app-select id="batch-course" [value]="$batchCourse()" (change)="$batchCourse.set($any($event.target).value)">
            <option value="">Elegir curso…</option>
            @for (course of $catalog(); track course.id) {
              <option [value]="course.id">{{ course.name }}</option>
            }
          </select>
        </app-field>
        <app-field label="Aprobado el" for="batch-date">
          <input app-input id="batch-date" type="date" [value]="$batchDate()" (input)="$batchDate.set($any($event.target).value)" />
        </app-field>
        <div class="flex items-center gap-2">
          <span class="text-body grow font-bold">{{ $batchPeople().size }} de {{ $people().length }} elegidos</span>
          <button app-button type="button" variant="text" (click)="toggleAll()">{{ $batchPeople().size === $people().length ? 'Ninguno' : 'Todos' }}</button>
        </div>
        <div class="flex max-h-72 flex-col overflow-y-auto">
          @for (person of $people(); track person.id) {
            <app-checkbox [checked]="$batchPeople().has(person.id)" (checkedChange)="togglePerson(person.id, $event)">{{ person.name }}</app-checkbox>
          }
        </div>
        @if ($batchError(); as error) {
          <app-notice variant="warning">{{ error }}</app-notice>
        }
      </form>
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$batchOpen.set(false)">Volver</button>
        <button app-button type="submit" form="batch-form" [loading]="$batchSaving()">Registrar a {{ $batchPeople().size }}</button>
      </ng-container>
    </app-form-sheet>

    <!-- Hoja para imprimir -->
    <div #sheet class="hidden">
      @if ($table(); as table) {
        <app-tpl-print-document
          [tenantName]="$tenantName()"
          [crestUrl]="$crestUrl()"
          [unit]="$company() ? $company()!.number + 'ª Compañía · ' + $company()!.name : null"
          docType="Cursos"
          [code]="$today()"
          [codeMono]="false"
          title="Cursos por voluntario"
          [subtitle]="$onlyAlerts() ? 'Solo vencidos y por vencer' : 'Todos los voluntarios activos'">
          <div printMeta class="grid grid-cols-3 gap-2">
            <app-print-field label="Voluntarios" mono>{{ table.rows.length }}</app-print-field>
            <app-print-field label="Con cursos faltantes" mono>{{ $withMissing() }}</app-print-field>
            <app-print-field label="Cursos en la tabla" mono>{{ table.columns.length }}</app-print-field>
          </div>
          <table app-print-table>
            <thead>
              <tr>
                <th app-print-th>Voluntario</th>
                @for (column of table.columns; track column.courseId) {
                  <th app-print-th>{{ column.name }}{{ column.required ? ' *' : '' }}</th>
                }
                <th app-print-th class="text-right">Faltan</th>
              </tr>
            </thead>
            <tbody>
              @for (row of table.rows; track row.firefighterId) {
                <tr app-print-tr>
                  <td app-print-td class="whitespace-nowrap">{{ row.name }}</td>
                  @for (cell of row.cells; track cell.courseId) {
                    <td app-print-td>
                      @if (cell.status !== 'NOT_REQUIRED') {
                        <span [class.text-qr-accent]="cell.status === 'EXPIRED' || cell.status === 'MISSING'" [class.font-bold]="cell.status === 'EXPIRED' || cell.status === 'MISSING'">{{ tag(cell.status).label }}</span>
                        @if (cell.expiresOn) {
                          <span class="text-print-muted block">{{ day(cell.expiresOn) }}</span>
                        }
                      } @else {
                        —
                      }
                    </td>
                  }
                  <td app-print-td class="text-right font-mono">{{ row.missing || '—' }}</td>
                </tr>
              }
            </tbody>
          </table>
          <p class="text-print-muted text-caption">* Requerido.</p>
        </app-tpl-print-document>
      }
    </div>
  `,
})
export class CompanyCoursesComponent {
  readonly #api = inject(CoursesApi);
  readonly #people = inject(NightGuardApi);
  readonly #toast = inject(ToastService);
  readonly #router = inject(Router);
  readonly #whoami = inject(WhoamiService);
  readonly #realtime = inject(RealtimeService);

  protected readonly tabs: SegmentedOption<Tab>[] = [
    { value: 'table', label: 'Tabla' },
    { value: 'pending', label: 'Por validar' },
    // Contrato 49: avance del estudio de la compañía.
    { value: 'study', label: 'Estudio' },
  ];
  protected readonly $tab = signal<Tab>(((tab) => (tab === 'pending' || tab === 'study' ? tab : 'table'))(inject(ActivatedRoute).snapshot.queryParamMap.get('tab')));
  protected readonly $scope = signal<AttendanceScopeInfo | null>(null);
  protected readonly $companyId = signal('');
  protected readonly $company = computed(() => this.$scope()?.companies.find((c) => c.id === this.$companyId()) ?? null);
  protected readonly $onlyAlerts = signal(false);
  protected readonly $table = signal<CompanyCourses | null>(null);
  protected readonly $pending = signal<readonly PendingCertification[] | null>(null);
  protected readonly $error = signal<string | null>(null);
  protected readonly $busy = signal<string | null>(null);
  protected readonly $exporting = signal(false);
  protected readonly $rejecting = signal<PendingCertification | null>(null);
  protected readonly $rejectRequest = computed<NoteSheetRequest | null>(() => {
    const c = this.$rejecting();
    return c ? { title: 'Rechazar el curso', description: `${c.firefighter.name} · ${courseName(c)}. Le avisamos con el motivo.`, label: 'Motivo', required: true, hint: 'Por ejemplo: el certificado no se lee.', confirm: 'Rechazar', variant: 'destructive' } : null;
  });
  readonly #reload = signal(0);
  protected readonly $tenantName = computed(() => this.#whoami.$whoami()?.user.tenantName ?? '');
  protected readonly $crestUrl = computed(() => this.#whoami.$whoami()?.user.tenantLogoUrl ?? null);
  protected readonly $today = computed(() => new Date().toLocaleDateString('es-CL', { day: 'numeric', month: 'long', year: 'numeric' }));
  protected readonly $withMissing = computed(() => (this.$table()?.rows ?? []).filter((r) => r.missing).length);
  private readonly sheet = viewChild<ElementRef<HTMLElement>>('sheet');

  // Registrar a varios
  protected readonly $batchOpen = signal(false);
  protected readonly $catalog = signal<readonly Course[]>([]);
  /** Los cursos elegidos como columnas (vacío: los requeridos). */
  protected readonly $columns = signal<readonly string[]>([]);
  protected readonly $people = signal<readonly GuardPerson[]>([]);
  protected readonly $batchCourse = signal('');
  protected readonly $batchDate = signal('');
  protected readonly $batchPeople = signal<ReadonlySet<string>>(new Set());
  protected readonly $batchError = signal<string | null>(null);
  protected readonly $batchSaving = signal(false);

  constructor() {
    inject(AttendanceScope)
      .load(PERMISSIONS.COURSES.MANAGE)
      .subscribe({
        next: (scope) => {
          this.$scope.set(scope);
          this.$companyId.set(scope.companies[0]?.id ?? '');
          if (!scope.companies.length) this.$error.set('Tu cargo no valida cursos de ninguna compañía.');
        },
        error: (error) => this.#fail(error),
      });

    this.#api.catalog().subscribe({ next: (list) => this.$catalog.set(list.filter((c) => !c.archived)), error: () => undefined });
    combineLatest([toObservable(this.$companyId), toObservable(this.$onlyAlerts), toObservable(this.$tab), toObservable(this.$columns), toObservable(this.#reload)])
      .pipe(
        switchMap(([companyId, onlyAlerts, tab, columns]) => {
          if (!companyId || tab === 'study') return EMPTY;
          if (tab === 'pending') return this.#api.pending(companyId).pipe(tap((list) => this.$pending.set(list)), catchError((e) => (this.#fail(e), EMPTY)));
          return this.#api.company(companyId, onlyAlerts, columns).pipe(tap((table) => this.$table.set(table)), catchError((e) => (this.#fail(e), EMPTY)));
        }),
        takeUntilDestroyed(),
      )
      .subscribe(() => this.$error.set(null));

    this.#realtime
      .watch({ rooms: () => [this.#realtime.tenantRoom()], types: ['course.updated'], pollMs: 120_000 })
      .pipe(skip(1), takeUntilDestroyed())
      .subscribe(() => this.#reload.update((n) => n + 1));
    registerPullToRefresh(async () => this.#reload.update((n) => n + 1));
  }

  /** Sin elegir, el backend muestra los requeridos; eligiendo, esos cursos. */
  protected toggleColumn(id: string) {
    this.$columns.update((list) => (list.includes(id) ? list.filter((c) => c !== id) : [...list, id]));
  }

  protected openPerson(id: string, name: string) {
    void this.#router.navigate(['/company-courses/firefighters', id], { queryParams: { name } });
  }

  protected validate(c: PendingCertification) {
    this.#review(c, 'VALIDATE', null, `Validaste el curso de ${c.firefighter.name}.`);
  }

  protected reject(reason: string | null) {
    const c = this.$rejecting();
    if (c && reason) this.#review(c, 'REJECT', reason, `Rechazaste el curso de ${c.firefighter.name}. Le avisamos.`);
  }

  #review(c: PendingCertification, decision: 'VALIDATE' | 'REJECT', reason: string | null, success: string) {
    if (this.$busy()) return;
    this.$busy.set(c.id);
    this.#api
      .review(c.id, decision, reason)
      .pipe(finalize(() => this.$busy.set(null)))
      .subscribe({
        next: () => {
          this.#toast.show(success, 'success');
          this.$rejecting.set(null);
          this.#reload.update((n) => n + 1);
        },
        error: (error) => this.#fail(error, true),
      });
  }

  protected async openFile(c: PendingCertification) {
    const url = await this.#api.fileUrl(c).catch(() => null);
    if (url) window.open(url, '_blank', 'noopener');
    else this.#toast.show('No pudimos abrir el certificado.', 'error');
  }

  protected openBatch() {
    this.$batchCourse.set('');
    this.$batchDate.set('');
    this.$batchPeople.set(new Set());
    this.$batchError.set(null);
    this.$batchOpen.set(true);
    this.#people.people([this.$companyId()]).subscribe({ next: (people) => this.$people.set(people), error: () => this.$people.set([]) });
  }

  protected togglePerson(id: string, checked: boolean) {
    this.$batchPeople.update((set) => {
      const next = new Set(set);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  protected toggleAll() {
    this.$batchPeople.set(this.$batchPeople().size === this.$people().length ? new Set() : new Set(this.$people().map((p) => p.id)));
  }

  protected saveBatch() {
    if (!this.$batchCourse() || !this.$batchDate() || !this.$batchPeople().size) return this.$batchError.set('Elige el curso, la fecha y al menos una persona.');
    this.$batchSaving.set(true);
    this.$batchError.set(null);
    this.#api
      .batch(this.$batchCourse(), this.$batchDate(), [...this.$batchPeople()])
      .pipe(finalize(() => this.$batchSaving.set(false)))
      .subscribe({
        next: (result) => {
          const parts = [`Registraste ${result.created.length} ${result.created.length === 1 ? 'curso' : 'cursos'}`];
          if (result.existing.length) parts.push(`${result.existing.length} ya estaban`);
          if (result.skipped.length) parts.push(`${result.skipped.length} no se pudieron (otra compañía o repetido)`);
          this.#toast.show(parts.join(' · ') + '.', result.skipped.length ? 'warning' : 'success');
          this.$batchOpen.set(false);
          this.#reload.update((n) => n + 1);
        },
        error: (error) => {
          const { code, status, details } = readApiError(error);
          this.$batchError.set(courseErrorText(code, status, details));
        },
      });
  }

  protected export() {
    const company = this.$company();
    if (!company) return;
    this.$exporting.set(true);
    this.#api
      .exportCompany(company.id, this.$onlyAlerts(), `cursos-${company.number}.csv`)
      .pipe(finalize(() => this.$exporting.set(false)))
      .subscribe({ next: (file) => saveFile(file), error: (error) => this.#fail(error, true) });
  }

  protected print() {
    printSheet(this.sheet()?.nativeElement.firstElementChild, `Cursos ${this.$company()?.number ?? ''}ª Compañía`, { footer: true, landscape: true });
  }

  #fail(error: unknown, toast = false) {
    const { code, status, details } = readApiError(error);
    const text = courseErrorText(code, status, details);
    if (toast) this.#toast.show(text, 'error');
    else this.$error.set(text);
  }

  protected tag = (status: keyof typeof STATUS_TAG) => STATUS_TAG[status];
  protected day = dayText;
  protected name = courseName;
}
