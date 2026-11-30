import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { concatMap, finalize, Observable, of } from 'rxjs';
import { WhoamiService } from 'src/app/core/services/whoami';
import { readApiError } from 'src/app/core/utils';
import {
  Audience,
  companiesText,
  fillTemplate,
  KIND_LABEL,
  MANDATORY_BY_DEFAULT,
  Meeting,
  MEETING_DRESSES,
  MEETING_KINDS,
  MeetingChannel,
  MeetingDress,
  meetingErrorText,
  MeetingKind,
  MeetingsApi,
  MessageTemplate,
  REMINDER_OPTIONS,
  templateValues,
} from 'src/app/shared/meetings';
import { isoDay } from 'src/app/shared/service-record';
import { ButtonComponent, ChoiceChipComponent, FieldComponent, IconButtonComponent, IconComponent, InputComponent, NoticeComponent, SectionLabelComponent, SelectComponent, ToastService } from 'src/ui';
import { AttendanceScopeInfo } from 'src/app/modules/service-record/data-access';
import { AudiencePanelComponent, SpecialtyOption } from './audience-panel.component';

/**
 * Redactar una citación (mockup `09-Citaciones.jpg`, columnas centro y derecha): tipo, título, fecha, hora, lugar,
 * tenida, tabla, «Obligatoria» y «Pide confirmación»; los destinatarios, los canales y los recordatorios. «Guardar
 * borrador» no avisa a nadie; «Enviar a N personas» congela la lista y avisa. Una plantilla llena los campos y sus
 * variables se reemplazan con lo que se va escribiendo, hasta que se edita el texto a mano.
 */
