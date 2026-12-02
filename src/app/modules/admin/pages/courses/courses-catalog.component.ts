import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { catchError, combineLatest, EMPTY, finalize, Observable, switchMap } from 'rxjs';
import { readApiError } from 'src/app/core/utils';
import { SpecialtiesService } from 'src/app/modules/tenant-setup/data-access';
import { CATEGORY_LABEL, Course, COURSE_CATEGORIES, CourseCategory, courseErrorText, CourseInstitution, CourseRequiredFor, CoursesApi, CourseSettings, INSTITUTIONS, REQUIRED_FOR } from 'src/app/shared/courses';
import { COMPANY_ROLES, DIRECTORY_ROLES } from 'src/app/shared/minutes';
import {
  ButtonComponent,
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
  SectionLabelComponent,
  SelectComponent,
  ToastService,
  ToggleComponent,
} from 'src/ui';

/** Cargos que pueden exigir un curso: los de compañía, los generales y el maquinista. */
const ROLE_OPTIONS = [...COMPANY_ROLES, ...DIRECTORY_ROLES, { code: 'DRIVER', label: 'Maquinista' }];

/**
 * Administración › «Cursos» (T-076 · contrato 48, `tenant-settings:manage`): el catálogo del cuerpo (vigencia,
 * categoría, institución, especialidades que habilita y a quién se le exige), archivar y restaurar, y los ajustes de
 * los avisos de vencimiento.
 */
