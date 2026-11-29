import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { finalize, forkJoin } from 'rxjs';
import { readApiError } from 'src/app/core/utils';
import { ButtonComponent, ChoiceChipComponent, FieldComponent, FormSheetComponent, IconComponent, InputComponent, NoticeComponent, SectionLabelComponent, SelectComponent, ToastService, ToggleComponent } from 'src/ui';
import { GuardPerson, NightGuardSettings, nightGuardErrorText, WEEKDAY_LABELS, WEEKDAY_SHORT } from './night-guard';
import { NightGuardApi } from './night-guard.api';

export type GuardCompany = Readonly<{ id: string; number: number }>;
/** Lunes primero, como se lee la semana; el backend usa 0 = domingo. */
const WEEK = [1, 2, 3, 4, 5, 6, 0] as const;

/**
 * «Guardia nocturna» de un cuartel (T-068 · contrato 42): activarla, hora de inicio, noches, cupos (total, por compañía y
 * por habilitación), la plantilla semanal y los avisos. Al guardar, las noches futuras se ajustan sin pisar lo que una
 * persona ya cambió. La abren Administración › Cuarteles y «Guardias» (quien tiene `night-guard:manage`).
 * Sin `companies`, los mínimos por compañía se conservan como estaban.
 */
@Component({
  selector: 'app-night-guard-settings-sheet',
  imports: [ButtonComponent, ChoiceChipComponent, FieldComponent, FormSheetComponent, IconComponent, InputComponent, NoticeComponent, SectionLabelComponent, SelectComponent, ToggleComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-form-sheet [open]="$open()" title="Guardia nocturna" [description]="$stationName()" [autofocus]="false" (dismiss)="$dismiss.emit()">
      @if ($loadError(); as error) {
        <app-notice variant="warning">{{ error }}</app-notice>
      } @else if ($settings(); as settings) {
        <form id="night-guard-settings-form" class="flex flex-col gap-5" (submit)="$event.preventDefault(); save()">
          <div class="flex items-center gap-3">
            <span class="flex grow flex-col">
              <b class="text-body">Guardia nocturna en este cuartel</b>
              <span class="text-caption text-muted-foreground">Termina en el cambio de guardia del cuerpo ({{ settings.shiftChangeTime }}).</span>
            </span>
            <app-toggle ariaLabel="Guardia nocturna en este cuartel" [checked]="$enabled()" (changed)="$enabled.set($event)" />
          </div>

          @if ($enabled()) {
            <div class="grid grid-cols-2 gap-3">
              <app-field label="Empieza a las" for="guard-start" [error]="$startError()">
                <input app-input mono id="guard-start" type="time" required [value]="$startTime()" (input)="$startTime.set($any($event.target).value)" />
              </app-field>
              <app-field label="Personas por noche" for="guard-total">
                <input app-input mono id="guard-total" type="number" inputmode="numeric" min="1" max="30" required [value]="$total()" (input)="$total.set(+$any($event.target).value)" />
              </app-field>
            </div>

            <fieldset class="flex flex-col gap-2">
              <legend class="text-body mb-2 font-bold">Noches con guardia</legend>
              <div class="flex flex-wrap gap-2">
                @for (day of week; track day) {
                  <button app-choice-chip type="button" [selected]="$weekdays().includes(day)" [attr.aria-pressed]="$weekdays().includes(day)" [attr.aria-label]="weekdayLabels[day]" (click)="toggleDay(day)">
                    {{ weekdayShort[day] }}
                  </button>
                }
              </div>
            </fieldset>

            <fieldset class="flex flex-col gap-3">
              <legend class="text-body mb-1 font-bold">Mínimos (opcional)</legend>
              <div class="grid grid-cols-2 gap-3">
                <app-field label="Maquinistas" for="guard-min-driver">
                  <input app-input mono id="guard-min-driver" type="number" inputmode="numeric" min="0" [value]="$minDriver()" (input)="$minDriver.set(+$any($event.target).value)" />
                </app-field>
                <app-field label="Oficiales" for="guard-min-officer">
                  <input app-input mono id="guard-min-officer" type="number" inputmode="numeric" min="0" [value]="$minOfficer()" (input)="$minOfficer.set(+$any($event.target).value)" />
                </app-field>
                @for (company of $companies(); track company.id) {
                  <app-field [label]="'De la ' + company.number + 'ª'" [for]="'guard-min-' + company.id">
                    <input app-input mono type="number" inputmode="numeric" min="0" [id]="'guard-min-' + company.id" [value]="$byCompany()[company.id] ?? 0" (input)="setCompanyMin(company.id, +$any($event.target).value)" />
                  </app-field>
                }
              </div>
            </fieldset>

            <section class="flex flex-col gap-3" aria-labelledby="guard-template-title">
              <app-section-label id="guard-template-title">Plantilla semanal</app-section-label>
              <p class="text-caption text-muted-foreground">Genera las próximas 4 semanas. Lo que alguien ya cambió en una noche no se pisa.</p>
              @for (day of $activeWeek(); track day) {
                <div class="border-border rounded-tile flex flex-col gap-2 border p-3">
                  <b class="text-body">{{ weekdayLabels[day] }}</b>
                  <ul class="flex flex-wrap gap-2" [attr.aria-label]="'Guardia de los ' + weekdayLabels[day]">
                    @for (id of $template()[day] ?? []; track id) {
                      <li class="bg-muted rounded-field text-body inline-flex items-center gap-1 py-1 pr-1 pl-2.5">
                        {{ nameOf(id) }}
                        <button type="button" class="min-h-touch min-w-touch -my-2 inline-flex items-center justify-center rounded-sm" [attr.aria-label]="'Quitar a ' + nameOf(id) + ' de los ' + weekdayLabels[day]" (click)="removePerson(day, id)">
                          <app-icon name="x" [size]="16" />
                        </button>
                      </li>
                    } @empty {
                      <li class="text-caption text-muted-foreground">Nadie fijo.</li>
                    }
                  </ul>
                  <select app-select [attr.aria-label]="'Agregar a los ' + weekdayLabels[day]" (change)="addPerson(day, $any($event.target).value); $any($event.target).value = ''">
                    <option value="">Agregar voluntario…</option>
                    @for (person of $people(); track person.id) {
                      @if (!($template()[day] ?? []).includes(person.id)) {
                        <option [value]="person.id">{{ person.name }}</option>
                      }
                    }
                  </select>
                </div>
              }
            </section>

            <section class="flex flex-col gap-3" aria-labelledby="guard-notice-title">
              <app-section-label id="guard-notice-title">Avisos</app-section-label>
              <div class="grid grid-cols-2 gap-3">
                <app-field label="Aviso de guardia incompleta" for="guard-notice" hint="Al capitán y al teniente; al inicio, también a la central.">
                  <input app-input mono id="guard-notice" type="time" required [value]="$noticeTime()" (input)="$noticeTime.set($any($event.target).value)" />
                </app-field>
                <app-field label="Soltar sin cobertura hasta (h antes)" for="guard-cutoff">
                  <input app-input mono id="guard-cutoff" type="number" inputmode="numeric" min="0" max="168" [value]="$cutoff()" (input)="$cutoff.set(+$any($event.target).value)" />
                </app-field>
                <app-field label="Pedido sin respuesta, avisar a los (min)" for="guard-unanswered">
                  <input app-input mono id="guard-unanswered" type="number" inputmode="numeric" min="15" max="1440" [value]="$unanswered()" (input)="$unanswered.set(+$any($event.target).value)" />
                </app-field>
              </div>
            </section>
          }
        </form>
      } @else {
        <p class="text-body text-muted-foreground" role="status">Cargando…</p>
      }
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$dismiss.emit()">Cancelar</button>
        <button app-button type="submit" form="night-guard-settings-form" [disabled]="!$settings()" [loading]="$saving()">Guardar</button>
      </ng-container>
    </app-form-sheet>
  `,
})
export class NightGuardSettingsSheetComponent {
  readonly #api = inject(NightGuardApi);
  readonly #toast = inject(ToastService);

  readonly $open = input(false, { alias: 'open' });
  readonly $stationId = input<string | null>(null, { alias: 'stationId' });
  readonly $stationName = input<string>('', { alias: 'stationName' });
  /** Las compañías del cuartel, para los mínimos y la lista de voluntarios. */
  readonly $companies = input<readonly GuardCompany[]>([], { alias: 'companies' });
  readonly $saved = output<NightGuardSettings>({ alias: 'saved' });
  readonly $dismiss = output<void>({ alias: 'dismiss' });

  protected readonly week = WEEK;
  protected readonly weekdayLabels = WEEKDAY_LABELS;
  protected readonly weekdayShort = WEEKDAY_SHORT;

  protected readonly $settings = signal<NightGuardSettings | null>(null);
  protected readonly $people = signal<readonly GuardPerson[]>([]);
  protected readonly $loadError = signal<string | null>(null);
  protected readonly $saving = signal(false);
  protected readonly $startError = signal<string | null>(null);

  protected readonly $enabled = signal(false);
  protected readonly $startTime = signal('22:00');
  protected readonly $weekdays = signal<number[]>([]);
  protected readonly $total = signal(1);
  protected readonly $minDriver = signal(0);
  protected readonly $minOfficer = signal(0);
  protected readonly $byCompany = signal<Record<string, number>>({});
  protected readonly $template = signal<Record<number, string[]>>({});
  protected readonly $noticeTime = signal('18:00');
  protected readonly $cutoff = signal(24);
  protected readonly $unanswered = signal(120);
  protected readonly $activeWeek = computed(() => WEEK.filter((day) => this.$weekdays().includes(day)));

  constructor() {
    effect(() => {
      const open = this.$open();
      const stationId = this.$stationId();
      if (!open || !stationId) return;
      untracked(() => this.#load(stationId));
    });
  }

  #load(stationId: string) {
    this.$settings.set(null);
    this.$loadError.set(null);
    this.$startError.set(null);
    forkJoin({ settings: this.#api.settings(stationId), people: this.#api.people(this.$companies().map((c) => c.id)) }).subscribe({
      next: ({ settings, people }) => {
        this.$people.set(people);
        this.#fill(settings);
      },
      error: (error) => {
        const { code, status } = readApiError(error);
        this.$loadError.set(nightGuardErrorText(code, status));
      },
    });
  }

  #fill(settings: NightGuardSettings) {
    this.$settings.set(settings);
    this.$enabled.set(settings.enabled);
    this.$startTime.set(settings.startTime.slice(0, 5));
    this.$weekdays.set([...settings.weekdays]);
    this.$total.set(settings.quota.total || 1);
    this.$minDriver.set(settings.quota.byQualification.find((q) => q.kind === 'DRIVER')?.min ?? 0);
    this.$minOfficer.set(settings.quota.byQualification.find((q) => q.kind === 'OFFICER')?.min ?? 0);
    this.$byCompany.set(Object.fromEntries(settings.quota.byCompany.map((q) => [q.companyId, q.min])));
    this.$template.set(Object.fromEntries(settings.template.map((day) => [day.weekday, [...day.firefighterIds]])));
    this.$noticeTime.set(settings.noticeTime.slice(0, 5));
    this.$cutoff.set(settings.releaseCutoffHours);
    this.$unanswered.set(settings.coverUnansweredMinutes);
  }

  protected toggleDay(day: number) {
    this.$weekdays.update((days) => (days.includes(day) ? days.filter((d) => d !== day) : [...days, day].sort()));
  }

  protected setCompanyMin(companyId: string, min: number) {
    this.$byCompany.update((all) => ({ ...all, [companyId]: Math.max(0, min || 0) }));
  }

  protected nameOf(id: string): string {
    return this.$people().find((p) => p.id === id)?.name ?? 'Voluntario';
  }

  protected addPerson(day: number, id: string) {
    if (!id) return;
    this.$template.update((all) => ({ ...all, [day]: [...(all[day] ?? []), id] }));
  }

  protected removePerson(day: number, id: string) {
    this.$template.update((all) => ({ ...all, [day]: (all[day] ?? []).filter((p) => p !== id) }));
  }

  protected save() {
    const settings = this.$settings();
    const stationId = this.$stationId();
    if (!settings || !stationId || this.$saving()) return;
    const qualification = [
      ...(this.$minDriver() > 0 ? [{ kind: 'DRIVER' as const, min: this.$minDriver() }] : []),
      ...(this.$minOfficer() > 0 ? [{ kind: 'OFFICER' as const, min: this.$minOfficer() }] : []),
      // Las especialidades se configuran aparte: se conservan como estaban.
      ...settings.quota.byQualification.filter((q) => q.kind === 'SPECIALTY').map((q) => ({ kind: q.kind, min: q.min, ...(q.specialtyId ? { specialtyId: q.specialtyId } : {}) })),
    ];
    const byCompany = Object.entries(this.$byCompany())
      .filter(([, min]) => min > 0)
      .map(([companyId, min]) => ({ companyId, min }));
    this.$saving.set(true);
    this.$startError.set(null);
    this.#api
      .saveSettings(stationId, {
        enabled: this.$enabled(),
        startTime: this.$startTime(),
        weekdays: this.$weekdays(),
        quota: { total: Math.max(1, this.$total() || 1), byCompany, byQualification: qualification },
        template: Object.entries(this.$template())
          .filter(([day]) => this.$weekdays().includes(+day))
          .map(([day, firefighterIds]) => ({ weekday: +day, firefighterIds })),
        noticeTime: this.$noticeTime(),
        releaseCutoffHours: this.$cutoff(),
        coverUnansweredMinutes: this.$unanswered(),
        version: settings.version,
      })
      .pipe(finalize(() => this.$saving.set(false)))
      .subscribe({
        next: (saved) => {
          this.#toast.show(saved.enabled ? 'Guardaste la guardia nocturna. Las próximas noches ya se ajustaron.' : 'La guardia nocturna quedó desactivada en este cuartel.', 'success');
          this.$saved.emit(saved);
        },
        error: (error) => {
          const { code, status } = readApiError(error);
          if (code === 'STALE_UPDATE') this.#load(stationId);
          if (status === 400) this.$startError.set(`Debe ir después del cambio de guardia (${settings.shiftChangeTime}).`);
          this.#toast.show(nightGuardErrorText(code, status), 'error');
        },
      });
  }
}