@Component({
  selector: 'app-meeting-editor',
  imports: [AudiencePanelComponent, ButtonComponent, ChoiceChipComponent, FieldComponent, IconButtonComponent, IconComponent, InputComponent, NoticeComponent, SectionLabelComponent, SelectComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'grid items-start gap-5 @5xl:grid-cols-[3fr_2fr]' },
  template: `
    <form id="meeting-form" class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); save(false)">
      @if (!$meeting() && $templates().length) {
        <app-field label="Usar una plantilla (opcional)" for="meeting-template">
          <select app-select id="meeting-template" [value]="$templateId()" (change)="useTemplate($any($event.target).value)">
            <option value="">Sin plantilla</option>
            @for (template of $templates(); track template.id) {
              <option [value]="template.id">{{ template.name }}</option>
            }
          </select>
        </app-field>
      }

      <app-section-label>Tipo de citación</app-section-label>
      <div class="flex flex-wrap gap-2" role="group" aria-label="Tipo de citación">
        @for (kind of kinds; track kind.value) {
          <button app-choice-chip [selected]="$kind() === kind.value" [disabled]="$sent()" (click)="setKind(kind.value)">{{ kind.label }}</button>
        }
      </div>

      <app-field label="Título" for="meeting-title" [error]="$titleError()">
        <input app-input id="meeting-title" autocomplete="off" maxlength="160" enterkeyhint="next" [value]="$title()" [invalid]="!!$titleError()" (input)="typeTitle($any($event.target).value)" />
      </app-field>

      <div class="grid grid-cols-2 gap-3">
        <app-field label="Fecha" for="meeting-date" [error]="$dateError()">
          <input app-input id="meeting-date" type="date" [min]="today" [value]="$date()" [invalid]="!!$dateError()" (input)="$date.set($any($event.target).value)" />
        </app-field>
        <app-field label="Hora" for="meeting-start">
          <input app-input mono id="meeting-start" type="time" [value]="$start()" (input)="$start.set($any($event.target).value)" />
        </app-field>
        <app-field label="Término (opcional)" for="meeting-end">
          <input app-input mono id="meeting-end" type="time" [value]="$end()" (input)="$end.set($any($event.target).value)" />
        </app-field>
        <app-field label="Lugar" for="meeting-place">
          <input app-input id="meeting-place" autocomplete="off" maxlength="120" [value]="$place()" (input)="$place.set($any($event.target).value)" />
        </app-field>
      </div>

      <app-field label="Marcador que toma la asistencia" for="meeting-station" hint="Quien marque entrada ahí, desde 30 minutos antes, queda presente.">
        <select app-select id="meeting-station" [value]="$stationId()" (change)="$stationId.set($any($event.target).value)">
          <option value="">Sin marcador: solo la lista</option>
          @for (station of $scope()?.stations ?? []; track station.id) {
            <option [value]="station.id">{{ station.name }}</option>
          }
        </select>
      </app-field>

      <app-section-label>Tenida</app-section-label>
      <div class="flex flex-wrap gap-2" role="group" aria-label="Tenida">
        @for (dress of dresses; track dress.value) {
          <button app-choice-chip [selected]="$dress() === dress.value" (click)="$dress.set($dress() === dress.value ? null : dress.value)">{{ dress.label }}</button>
        }
      </div>

      <app-section-label>Tabla o temario</app-section-label>
      @for (point of $agenda(); track $index; let i = $index) {
        <div class="border-border bg-background flex items-center gap-3 rounded-lg border py-1 pr-1 pl-4">
          <span class="text-body text-muted-foreground font-mono">{{ i + 1 }}</span>
          <span class="text-body grow">{{ point }}</span>
          <button app-icon-button type="button" variant="ghost" icon="x" [label]="'Quitar el punto ' + (i + 1)" [attr.aria-label]="'Quitar el punto ' + (i + 1)" (click)="removePoint(i)"></button>
        </div>
      }
      <div class="flex gap-2">
        <input app-input id="meeting-point" class="grow" autocomplete="off" maxlength="200" placeholder="Agregar punto" aria-label="Agregar punto a la tabla" enterkeyhint="enter" [value]="$point()" (input)="$point.set($any($event.target).value)" (keydown.enter)="$event.preventDefault(); addPoint()" />
        <button app-button type="button" variant="tonal" (click)="addPoint()">Agregar</button>
      </div>

      <div class="flex flex-wrap gap-2">
        <button app-choice-chip [selected]="$mandatory()" (click)="$mandatory.set(!$mandatory())">Obligatoria · cuenta para asistencia</button>
        <button app-choice-chip [selected]="$asksConfirmation()" (click)="$asksConfirmation.set(!$asksConfirmation())">Pide confirmación de asistencia</button>
      </div>
    </form>

    <div class="bg-card border-border rounded-card material:border-0 material:shadow-xs flex flex-col gap-3 border p-4">
      <app-audience-panel
        [(audience)]="$audience"
        [companies]="$scope()?.companies ?? []"
        [specialties]="$specialties()"
        [tenantWide]="$scope()?.tenantWide ?? false"
        [startsAt]="$startsAt()"
        [locked]="$sent()"
        (previewed)="$total.set($event?.total ?? null)" />

      <app-section-label>Canales</app-section-label>
      <div class="flex flex-wrap gap-2" role="group" aria-label="Canales">
        <button app-choice-chip selected disabled>App (siempre)</button>
        <button app-choice-chip [selected]="$channels().includes('EMAIL')" (click)="toggleEmail()">Correo</button>
      </div>

      <app-section-label>Recordatorios a quienes no han confirmado</app-section-label>
      <div class="flex flex-wrap gap-2" role="group" aria-label="Recordatorios">
        @for (reminder of reminderOptions; track reminder.value) {
          <button app-choice-chip [selected]="$reminders().includes(reminder.value)" (click)="toggleReminder(reminder.value)">{{ reminder.label }}</button>
        }
      </div>

      @if ($error(); as error) {
        <app-notice variant="warning">{{ error }}</app-notice>
      }
      <div class="border-border flex flex-col-reverse gap-2 border-t pt-3 @md:flex-row @md:justify-end">
        @if ($sent()) {
          <button app-button type="button" variant="outline" (click)="cancelled.emit()">Volver</button>
          <button app-button type="submit" form="meeting-form" [loading]="$saving()">Guardar cambios</button>
        } @else {
          <button app-button type="submit" form="meeting-form" variant="outline" [loading]="$saving() && !$sending()">Guardar borrador</button>
          <button app-button type="button" [loading]="$sending()" (click)="save(true)">
            <app-icon name="send" [size]="20" />
            Enviar a {{ $total() ?? '…' }} {{ $total() === 1 ? 'persona' : 'personas' }}
          </button>
        }
      </div>
      @if ($sent()) {
        <span class="text-caption text-muted-foreground">Si cambias la fecha, la hora o el lugar, les avisamos a todos y vuelven a confirmar.</span>
      }
    </div>
  `,
})
export class MeetingEditorComponent {
  readonly #api = inject(MeetingsApi);
  readonly #toast = inject(ToastService);
  readonly #whoami = inject(WhoamiService);

