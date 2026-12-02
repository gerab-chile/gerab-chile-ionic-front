import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { catchError, combineLatest, EMPTY, finalize, Observable, switchMap } from 'rxjs';
import { readApiError } from 'src/app/core/utils';
import { AttendanceCompany } from 'src/app/modules/service-record/data-access';
import { Assignment, AssignmentTarget, dueText, LearningApi, learningErrorText } from 'src/app/shared/learning';
import { COMPANY_ROLES, DIRECTORY_ROLES } from 'src/app/shared/minutes';
import { GuardPerson, NightGuardApi } from 'src/app/shared/night-guard';
import { ButtonComponent, ChipComponent, FieldComponent, FormSheetComponent, IconComponent, InputComponent, NoticeComponent, SectionLabelComponent, SegmentedComponent, SegmentedOption, SelectComponent, ToastService } from 'src/ui';

const ROLES = [...COMPANY_ROLES, ...DIRECTORY_ROLES, { code: 'DRIVER', label: 'Maquinista' }];

/**
 * Las asignaciones de un curso (contrato 49): a una compañía, a un cargo (titulares y subrogantes de hoy) o a una
 * persona, con fecha límite; cuántos lo cumplieron, «Recordar» (una vez cada 12 h), cambiar la fecha y cancelar. Con
 * `companyId` (la compañía de quien asigna con `courses:manage`), todo queda dentro de esa compañía.
 */