@Component({
  selector: 'app-courses-catalog',
  imports: [
    ButtonComponent,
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
    SectionLabelComponent,
    SelectComponent,
    ToggleComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'grid items-start gap-3.5 @5xl:grid-cols-[2fr_1fr]' },
  template: `
    <div class="col-span-full flex flex-wrap items-center gap-3">
      <h1 app-heading class="grow">Cursos</h1>
      <div class="min-h-touch text-body flex items-center gap-2">
        <app-toggle ariaLabel="Ver archivados" [checked]="$archived()" (changed)="$archived.set($event)" />
        Ver archivados
      </div>
      <button app-button type="button" (click)="open(null)">
        <app-icon name="plus" [size]="20" />
        Nuevo curso
      </button>
    </div>

    <div class="flex flex-col gap-3">
      @if ($list(); as list) {
        @for (course of list; track course.id) {
          <article class="bg-card border-border rounded-card material:border-0 material:shadow-xs flex flex-col gap-1.5 border p-4" [attr.aria-label]="course.name">
            <div class="flex flex-wrap items-start gap-2">
              <div class="flex min-w-0 grow flex-col">
                <b class="text-body">{{ course.name }}{{ course.code ? ' · ' + course.code : '' }}</b>
                <span class="text-caption text-muted-foreground">{{ institution(course) }} · {{ category(course) }} · {{ course.validityMonths ? 'vence a los ' + course.validityMonths + ' meses' : 'no vence' }}</span>
              </div>
              @if (course.archived) {
                <app-chip><app-icon name="archive" [size]="14" />Archivado</app-chip>
              } @else if (course.requiredFor !== 'NONE') {
                <app-chip variant="warning"><app-icon name="flag" [size]="14" />{{ required(course) }}</app-chip>
              }
            </div>
            @if (course.specialties.length) {
              <span class="text-caption">Habilita: {{ specialties(course) }}</span>
            }
            <div class="flex flex-wrap gap-2">
              @if (!course.archived) {
                <button app-button type="button" variant="text" (click)="open(course)">Editar</button>
              }
              <button app-button type="button" variant="text" [loading]="$busy() === course.id" (click)="archive(course)">{{ course.archived ? 'Restaurar' : 'Archivar' }}</button>
            </div>
          </article>
        } @empty {
          <app-empty-state icon="graduation-cap" title="Sin cursos en el catálogo" description="Agrega los cursos que hacen tus voluntarios, con su vigencia." />
        }
      } @else {
        <app-list-skeleton rows="4" label="Cargando el catálogo…" />
      }
    </div>

    <!-- Ajustes -->
    @if ($settings(); as settings) {
      <section class="bg-card border-border rounded-card material:border-0 material:shadow-xs flex flex-col gap-3 border p-4" aria-labelledby="courses-settings">
        <app-section-label id="courses-settings">Avisos de vencimiento</app-section-label>
        <div class="grid grid-cols-2 gap-3">
          <app-field label="«Por vencer» desde" for="courses-expiring" hint="Días antes.">
            <input app-input mono id="courses-expiring" type="number" inputmode="numeric" min="1" max="365" [value]="$expiringDays()" (input)="$expiringDays.set(+$any($event.target).value)" />
          </app-field>
          <app-field label="Recordatorio" for="courses-reminder" hint="Días antes.">
            <input app-input mono id="courses-reminder" type="number" inputmode="numeric" min="1" max="364" [value]="$reminderDays()" (input)="$reminderDays.set(+$any($event.target).value)" />
          </app-field>
        </div>
        <div class="min-h-touch text-body flex items-center gap-2">
          <app-toggle ariaLabel="Avisar a la compañía cuando vence" [checked]="$notifyCompany()" (changed)="$notifyCompany.set($event)" />
          Avisar a la compañía cuando vence
        </div>
        <div class="min-h-touch text-body flex items-center gap-2">
          <app-toggle ariaLabel="Resumen mensual a cada compañía" [checked]="$monthly()" (changed)="$monthly.set($event)" />
          Resumen mensual a cada compañía
        </div>
        <button app-button type="button" variant="tonal" class="self-start" [loading]="$savingSettings()" (click)="saveSettings(settings)">
          <app-icon name="save" [size]="20" />
          Guardar avisos
        </button>
      </section>
    }

    <app-form-sheet [open]="$sheetOpen()" [title]="$editing() ? 'Editar curso' : 'Nuevo curso'" (dismiss)="$sheetOpen.set(false)">
      <form id="course-catalog-form" class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); save()">
        <app-field label="Nombre" for="catalog-name" [error]="$nameError()">
          <input app-input id="catalog-name" autocomplete="off" maxlength="160" enterkeyhint="next" [value]="$name()" [invalid]="!!$nameError()" (input)="$name.set($any($event.target).value)" />
        </app-field>
        <div class="grid gap-3 @md:grid-cols-2">
          <app-field label="Institución" for="catalog-institution">
            <select app-select id="catalog-institution" [value]="$institution()" (change)="$institution.set($any($event.target).value)">
              @for (item of institutions; track item.value) {
                <option [value]="item.value">{{ item.label }}</option>
              }
            </select>
          </app-field>
          @if ($institution() === 'OTHER') {
            <app-field label="Nombre de la institución" for="catalog-institution-name">
              <input app-input id="catalog-institution-name" autocomplete="off" maxlength="120" [value]="$institutionName()" (input)="$institutionName.set($any($event.target).value)" />
            </app-field>
          }
          <app-field label="Código (opcional)" for="catalog-code">
            <input app-input mono id="catalog-code" autocomplete="off" maxlength="40" [value]="$code()" (input)="$code.set($any($event.target).value)" />
          </app-field>
          <app-field label="Categoría" for="catalog-category">
            <select app-select id="catalog-category" [value]="$category()" (change)="$category.set($any($event.target).value)">
              @for (item of categories; track item.value) {
                <option [value]="item.value">{{ item.label }}</option>
              }
            </select>
          </app-field>
          <app-field label="Vigencia en meses" for="catalog-validity" hint="Vacío: no vence.">
            <input app-input mono id="catalog-validity" type="number" inputmode="numeric" min="1" max="240" [value]="$validity()" (input)="$validity.set($any($event.target).value)" />
          </app-field>
        </div>
        @if ($editing() && $validityChanged()) {
          <app-notice variant="info">Al guardar se recalcula el vencimiento de los cursos ya registrados que no tienen una fecha escrita a mano.</app-notice>
        }
        <app-section-label>Habilita las especialidades</app-section-label>
        <div class="flex flex-wrap gap-2" role="group" aria-label="Especialidades">
          @for (specialty of $specialties(); track specialty.id) {
            <button app-choice-chip [selected]="$specialtyIds().includes(specialty.id)" (click)="toggle($specialtyIds, specialty.id)">{{ specialty.name }}</button>
          }
        </div>
        <app-section-label>Se le exige a</app-section-label>
        <div class="flex flex-wrap gap-2" role="group" aria-label="Se le exige a">
          @for (item of requiredOptions; track item.value) {
            <button app-choice-chip [selected]="$requiredFor() === item.value" (click)="$requiredFor.set(item.value)">{{ item.label }}</button>
          }
        </div>
        @if ($requiredFor() === 'ROLES') {
          <div class="flex flex-wrap gap-2" role="group" aria-label="Cargos">
            @for (role of roles; track role.code) {
              <button app-choice-chip [selected]="$roleCodes().includes(role.code)" (click)="toggle($roleCodes, role.code)">{{ role.label }}</button>
            }
          </div>
        }
        <app-field label="Descripción (opcional)" for="catalog-description">
          <input app-input id="catalog-description" autocomplete="off" maxlength="300" enterkeyhint="done" [value]="$description()" (input)="$description.set($any($event.target).value)" />
        </app-field>
        @if ($error(); as error) {
          <app-notice variant="warning">{{ error }}</app-notice>
        }
      </form>
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$sheetOpen.set(false)">Volver</button>
        <button app-button type="submit" form="course-catalog-form" [loading]="$saving()">Guardar curso</button>
      </ng-container>
    </app-form-sheet>
  `,
})
export class CoursesCatalogComponent {
  readonly #api = inject(CoursesApi);
  readonly #toast = inject(ToastService);