  /** Sin citación: una nueva. */
  readonly $meeting = input<Meeting | null>(null, { alias: 'meeting' });
  readonly $scope = input<AttendanceScopeInfo | null>(null, { alias: 'scope' });
  readonly $specialties = input<readonly SpecialtyOption[]>([], { alias: 'specialties' });
  readonly $templates = input<readonly MessageTemplate[]>([], { alias: 'templates' });
  readonly saved = output<Meeting>();
  readonly cancelled = output<void>();

  protected readonly kinds = MEETING_KINDS;
  protected readonly dresses = MEETING_DRESSES;
  protected readonly reminderOptions = REMINDER_OPTIONS;
  protected readonly today = isoDay();

  protected readonly $templateId = signal('');
  protected readonly $kind = signal<MeetingKind>('COMPANY_SESSION');
  protected readonly $title = signal('');
  protected readonly $date = signal('');
  protected readonly $start = signal('20:00');
  protected readonly $end = signal('');
  protected readonly $place = signal('');
  protected readonly $stationId = signal('');
  protected readonly $dress = signal<MeetingDress | null>(null);
  protected readonly $agenda = signal<string[]>([]);
  protected readonly $point = signal('');
  protected readonly $mandatory = signal(true);
  protected readonly $asksConfirmation = signal(true);
  protected readonly $audience = signal<Audience>({ scope: 'COMPANIES', companyIds: [], membership: ['ACTIVE'] });
  protected readonly $channels = signal<MeetingChannel[]>(['APP']);
  protected readonly $reminders = signal<number[]>([1440, 120]);
  protected readonly $titleError = signal<string | null>(null);
  protected readonly $dateError = signal<string | null>(null);
  protected readonly $error = signal<string | null>(null);
  protected readonly $saving = signal(false);
  protected readonly $sending = signal(false);
  protected readonly $sent = computed(() => !!this.$meeting() && this.$meeting()!.status !== 'DRAFT');
  /** El texto de la plantilla con sus variables, mientras no se edite a mano. */
  readonly #rawTitle = signal<string | null>(null);
  readonly #rawAgenda = signal<readonly string[] | null>(null);
  #id = crypto.randomUUID();
  /** La citación ya guardada en esta edición (para el `version` y para no crearla dos veces). */
  #current: Meeting | null = null;