@Component({
  selector: 'app-assignments-panel',
  imports: [ButtonComponent, ChipComponent, FieldComponent, FormSheetComponent, IconComponent, InputComponent, NoticeComponent, SectionLabelComponent, SegmentedComponent, SelectComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-2' },
  template: `
    <div class="flex items-center gap-2">
      <app-section-label class="grow">Asignaciones</app-section-label>
      <button app-button type="button" variant="tonal" [disabled]="!$published()" (click)="openAssign()">
        <app-icon name="plus" [size]="20" />
        Asignar
      </button>
    </div>
    @if (!$published()) {
      <span class="text-caption text-muted-foreground">Publica el curso para asignarlo.</span>
    }
    @for (assignment of $shown(); track assignment.id) {
      <div class="border-border flex flex-wrap items-center gap-x-3 gap-y-1 border-t pt-2">
        <span class="flex min-w-0 grow basis-52 flex-col">
          <b class="text-body">{{ target(assignment) }}</b>
          <span class="text-caption text-muted-foreground">
            {{ assignment.fulfilled }} de {{ assignment.people }} cumplido{{ assignment.dueOn ? ' · hasta el ' + due(assignment.dueOn) : ' · sin fecha límite' }}{{ assignment.lastRemindedAt ? ' · recordado el ' + day(assignment.lastRemindedAt) : '' }}
          </span>
        </span>
        @if (assignment.cancelled) {
          <app-chip><app-icon name="ban" [size]="14" />Cancelada</app-chip>
        } @else {
          <button app-button type="button" variant="text" [loading]="$busy() === assignment.id + 'r'" [disabled]="assignment.fulfilled >= assignment.people" (click)="remind(assignment)">Recordar</button>
          <button app-button type="button" variant="text" (click)="openDue(assignment)">Fecha</button>
          <button app-button type="button" variant="text" [loading]="$busy() === assignment.id + 'c'" (click)="cancel(assignment)">Cancelar</button>
        }
      </div>
    } @empty {
      <span class="text-body text-muted-foreground">Sin asignaciones: el curso está {{ $openToAll() ? 'abierto a todos los voluntarios activos' : 'solo para asignados' }}.</span>
    }

    <app-form-sheet [open]="$assigning()" title="Asignar el curso" description="Les avisamos. Quien entre después a la compañía o al cargo también queda asignado." (dismiss)="$assigning.set(false)">
      <form id="assign-form" class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); assign()">
        <app-segmented label="A quién" [options]="targets" [(value)]="$target" />
        @if ($target() === 'COMPANY' || ($target() === 'ROLE' && $companies().length)) {
          <app-field [label]="$target() === 'ROLE' ? 'Compañía (opcional para cargos generales)' : 'Compañía'" for="assign-company">
            <select app-select id="assign-company" [value]="$companyChoice()" [disabled]="!!$companyId()" (change)="$companyChoice.set($any($event.target).value)">
              @if ($target() === 'ROLE' && !$companyId()) {
                <option value="">Todo el cuerpo</option>
              }
              @for (company of $companies(); track company.id) {
                <option [value]="company.id">{{ company.number }}ª Compañía</option>
              }
            </select>
          </app-field>
        }
        @if ($target() === 'ROLE') {
          <app-field label="Cargo" for="assign-role">
            <select app-select id="assign-role" [value]="$role()" (change)="$role.set($any($event.target).value)">
              <option value="">Elegir cargo…</option>
              @for (role of roles; track role.code) {
                <option [value]="role.code">{{ role.label }}</option>
              }
            </select>
          </app-field>
        }
        @if ($target() === 'PERSON') {
          <app-field label="Voluntario" for="assign-person">
            <select app-select id="assign-person" [value]="$person()" (change)="$person.set($any($event.target).value)">
              <option value="">Elegir voluntario…</option>
              @for (person of $people(); track person.id) {
                <option [value]="person.id">{{ person.name }}</option>
              }
            </select>
          </app-field>
        }
        <app-field label="Fecha límite (opcional)" for="assign-due">
          <input app-input id="assign-due" type="date" [min]="today" [value]="$due()" (input)="$due.set($any($event.target).value)" />
        </app-field>
        @if ($error(); as error) {
          <app-notice variant="warning">{{ error }}</app-notice>
        }
      </form>
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$assigning.set(false)">Volver</button>
        <button app-button type="submit" form="assign-form" [loading]="!!$busy()">Asignar</button>
      </ng-container>
    </app-form-sheet>

    <app-form-sheet [open]="!!$dueFor()" title="Cambiar la fecha límite" description="Les avisamos de nuevo a quienes no lo han cumplido." (dismiss)="$dueFor.set(null)">
      <form id="due-form" class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); saveDue()">
        <app-field label="Fecha límite" for="assignment-due" hint="Vacía: sin fecha límite.">
          <input app-input id="assignment-due" type="date" [min]="today" [value]="$due()" (input)="$due.set($any($event.target).value)" />
        </app-field>
      </form>
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$dueFor.set(null)">Volver</button>
        <button app-button type="submit" form="due-form" [loading]="!!$busy()">Guardar</button>
      </ng-container>
    </app-form-sheet>
  `,
})
export class AssignmentsPanelComponent {
  readonly #api = inject(LearningApi);
  readonly #peopleApi = inject(NightGuardApi);
  readonly #toast = inject(ToastService);

  readonly $courseId = input.required<string>({ alias: 'courseId' });
  readonly $published = input(false, { alias: 'published' });
  readonly $openToAll = input(true, { alias: 'openToAll' });
  readonly $companies = input<readonly AttendanceCompany[]>([], { alias: 'companies' });
  /** Con alcance de compañía: solo esa compañía. */
  readonly $companyId = input<string | null>(null, { alias: 'companyId' });
  readonly $refresh = input(0, { alias: 'refresh' });
  readonly changed = output<void>();

  protected readonly roles = ROLES;
  protected readonly today = new Date().toISOString().slice(0, 10);
  protected readonly targets: SegmentedOption<AssignmentTarget>[] = [
    { value: 'COMPANY', label: 'Compañía' },
    { value: 'ROLE', label: 'Cargo' },
    { value: 'PERSON', label: 'Persona' },
  ];
  readonly #list = signal<readonly Assignment[]>([]);
  /** Con alcance de compañía, solo las de su compañía; las canceladas al final. */
  protected readonly $shown = computed(() => {
    const company = this.$companyId();
    return [...this.#list()]
      .filter((a) => !company || a.company?.id === company || (a.target === 'PERSON' && !a.company))
      .sort((a, b) => Number(a.cancelled) - Number(b.cancelled));
  });
  protected readonly $busy = signal<string | null>(null);
  protected readonly $assigning = signal(false);
  protected readonly $target = signal<AssignmentTarget>('COMPANY');
  protected readonly $companyChoice = signal('');
  protected readonly $role = signal('');
  protected readonly $person = signal('');
  protected readonly $due = signal('');
  protected readonly $error = signal<string | null>(null);
  protected readonly $people = signal<readonly GuardPerson[]>([]);
  protected readonly $dueFor = signal<Assignment | null>(null);
  readonly #reload = signal(0);

  constructor() {
    combineLatest([toObservable(this.$courseId), toObservable(this.$refresh), toObservable(this.#reload)])
      .pipe(
        switchMap(([courseId]) => this.#api.assignments(courseId).pipe(catchError(() => EMPTY))),
        takeUntilDestroyed(),
      )
      .subscribe((list) => this.#list.set(list));
  }

  protected openAssign() {
    this.$target.set('COMPANY');
    this.$companyChoice.set(this.$companyId() ?? this.$companies()[0]?.id ?? '');
    this.$role.set('');
    this.$person.set('');
    this.$due.set('');
    this.$error.set(null);
    this.$assigning.set(true);
    this.#peopleApi.people(this.$companyId() ? [this.$companyId()!] : []).subscribe({ next: (people) => this.$people.set(people), error: () => this.$people.set([]) });
  }

  protected assign() {
    const target = this.$target();
    const companyId = this.$companyId() ?? (this.$companyChoice() || null);
    if (target === 'COMPANY' && !companyId) return this.$error.set('Elige la compañía.');
    if (target === 'ROLE' && !this.$role()) return this.$error.set('Elige el cargo.');
    if (target === 'PERSON' && !this.$person()) return this.$error.set('Elige el voluntario.');
    const body = {
      target,
      ...(target !== 'PERSON' && companyId ? { companyId } : {}),
      ...(target === 'ROLE' ? { roleCode: this.$role() } : {}),
      ...(target === 'PERSON' ? { firefighterId: this.$person() } : {}),
      dueOn: this.$due() || null,
    };
    this.#run('assign', this.#api.assign(this.$courseId(), body), 'Asignaste el curso. Les avisamos.', () => this.$assigning.set(false));
  }

  protected openDue(assignment: Assignment) {
    this.$due.set(assignment.dueOn ?? '');
    this.$dueFor.set(assignment);
  }

  protected saveDue() {
    const assignment = this.$dueFor();
    if (assignment) this.#run('due', this.#api.setDue(assignment.id, this.$due() || null, assignment.version), 'Cambiaste la fecha límite.', () => this.$dueFor.set(null));
  }

  protected remind(assignment: Assignment) {
    if (this.$busy()) return;
    this.$busy.set(assignment.id + 'r');
    this.#api
      .remind(assignment.id)
      .pipe(finalize(() => this.$busy.set(null)))
      .subscribe({
        next: (sent) => {
          this.#toast.show(sent ? `Recordamos a ${sent} ${sent === 1 ? 'persona' : 'personas'}.` : 'Nadie pendiente: todos lo cumplieron.', 'success');
          this.#reload.update((n) => n + 1);
        },
        error: (error) => this.#fail(error),
      });
  }

  protected cancel(assignment: Assignment) {
    this.#run(assignment.id + 'c', this.#api.cancelAssignment(assignment.id), 'Cancelaste la asignación.');
  }

  #run(key: string, request: Observable<unknown>, success: string, done?: () => void) {
    if (this.$busy()) return;
    this.$busy.set(key);
    this.$error.set(null);
    request.pipe(finalize(() => this.$busy.set(null))).subscribe({
      next: () => {
        this.#toast.show(success, 'success');
        done?.();
        this.#reload.update((n) => n + 1);
        this.changed.emit();
      },
      error: (error) => {
        if (this.$assigning()) {
          const { code, status, details } = readApiError(error);
          this.$error.set(learningErrorText(code, status, details));
        } else this.#fail(error);
      },
    });
  }

  #fail(error: unknown) {
    const { code, status, details } = readApiError(error);
    this.#toast.show(learningErrorText(code, status, details), 'error');
  }

  protected target(assignment: Assignment): string {
    if (assignment.target === 'COMPANY') return assignment.company?.name ?? 'Compañía';
    if (assignment.target === 'ROLE') return `${assignment.role?.name ?? 'Cargo'}${assignment.company ? ' · ' + assignment.company.name : ''}`;
    return assignment.firefighter?.name ?? 'Persona';
  }
  protected due = dueText;
  protected day = (iso: string) => new Date(iso).toLocaleDateString('es-CL', { day: 'numeric', month: 'short' });
}