  protected readonly institutions = INSTITUTIONS;
  protected readonly categories = COURSE_CATEGORIES;
  protected readonly requiredOptions = REQUIRED_FOR;
  protected readonly roles = ROLE_OPTIONS;
  protected readonly $archived = signal(false);
  protected readonly $list = signal<readonly Course[] | null>(null);
  protected readonly $busy = signal<string | null>(null);
  readonly #reload = signal(0);
  protected readonly $specialties = signal<readonly { id: string; name: string }[]>([]);

  protected readonly $sheetOpen = signal(false);
  protected readonly $editing = signal<Course | null>(null);
  protected readonly $name = signal('');
  protected readonly $institution = signal<CourseInstitution>('ANB');
  protected readonly $institutionName = signal('');
  protected readonly $code = signal('');
  protected readonly $category = signal<CourseCategory>('OPERATIONAL');
  protected readonly $validity = signal('');
  protected readonly $specialtyIds = signal<string[]>([]);
  protected readonly $requiredFor = signal<CourseRequiredFor>('NONE');
  protected readonly $roleCodes = signal<string[]>([]);
  protected readonly $description = signal('');
  protected readonly $nameError = signal<string | null>(null);
  protected readonly $error = signal<string | null>(null);
  protected readonly $saving = signal(false);
  protected readonly $validityChanged = computed(() => (this.$editing()?.validityMonths ?? '') + '' !== this.$validity());

  protected readonly $settings = signal<CourseSettings | null>(null);
  protected readonly $expiringDays = signal(60);
  protected readonly $reminderDays = signal(7);
  protected readonly $notifyCompany = signal(true);
  protected readonly $monthly = signal(true);
  protected readonly $savingSettings = signal(false);