  protected readonly $startsAt = computed(() => this.#at(this.$start()));
  protected readonly $total = signal<number | null>(null);

  constructor() {
    effect(() => {
      const meeting = this.$meeting();
      untracked(() => this.#reset(meeting));
    });
    // Las variables de la plantilla se llenan con lo que se va escribiendo.
    effect(() => {
      const values = this.#values();
      const title = this.#rawTitle();
      const agenda = this.#rawAgenda();
      untracked(() => {
        if (title !== null) this.$title.set(fillTemplate(title, values));
        if (agenda !== null) this.$agenda.set(agenda.map((point) => fillTemplate(point, values)));
      });
    });
  }

  readonly #values = computed(() => {
    const scope = this.$scope();
    const audience = this.$audience();
    const numbers = (audience.companyIds ?? []).map((id) => scope?.companies.find((c) => c.id === id)?.number).filter((n): n is number => !!n);
    const whoami = this.#whoami.$whoami();
    return templateValues({
      startsAt: this.$startsAt(),
      endsAt: this.#at(this.$end()),
      place: this.$place(),
      dress: this.$dress(),
      kind: this.$kind(),
      companies: audience.scope === 'COMPANIES' ? companiesText(numbers) : (whoami?.user.tenantName ?? ''),
      tenantName: whoami?.user.tenantName ?? '',
      convoker: whoami?.roles[0]?.name ?? '',
    });
  });

  protected setKind(kind: MeetingKind) {
    this.$kind.set(kind);
    this.$mandatory.set(MANDATORY_BY_DEFAULT.has(kind));
    if (kind === 'DIRECTORY_SESSION' && this.$scope()?.tenantWide) this.$audience.update((a) => ({ ...a, scope: 'DIRECTORY', companyIds: [] }));
  }

  protected typeTitle(value: string) {
    this.#rawTitle.set(null);
    this.$title.set(value);
  }

  protected addPoint() {
    const point = this.$point().trim();
    if (!point) return;
    this.#rawAgenda.set(null);
    this.$agenda.update((agenda) => [...agenda, point]);
    this.$point.set('');
  }

  protected removePoint(index: number) {
    this.#rawAgenda.set(null);
    this.$agenda.update((agenda) => agenda.filter((_, i) => i !== index));
  }

  protected toggleEmail() {
    this.$channels.update((channels) => (channels.includes('EMAIL') ? channels.filter((c) => c !== 'EMAIL') : [...channels, 'EMAIL']));
  }

  protected toggleReminder(minutes: number) {
    this.$reminders.update((list) => (list.includes(minutes) ? list.filter((m) => m !== minutes) : [...list, minutes].sort((a, b) => b - a)));
  }

  useTemplate(id: string) {
    this.$templateId.set(id);
    const template = this.$templates().find((t) => t.id === id);
    if (!template) {
      this.#rawTitle.set(null);
      this.#rawAgenda.set(null);
      return;
    }
    if (template.kind) this.setKind(template.kind);
    if (template.place !== null) this.$place.set(template.place);
    if (template.dress !== null) this.$dress.set(template.dress);
    if (template.mandatory !== null) this.$mandatory.set(template.mandatory);
    if (template.asksConfirmation !== null) this.$asksConfirmation.set(template.asksConfirmation);
    if (template.channels) this.$channels.set(template.channels.includes('APP') ? [...template.channels] : ['APP', ...template.channels]);
    if (template.reminders) this.$reminders.set([...template.reminders]);
    if (template.audience) this.$audience.set({ ...template.audience });
    this.#rawTitle.set(template.title);
    this.#rawAgenda.set(template.agenda.length ? template.agenda : null);
  }

