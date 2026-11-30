import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { catchError, combineLatest, EMPTY, finalize, switchMap } from 'rxjs';
import { readApiError } from 'src/app/core/utils';
import {
  KIND_LABEL,
  MANDATORY_BY_DEFAULT,
  MEETING_DRESSES,
  MEETING_KINDS,
  MeetingDress,
  meetingErrorText,
  MeetingKind,
  MeetingsApi,
  MessageTemplate,
  REMINDER_OPTIONS,
  TemplatePurpose,
  TemplateVariable,
} from 'src/app/shared/meetings';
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
  SegmentedComponent,
  SegmentedOption,
  SelectComponent,
  ToastService,
  ToggleComponent,
} from 'src/ui';
import { AttendanceScopeInfo } from 'src/app/modules/service-record/data-access';

type Field = 'title' | 'agenda' | 'body';

/**
 * Plantillas del cuerpo (contrato 45): «Citación a sesión ordinaria», «Suspensión de academia»… con variables como
 * `{{fecha}}` que se llenan al usarlas. Se insertan con un toque en el campo donde está el cursor. Se archivan, nunca se
 * borran. Con alcance de compañía, la plantilla es de una de sus compañías.
 */
@Component({
  selector: 'app-templates-tab',
  imports: [ButtonComponent, ChipComponent, ChoiceChipComponent, EmptyStateComponent, FieldComponent, FormSheetComponent, IconComponent, InputComponent, ListSkeletonComponent, NoticeComponent, SegmentedComponent, SelectComponent, ToggleComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-3.5' },
  template: `
    <div class="flex flex-wrap items-center gap-3">
      <button app-button type="button" (click)="open(null)">
        <app-icon name="plus" [size]="20" />
        Nueva plantilla
      </button>
      <span class="grow"></span>
      <div class="min-h-touch text-body flex items-center gap-2">
        <app-toggle ariaLabel="Ver archivadas" [checked]="$archived()" (changed)="$archived.set($event)" />
        Ver archivadas
      </div>
    </div>

    @if ($list(); as list) {
      <div class="grid gap-3.5 @4xl:grid-cols-2">
        @for (template of list; track template.id) {
          <article class="bg-card border-border rounded-card material:border-0 material:shadow-xs flex flex-col gap-2 border p-4" [attr.aria-label]="template.name">
            <div class="flex items-start gap-2">
              <app-icon [name]="template.purpose === 'MEETING' ? 'calendar-days' : 'megaphone'" [size]="20" class="text-muted-foreground mt-0.5" />
              <div class="flex min-w-0 grow flex-col">
                <b class="text-body">{{ template.name }}</b>
                <span class="text-caption text-muted-foreground">{{ purposeLabel(template) }}{{ template.kind ? ' · ' + kindLabel(template.kind) : '' }} · {{ owner(template) }}</span>
                <span class="text-caption font-mono">{{ template.title }}</span>
              </div>
              @if (template.archived) {
                <app-chip><app-icon name="archive" [size]="14" />Archivada</app-chip>
              }
            </div>
            <div class="flex flex-wrap gap-2">
              @if (!template.archived) {
                @if (template.purpose === 'MEETING') {
                  <button app-button type="button" variant="tonal" (click)="use.emit(template)">Usar</button>
                }
                <button app-button type="button" variant="text" (click)="open(template)">Editar</button>
              }
              <button app-button type="button" variant="text" [loading]="$busy() === template.id" (click)="archive(template)">{{ template.archived ? 'Restaurar' : 'Archivar' }}</button>
            </div>
          </article>
        } @empty {
          <app-empty-state class="@4xl:col-span-2" icon="file-text" title="Sin plantillas" description="Guarda las citaciones y comunicados que se repiten, con variables como {{ '{{' }}fecha{{ '}}' }}." />
        }
      </div>
    } @else {
      <app-list-skeleton rows="3" label="Cargando las plantillas…" />
    }

    <app-form-sheet [open]="$sheetOpen()" [title]="$editing() ? 'Editar plantilla' : 'Nueva plantilla'" description="Las variables se llenan al usar la plantilla." (dismiss)="$sheetOpen.set(false)">
      <form id="template-form" class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); save()">
        <app-field label="Nombre" for="template-name" [error]="$nameError()">
          <input app-input id="template-name" autocomplete="off" maxlength="80" enterkeyhint="next" [value]="$name()" [invalid]="!!$nameError()" (input)="$name.set($any($event.target).value)" />
        </app-field>
        @if (!$editing()) {
          <app-segmented label="Para" [options]="purposes" [value]="$purpose()" (valueChange)="setPurpose($event)" />
        }
        <app-field label="De" for="template-company">
          <select app-select id="template-company" [value]="$companyId()" (change)="$companyId.set($any($event.target).value)">
            @if ($scope()?.tenantWide) {
              <option value="">Todo el cuerpo</option>
            }
            @for (company of $scope()?.companies ?? []; track company.id) {
              <option [value]="company.id">{{ company.number }}ª Compañía</option>
            }
          </select>
        </app-field>
        @if ($purpose() === 'MEETING') {
          <div class="flex flex-wrap gap-2" role="group" aria-label="Tipo de citación">
            @for (kind of kinds; track kind.value) {
              <button app-choice-chip [selected]="$kind() === kind.value" (click)="setKind(kind.value)">{{ kind.label }}</button>
            }
          </div>
        }

        <div class="flex flex-col gap-1.5">
          <span class="text-caption text-muted-foreground">Variables: toca una para ponerla donde está el cursor.</span>
          <div class="flex flex-wrap gap-1.5">
            @for (variable of $variables(); track variable.key) {
              <button type="button" class="bg-muted text-caption min-h-9 rounded-full px-3 font-mono" [title]="variable.description + ' · ' + variable.example" (mousedown)="$event.preventDefault()" (click)="insert(variable)">{{ braces(variable.key) }}</button>
            }
          </div>
        </div>

        <app-field label="Título" for="template-title" [error]="$titleError()">
          <input app-input id="template-title" autocomplete="off" maxlength="160" [value]="$title()" [invalid]="!!$titleError()" (focus)="$focus.set('title')" (input)="$title.set($any($event.target).value)" />
        </app-field>
        @if ($purpose() === 'MEETING') {
          <app-field label="Tabla (un punto por línea, opcional)" for="template-agenda">
            <textarea app-input id="template-agenda" rows="4" [value]="$agenda()" (focus)="$focus.set('agenda')" (input)="$agenda.set($any($event.target).value)"></textarea>
          </app-field>
          <div class="grid grid-cols-2 gap-3">
            <app-field label="Lugar (opcional)" for="template-place">
              <input app-input id="template-place" autocomplete="off" maxlength="120" [value]="$place()" (input)="$place.set($any($event.target).value)" />
            </app-field>
            <app-field label="Tenida" for="template-dress">
              <select app-select id="template-dress" [value]="$dress()" (change)="$dress.set($any($event.target).value)">
                <option value="">Sin tenida</option>
                @for (dress of dresses; track dress.value) {
                  <option [value]="dress.value">{{ dress.label }}</option>
                }
              </select>
            </app-field>
          </div>
          <div class="flex flex-wrap gap-2">
            <button app-choice-chip [selected]="$mandatory()" (click)="$mandatory.set(!$mandatory())">Obligatoria</button>
            <button app-choice-chip [selected]="$asksConfirmation()" (click)="$asksConfirmation.set(!$asksConfirmation())">Pide confirmación</button>
            @for (reminder of reminderOptions; track reminder.value) {
              <button app-choice-chip [selected]="$reminders().includes(reminder.value)" (click)="toggleReminder(reminder.value)">{{ reminder.label }}</button>
            }
          </div>
        } @else {
          <app-field label="Mensaje" for="template-body" [error]="$bodyError()">
            <textarea app-input id="template-body" rows="6" [value]="$body()" [invalid]="!!$bodyError()" (focus)="$focus.set('body')" (input)="$body.set($any($event.target).value)"></textarea>
          </app-field>
        }
        <button app-choice-chip [selected]="$email()" (click)="$email.set(!$email())">También por correo</button>
        @if ($error(); as error) {
          <app-notice variant="warning">{{ error }}</app-notice>
        }
      </form>
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$sheetOpen.set(false)">Volver</button>
        <button app-button type="submit" form="template-form" [loading]="$saving()">Guardar plantilla</button>
      </ng-container>
    </app-form-sheet>
  `,
})
export class TemplatesTabComponent {
  readonly #api = inject(MeetingsApi);
  readonly #toast = inject(ToastService);

  readonly $scope = input<AttendanceScopeInfo | null>(null, { alias: 'scope' });
  readonly $refresh = input(0, { alias: 'refresh' });
  /** «Usar»: abre una citación nueva con la plantilla. */
  readonly use = output<MessageTemplate>();
  /** Cambió la lista: el editor vuelve a pedir las plantillas. */
  readonly changed = output<void>();

  protected readonly kinds = MEETING_KINDS;
  protected readonly dresses = MEETING_DRESSES;
  protected readonly reminderOptions = REMINDER_OPTIONS;
  protected readonly purposes: SegmentedOption<TemplatePurpose>[] = [
    { value: 'MEETING', label: 'Citación' },
    { value: 'NOTICE', label: 'Comunicado' },
  ];
  protected readonly $archived = signal(false);
  protected readonly $list = signal<readonly MessageTemplate[] | null>(null);
  protected readonly $busy = signal<string | null>(null);
  readonly #reload = signal(0);
  readonly #variables = signal<Record<TemplatePurpose, readonly TemplateVariable[]>>({ MEETING: [], NOTICE: [] });

  protected readonly $sheetOpen = signal(false);
  protected readonly $editing = signal<MessageTemplate | null>(null);
  protected readonly $name = signal('');
  protected readonly $purpose = signal<TemplatePurpose>('MEETING');
  protected readonly $companyId = signal('');
  protected readonly $kind = signal<MeetingKind>('COMPANY_SESSION');
  protected readonly $title = signal('');
  protected readonly $agenda = signal('');
  protected readonly $body = signal('');
  protected readonly $place = signal('');
  protected readonly $dress = signal<MeetingDress | ''>('');
  protected readonly $mandatory = signal(true);
  protected readonly $asksConfirmation = signal(true);
  protected readonly $reminders = signal<number[]>([1440, 120]);
  protected readonly $email = signal(false);
  protected readonly $focus = signal<Field>('title');
  protected readonly $nameError = signal<string | null>(null);
  protected readonly $titleError = signal<string | null>(null);
  protected readonly $bodyError = signal<string | null>(null);
  protected readonly $error = signal<string | null>(null);
  protected readonly $saving = signal(false);
  protected readonly $variables = computed(() => this.#variables()[this.$purpose()]);
  #id = crypto.randomUUID();

  constructor() {
    combineLatest([toObservable(this.$archived), toObservable(this.$refresh), toObservable(this.#reload)])
      .pipe(
        switchMap(([archived]) => this.#api.templates(undefined, archived).pipe(catchError(() => EMPTY))),
        takeUntilDestroyed(),
      )
      .subscribe((list) => this.$list.set([...list].sort((a, b) => Number(a.archived) - Number(b.archived) || a.name.localeCompare(b.name))));
    for (const purpose of ['MEETING', 'NOTICE'] as const) {
      this.#api.variables(purpose).subscribe({ next: (list) => this.#variables.update((all) => ({ ...all, [purpose]: list })), error: () => undefined });
    }
  }

  protected open(template: MessageTemplate | null) {
    const scope = this.$scope();
    this.#id = crypto.randomUUID();
    this.$editing.set(template);
    this.$name.set(template?.name ?? '');
    this.$purpose.set(template?.purpose ?? 'MEETING');
    this.$companyId.set(template ? (template.companyId ?? '') : scope?.tenantWide ? '' : (scope?.companies[0]?.id ?? ''));
    this.$kind.set(template?.kind ?? 'COMPANY_SESSION');
    this.$title.set(template?.title ?? '');
    this.$agenda.set((template?.agenda ?? []).join('\n'));
    this.$body.set(template?.body ?? '');
    this.$place.set(template?.place ?? '');
    this.$dress.set(template?.dress ?? '');
    this.$mandatory.set(template?.mandatory ?? MANDATORY_BY_DEFAULT.has(template?.kind ?? 'COMPANY_SESSION'));
    this.$asksConfirmation.set(template?.asksConfirmation ?? true);
    this.$reminders.set([...(template?.reminders ?? [1440, 120])]);
    this.$email.set(template?.channels?.includes('EMAIL') ?? false);
    this.$focus.set('title');
    this.$nameError.set(null);
    this.$titleError.set(null);
    this.$bodyError.set(null);
    this.$error.set(null);
    this.$sheetOpen.set(true);
  }

  protected setPurpose(purpose: TemplatePurpose) {
    this.$purpose.set(purpose);
    this.$focus.set('title');
  }

  protected setKind(kind: MeetingKind) {
    this.$kind.set(kind);
    this.$mandatory.set(MANDATORY_BY_DEFAULT.has(kind));
  }

  protected toggleReminder(minutes: number) {
    this.$reminders.update((list) => (list.includes(minutes) ? list.filter((m) => m !== minutes) : [...list, minutes].sort((a, b) => b - a)));
  }

  /** Pone `{{variable}}` donde está el cursor del último campo de texto tocado. */
  protected insert(variable: TemplateVariable) {
    const field = this.$focus();
    const element = document.getElementById(`template-${field}`) as HTMLInputElement | HTMLTextAreaElement | null;
    const token = this.braces(variable.key);
    const target = { title: this.$title, agenda: this.$agenda, body: this.$body }[field];
    const value = target();
    const start = element?.selectionStart ?? value.length;
    const end = element?.selectionEnd ?? value.length;
    target.set(value.slice(0, start) + token + value.slice(end));
    setTimeout(() => {
      element?.focus();
      element?.setSelectionRange(start + token.length, start + token.length);
    });
  }

  protected save() {
    const name = this.$name().trim();
    const title = this.$title().trim();
    const meeting = this.$purpose() === 'MEETING';
    this.$nameError.set(name ? null : 'Escribe el nombre.');
    this.$titleError.set(title ? null : 'Escribe el título.');
    this.$bodyError.set(meeting || this.$body().trim() ? null : 'Escribe el mensaje.');
    if (this.$nameError() || this.$titleError() || this.$bodyError() || this.$saving()) return;
    const fields = {
      name,
      title,
      companyId: this.$companyId() || null,
      channels: this.$email() ? (['APP', 'EMAIL'] as const) : (['APP'] as const),
      ...(meeting
        ? {
            kind: this.$kind(),
            agenda: this.$agenda().split('\n').map((p) => p.trim()).filter(Boolean),
            place: this.$place().trim() || null,
            dress: this.$dress() || null,
            mandatory: this.$mandatory(),
            asksConfirmation: this.$asksConfirmation(),
            reminders: this.$reminders(),
          }
        : { body: this.$body().trim() }),
    };
    const editing = this.$editing();
    const request = editing
      ? this.#api.updateTemplate(editing.id, { ...fields, channels: [...fields.channels], version: editing.version })
      : this.#api.createTemplate({ id: this.#id, purpose: this.$purpose(), ...fields, channels: [...fields.channels] });
    this.$saving.set(true);
    this.$error.set(null);
    request.pipe(finalize(() => this.$saving.set(false))).subscribe({
      next: (saved) => {
        this.#toast.show(`Guardaste la plantilla «${saved.name}».`, 'success');
        this.$sheetOpen.set(false);
        this.#reload.update((n) => n + 1);
        this.changed.emit();
      },
      error: (error) => {
        const { code, status, details } = readApiError(error);
        this.$error.set(meetingErrorText(code, status, details));
      },
    });
  }

  protected archive(template: MessageTemplate) {
    this.$busy.set(template.id);
    this.#api
      .archiveTemplate(template.id, !template.archived)
      .pipe(finalize(() => this.$busy.set(null)))
      .subscribe({
        next: () => {
          this.#toast.show(template.archived ? `Restauraste «${template.name}».` : `Archivaste «${template.name}». Puedes restaurarla.`, 'success');
          this.#reload.update((n) => n + 1);
          this.changed.emit();
        },
        error: (error) => {
          const { code, status, details } = readApiError(error);
          this.#toast.show(meetingErrorText(code, status, details), 'error');
        },
      });
  }

  protected braces = (key: string) => `{{${key}}}`;
  protected kindLabel = (kind: MeetingKind) => KIND_LABEL[kind];
  protected purposeLabel = (template: MessageTemplate) => (template.purpose === 'MEETING' ? 'Citación' : 'Comunicado');
  protected owner(template: MessageTemplate): string {
    if (!template.companyId) return 'todo el cuerpo';
    const company = this.$scope()?.companies.find((c) => c.id === template.companyId);
    return company ? `${company.number}ª Compañía` : 'otra compañía';
  }
}