  constructor() {
    combineLatest([toObservable(this.$archived), toObservable(this.#reload)])
      .pipe(
        switchMap(([archived]) =>
          this.#api.catalog(archived).pipe(
            catchError((error) => {
              this.#toastError(error);
              return EMPTY;
            }),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((list) => this.$list.set([...list].sort((a, b) => Number(a.archived) - Number(b.archived) || a.name.localeCompare(b.name))));
    inject(SpecialtiesService)
      .list()
      .subscribe({ next: (list) => this.$specialties.set(list.map((s) => ({ id: s.id, name: s.name }))), error: () => undefined });
    this.#api.settings().subscribe({ next: (settings) => this.#applySettings(settings), error: () => undefined });
  }

  protected open(course: Course | null) {
    this.$editing.set(course);
    this.$name.set(course?.name ?? '');
    this.$institution.set(course?.institution ?? 'ANB');
    this.$institutionName.set(course?.institutionName ?? '');
    this.$code.set(course?.code ?? '');
    this.$category.set(course?.category ?? 'OPERATIONAL');
    this.$validity.set(course?.validityMonths ? String(course.validityMonths) : '');
    this.$specialtyIds.set(course?.specialties.map((s) => s.specialtyId) ?? []);
    this.$requiredFor.set(course?.requiredFor ?? 'NONE');
    this.$roleCodes.set(course?.requiredRoles.map((r) => r.code) ?? []);
    this.$description.set(course?.description ?? '');
    this.$nameError.set(null);
    this.$error.set(null);
    this.$sheetOpen.set(true);
  }

  protected toggle(target: { (): string[]; update(fn: (list: string[]) => string[]): void }, value: string) {
    target.update((list) => (list.includes(value) ? list.filter((v) => v !== value) : [...list, value]));
  }

  protected save() {
    const name = this.$name().trim();
    this.$nameError.set(name ? null : 'Escribe el nombre.');
    if (!name || this.$saving()) return;
    const validity = Number(this.$validity());
    const body = {
      name,
      institution: this.$institution(),
      institutionName: this.$institution() === 'OTHER' ? this.$institutionName().trim() || null : null,
      code: this.$code().trim() || null,
      category: this.$category(),
      validityMonths: validity > 0 ? validity : null,
      specialtyIds: this.$specialtyIds(),
      requiredFor: this.$requiredFor(),
      requiredRoleCodes: this.$requiredFor() === 'ROLES' ? this.$roleCodes() : [],
      description: this.$description().trim() || null,
    };
    const editing = this.$editing();
    const request: Observable<Course> = editing ? this.#api.updateCourse(editing.id, { ...body, version: editing.version }) : this.#api.createCourse(body);
    this.$saving.set(true);
    this.$error.set(null);
    request.pipe(finalize(() => this.$saving.set(false))).subscribe({
      next: (saved) => {
        this.#toast.show(`Guardaste «${saved.name}».`, 'success');
        this.$sheetOpen.set(false);
        this.#reload.update((n) => n + 1);
      },
      error: (error) => {
        const { code, status, details } = readApiError(error);
        this.$error.set(courseErrorText(code, status, details));
      },
    });
  }

  protected archive(course: Course) {
    this.$busy.set(course.id);
    this.#api
      .archive(course.id, !course.archived)
      .pipe(finalize(() => this.$busy.set(null)))
      .subscribe({
        next: () => {
          this.#toast.show(course.archived ? `Restauraste «${course.name}».` : `Archivaste «${course.name}». Los cursos ya registrados se mantienen.`, 'success');
          this.#reload.update((n) => n + 1);
        },
        error: (error) => this.#toastError(error),
      });
  }

  protected saveSettings(settings: CourseSettings) {
    if (this.$reminderDays() >= this.$expiringDays()) return this.#toast.show('El recordatorio va antes del aviso de «por vencer».', 'error');
    this.$savingSettings.set(true);
    this.#api
      .saveSettings({ expiringDays: this.$expiringDays(), reminderDays: this.$reminderDays(), notifyCompanyOnExpired: this.$notifyCompany(), monthlySummary: this.$monthly(), version: settings.version })
      .pipe(finalize(() => this.$savingSettings.set(false)))
      .subscribe({
        next: (saved) => {
          this.#applySettings(saved);
          this.#toast.show('Guardaste los avisos de vencimiento.', 'success');
        },
        error: (error) => {
          this.#toastError(error);
          if (readApiError(error).code === 'STALE_UPDATE') this.#api.settings().subscribe((fresh) => this.#applySettings(fresh));
        },
      });
  }

  #applySettings(settings: CourseSettings) {
    this.$settings.set(settings);
    this.$expiringDays.set(settings.expiringDays);
    this.$reminderDays.set(settings.reminderDays);
    this.$notifyCompany.set(settings.notifyCompanyOnExpired);
    this.$monthly.set(settings.monthlySummary);
  }

  #toastError(error: unknown) {
    const { code, status, details } = readApiError(error);
    this.#toast.show(courseErrorText(code, status, details), 'error');
  }

  protected institution = (course: Course) => (course.institution === 'ANB' ? 'ANB' : course.institution === 'TENANT' ? 'El cuerpo' : (course.institutionName ?? 'Otra institución'));
  protected category = (course: Course) => CATEGORY_LABEL[course.category];
  protected required = (course: Course) => (course.requiredFor === 'ALL_ACTIVE' ? 'Requerido para activos' : `Requerido para ${course.requiredRoles.map((r) => r.name).join(', ')}`);
  protected specialties = (course: Course) => course.specialties.map((s) => s.name).join(', ');
}