  protected save(send: boolean) {
    const title = this.$title().trim();
    const startsAt = this.$startsAt();
    this.$titleError.set(title ? null : 'Escribe el título.');
    this.$dateError.set(!startsAt ? 'Elige la fecha y la hora.' : send && new Date(startsAt).getTime() <= Date.now() ? 'La fecha ya pasó.' : null);
    if (this.$titleError() || this.$dateError() || this.$saving()) return;
    if (title.includes('{{') || this.$agenda().some((p) => p.includes('{{'))) return this.$error.set('Quedan variables sin llenar ({{ }}). Completa la fecha, el lugar o la tenida, o edita el texto.');
    if (send && !this.$total()) return this.$error.set('No hay destinatarios: elige al menos una compañía o cambia los filtros.');
    const endsAt = this.#at(this.$end());
    const fields = {
      title,
      startsAt: startsAt!,
      endsAt: endsAt && endsAt > startsAt! ? endsAt : null,
      place: this.$place().trim() || null,
      stationId: this.$stationId() || null,
      dress: this.$dress(),
      agenda: this.$agenda(),
      mandatory: this.$mandatory(),
      asksConfirmation: this.$asksConfirmation(),
      channels: this.$channels(),
      reminders: this.$reminders(),
    };
    const current = this.#current;
    const sent = this.$sent();
    const request: Observable<Meeting> = current
      ? this.#api.update(current.id, { ...fields, ...(sent ? {} : { kind: this.$kind(), audience: this.$audience() }), version: current.version })
      : this.#api.create({ id: this.#id, kind: this.$kind(), audience: this.$audience(), ...fields });
    this.$saving.set(true);
    this.$sending.set(send);
    this.$error.set(null);
    request
      .pipe(
        concatMap((meeting) => {
          this.#current = meeting;
          return send ? this.#api.send(meeting.id) : of(meeting);
        }),
        finalize(() => {
          this.$saving.set(false);
          this.$sending.set(false);
        }),
      )
      .subscribe({
        next: (meeting) => {
          this.#current = meeting;
          this.#toast.show(
            send ? `Enviaste «${meeting.title}» a ${meeting.counts.invited} ${meeting.counts.invited === 1 ? 'persona' : 'personas'}.` : sent ? 'Guardaste los cambios.' : 'Guardaste el borrador. Nadie recibió aviso.',
            'success',
          );
          this.saved.emit(meeting);
        },
        error: (error) => {
          const { code, status, details } = readApiError(error);
          this.$error.set(meetingErrorText(code, status, details));
          if (code === 'STALE_UPDATE' && current) this.#api.find(current.id).subscribe((fresh) => (this.#current = fresh));
        },
      });
  }

  /** La hora local del día elegido, en ISO. */
  #at(time: string): string | null {
    if (!this.$date() || !time) return null;
    const [y, m, d] = this.$date().split('-').map(Number);
    const [h, min] = time.split(':').map(Number);
    return new Date(y, m - 1, d, h, min).toISOString();
  }

  #reset(meeting: Meeting | null) {
    this.#current = meeting;
    this.#id = crypto.randomUUID();
    this.#rawTitle.set(null);
    this.#rawAgenda.set(null);
    this.$templateId.set('');
    const clock = (iso: string) => new Date(iso).toTimeString().slice(0, 5);
    const scope = untracked(this.$scope);
    this.$kind.set(meeting?.kind ?? 'COMPANY_SESSION');
    this.$title.set(meeting?.title ?? '');
    this.$date.set(meeting ? isoDay(new Date(meeting.startsAt)) : '');
    this.$start.set(meeting ? clock(meeting.startsAt) : '20:00');
    this.$end.set(meeting?.endsAt ? clock(meeting.endsAt) : '');
    this.$place.set(meeting?.place ?? '');
    this.$stationId.set(meeting?.stationId ?? scope?.stations[0]?.id ?? '');
    this.$dress.set(meeting?.dress ?? null);
    this.$agenda.set([...(meeting?.agenda ?? [])]);
    this.$point.set('');
    this.$mandatory.set(meeting ? meeting.mandatory : MANDATORY_BY_DEFAULT.has('COMPANY_SESSION'));
    this.$asksConfirmation.set(meeting?.asksConfirmation ?? true);
    this.$audience.set(meeting ? { ...meeting.audience } : { scope: 'COMPANIES', companyIds: scope?.companies.length === 1 ? [scope.companies[0].id] : [], membership: ['ACTIVE'] });
    this.$channels.set(meeting ? [...meeting.channels] : ['APP']);
    this.$reminders.set(meeting ? [...meeting.reminders] : [1440, 120]);
    this.$titleError.set(null);
    this.$dateError.set(null);
    this.$error.set(null);
    setTimeout(() => document.getElementById('meeting-title')?.focus());
  }

  protected kindLabel = (kind: MeetingKind) => KIND_LABEL[kind];
}
