import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { catchError, EMPTY, finalize, switchMap, tap } from 'rxjs';
import { AwardRequestDto } from 'src/app/core/api/operations/models';
import { readApiError } from 'src/app/core/utils';
import { TenantStructureService } from 'src/app/modules/tenant-setup/data-access';
import {
  AttendancePeriod,
  AttendanceSettings,
  AWARD_KIND,
  AWARD_STATUS,
  awardName,
  AwardDueEntry,
  AwardKind,
  isoDay,
  longDate,
  MONTH_NAMES,
  ServiceRecordApi,
  serviceRecordErrorText,
} from 'src/app/shared/service-record';
import {
  ButtonComponent,
  CheckboxComponent,
  ChipComponent,
  ConfirmService,
  EmptyStateComponent,
  FieldComponent,
  FormSheetComponent,
  HeadingComponent,
  IconButtonComponent,
  IconComponent,
  InputComponent,
  ListSkeletonComponent,
  NoticeComponent,
  SectionLabelComponent,
  SelectComponent,
  ToastService,
  ToggleComponent,
} from 'src/ui';

/** Un premio mientras se edita (`key` local; `id` solo si ya existe). */
interface AwardDraft {
  key: string;
  id?: string;
  kind: AwardKind;
  name: string;
  years: number | null;
  minRate: number | null;
  fromServiceYear: number | null;
}
type CountKey = 'countEmergencies' | 'countAcademies' | 'countNightGuards' | 'drillsAsAcademy' | 'otherCompanyAsExtra';
const COUNTS: readonly { key: CountKey; label: string; hint: string }[] = [
  { key: 'countEmergencies', label: 'Emergencias', hint: 'Obligatorias para los activos de las compañías con un carro despachado.' },
  { key: 'countAcademies', label: 'Academias', hint: 'Obligatorias para la compañía o el cuerpo que las cita.' },
  { key: 'countNightGuards', label: 'Guardias nocturnas', hint: 'Obligatorias para quien estaba inscrito.' },
  { key: 'drillsAsAcademy', label: 'Los simulacros cuentan como academia', hint: 'Para las compañías que participan.' },
  { key: 'otherCompanyAsExtra', label: 'Las emergencias de otra compañía cuentan como extra', hint: 'Se ven en la hoja, sin subir el porcentaje.' },
];

/**
 * Administración › «Asistencia y premios» (T-075 · contrato 44, `tenant-settings:manage`): qué cuenta para la
 * asistencia, el período, el catálogo de premios, los premios por entregar con «Registrar entrega» (varios a la vez)
 * y el cierre de cada año.
 */
@Component({
  selector: 'app-attendance-settings',
  imports: [
    ButtonComponent,
    CheckboxComponent,
    ChipComponent,
    EmptyStateComponent,
    FieldComponent,
    FormSheetComponent,
    HeadingComponent,
    IconButtonComponent,
    IconComponent,
    InputComponent,
    ListSkeletonComponent,
    NoticeComponent,
    SectionLabelComponent,
    SelectComponent,
    ToggleComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'grid items-start gap-3.5 @4xl:grid-cols-2' },
  template: `
    <h1 app-heading class="col-span-full">Asistencia y premios</h1>

    @if ($error(); as error) {
      <app-notice class="col-span-full" variant="warning">{{ error }}</app-notice>
    }

    @if ($settings(); as settings) {
      <!-- Qué cuenta -->
      <section class="bg-card border-border rounded-card material:border-0 material:shadow-xs flex flex-col gap-3 border p-4" aria-labelledby="att-counts">
        <app-section-label id="att-counts">Qué cuenta para la asistencia</app-section-label>
        @for (count of counts; track count.key) {
          <div class="min-h-touch flex items-center gap-3">
            <app-toggle [ariaLabel]="count.label" [checked]="$draft()[count.key]" (changed)="setCount(count.key, $event)" />
            <span class="flex flex-col">
              <span class="text-body">{{ count.label }}</span>
              <span class="text-caption text-muted-foreground">{{ count.hint }}</span>
            </span>
          </div>
        }
        <div class="grid grid-cols-2 gap-3">
          <app-field label="El año empieza en" for="att-start-month">
            <select app-select id="att-start-month" [value]="$draft().periodStartMonth" (change)="setNumber('periodStartMonth', $any($event.target).value)">
              @for (month of months; track $index) {
                <option [value]="$index + 1" class="capitalize">{{ month }}</option>
              }
            </select>
          </app-field>
          <app-field label="Se cierra solo a los" for="att-close-days" hint="Días después del fin del año.">
            <input app-input mono id="att-close-days" type="number" inputmode="numeric" min="1" max="120" [value]="$draft().closeAfterDays" (input)="setNumber('closeAfterDays', $any($event.target).value)" />
          </app-field>
        </div>
      </section>

      <!-- Premios -->
      <section class="bg-card border-border rounded-card material:border-0 material:shadow-xs flex flex-col gap-3 border p-4" aria-labelledby="att-awards">
        <app-section-label id="att-awards">Premios</app-section-label>
        @for (award of $awards(); track award.key) {
          <div class="border-border flex flex-col gap-2 border-b pb-3 last:border-b-0">
            <div class="flex items-end gap-2">
              <app-field class="min-w-0 grow" [label]="award.kind === 'SENIORITY' ? 'Por antigüedad' : 'Por constancia'" [for]="'award-name-' + award.key">
                <input app-input [id]="'award-name-' + award.key" maxlength="80" [value]="award.name" (input)="setAward(award.key, 'name', $any($event.target).value)" />
              </app-field>
              @if (award.kind === 'SENIORITY') {
                <app-field class="w-24 shrink-0" label="Años" [for]="'award-years-' + award.key">
                  <input app-input mono [id]="'award-years-' + award.key" type="number" inputmode="numeric" min="1" max="80" [value]="award.years" (input)="setAward(award.key, 'years', +$any($event.target).value)" />
                </app-field>
              }
              <button app-icon-button type="button" variant="ghost" icon="trash" [label]="'Quitar ' + award.name" [attr.aria-label]="'Quitar ' + award.name" (click)="removeAward(award.key)"></button>
            </div>
            @if (award.kind === 'ATTENDANCE') {
              <div class="grid grid-cols-2 gap-3">
                <app-field label="Asistencia mínima (%)" [for]="'award-rate-' + award.key">
                  <input app-input mono [id]="'award-rate-' + award.key" type="number" inputmode="numeric" min="1" max="100" [value]="award.minRate" (input)="setAward(award.key, 'minRate', +$any($event.target).value)" />
                </app-field>
                <app-field label="Desde el año de servicio" [for]="'award-from-' + award.key">
                  <input app-input mono [id]="'award-from-' + award.key" type="number" inputmode="numeric" min="0" max="80" [value]="award.fromServiceYear" (input)="setAward(award.key, 'fromServiceYear', +$any($event.target).value)" />
                </app-field>
              </div>
            }
          </div>
        } @empty {
          <span class="text-body text-muted-foreground">Sin premios. Agrega los que entrega el cuerpo.</span>
        }
        <div class="flex flex-wrap gap-2">
          <button app-button type="button" variant="tonal" (click)="addAward('SENIORITY')"><app-icon name="plus" [size]="20" />Por antigüedad</button>
          <button app-button type="button" variant="tonal" (click)="addAward('ATTENDANCE')"><app-icon name="plus" [size]="20" />Por constancia</button>
        </div>
        @if ($awardsError(); as error) {
          <app-notice variant="warning">{{ error }}</app-notice>
        }
      </section>

      <div class="col-span-full flex flex-wrap items-center gap-3">
        <button app-button type="button" [loading]="$saving()" [disabled]="!$dirty()" (click)="save()">
          <app-icon name="save" [size]="20" />
          Guardar
        </button>
        <span class="text-caption text-muted-foreground">Al guardar se recalculan los años abiertos. Los premios ya entregados no cambian.</span>
      </div>
    } @else if (!$error()) {
      <app-list-skeleton class="col-span-full" rows="5" label="Cargando la configuración…" />
    }

    <!-- Premios por entregar -->
    <section class="bg-card border-border rounded-card material:border-0 material:shadow-xs col-span-full flex flex-col gap-3 border p-4" aria-labelledby="att-due">
      <div class="flex flex-wrap items-end gap-3">
        <app-section-label id="att-due" class="grow">Premios por entregar</app-section-label>
        <app-field label="Compañía" for="att-due-company">
          <select app-select id="att-due-company" [value]="$dueCompanyId()" (change)="$dueCompanyId.set($any($event.target).value)">
            <option value="">Todas</option>
            @for (company of $companies(); track company.id) {
              <option [value]="company.id">{{ company.number }}ª Compañía</option>
            }
          </select>
        </app-field>
        <button app-button type="button" [disabled]="!$selected().size" (click)="openGrant()">
          <app-icon name="award" [size]="20" />
          Registrar entrega{{ $selected().size ? ' (' + $selected().size + ')' : '' }}
        </button>
      </div>
      @if ($due(); as due) {
        @for (entry of due; track dueKey(entry)) {
          <div class="border-border flex flex-wrap items-center gap-x-3 gap-y-1 border-b py-1 last:border-b-0">
            <app-checkbox [checked]="$selected().has(dueKey(entry))" [disabled]="entry.status !== 'DUE'" (checkedChange)="toggle(entry, $event)">
              <span class="flex flex-col">
                <b>{{ entry.firefighterName }}</b>
                <span class="text-caption text-muted-foreground">{{ entry.companyNumber }}ª Compañía · {{ named(entry.name, entry.periodYear) }}{{ entry.dueOn ? ' · ' + date(entry.dueOn) : '' }}</span>
              </span>
            </app-checkbox>
            <span class="grow"></span>
            <app-chip [variant]="dueTag(entry).tone"><app-icon [name]="dueTag(entry).icon" [size]="14" />{{ dueTag(entry).label }}</app-chip>
          </div>
        } @empty {
          <app-empty-state icon="award" title="Nada por entregar" description="Cuando a alguien le corresponda un premio, aparece aquí. El día 1 de cada mes llega un resumen." />
        }
      } @else {
        <app-list-skeleton rows="3" label="Cargando los premios por entregar…" />
      }
    </section>

    <!-- Períodos -->
    <section class="bg-card border-border rounded-card material:border-0 material:shadow-xs col-span-full flex flex-col gap-2 border p-4" aria-labelledby="att-periods">
      <app-section-label id="att-periods">Años</app-section-label>
      <span class="text-caption text-muted-foreground">Cerrado, el porcentaje del año queda fijo y la constancia queda por entregar. Se cierra solo; aquí se puede cerrar antes o reabrir.</span>
      @for (period of $periods() ?? []; track period.year) {
        <div class="min-h-touch flex flex-wrap items-center gap-3">
          <span class="font-mono text-body-lg w-14 font-bold">{{ period.year }}</span>
          <span class="text-caption text-muted-foreground grow">{{ date(period.from) }} al {{ date(period.to) }}{{ period.closedAt ? ' · cerrado el ' + date(period.closedAt) : '' }}</span>
          <app-chip [variant]="period.closed ? 'success' : 'info'"><app-icon [name]="period.closed ? 'lock' : 'circle-dashed'" [size]="14" />{{ period.closed ? 'Cerrado' : 'Abierto' }}</app-chip>
          <button app-button type="button" variant="text" [loading]="$periodBusy() === period.year" (click)="togglePeriod(period)">{{ period.closed ? 'Reabrir' : 'Cerrar' }}</button>
        </div>
      }
    </section>

    <app-form-sheet [open]="$grantOpen()" title="Registrar entrega" [description]="$grantDescription()" (dismiss)="$grantOpen.set(false)">
      <form id="grant-form" class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); grant()">
        <app-field label="Fecha de entrega" for="grant-date">
          <input app-input id="grant-date" type="date" enterkeyhint="next" [max]="today" [value]="$grantedOn()" (input)="$grantedOn.set($any($event.target).value)" />
        </app-field>
        <app-field label="Acta (opcional)" for="grant-minutes" hint="Por ejemplo: Sesión de directorio N° 12.">
          <input app-input id="grant-minutes" autocomplete="off" maxlength="120" enterkeyhint="send" [value]="$minutes()" (input)="$minutes.set($any($event.target).value)" />
        </app-field>
      </form>
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$grantOpen.set(false)">Volver</button>
        <button app-button type="submit" form="grant-form" [loading]="$granting()">Registrar</button>
      </ng-container>
    </app-form-sheet>
  `,
})
export class AttendanceSettingsComponent {
  readonly #api = inject(ServiceRecordApi);
  readonly #toast = inject(ToastService);
  readonly #confirm = inject(ConfirmService);
  readonly #structure = inject(TenantStructureService);

  protected readonly counts = COUNTS;
  protected readonly months = MONTH_NAMES;
  protected readonly today = isoDay();
  protected readonly $settings = signal<AttendanceSettings | null>(null);
  protected readonly $draft = signal<Omit<AttendanceSettings, 'awards' | 'updatedAt'>>({
    countEmergencies: true,
    countAcademies: true,
    countNightGuards: true,
    drillsAsAcademy: true,
    otherCompanyAsExtra: true,
    periodStartMonth: 1,
    closeAfterDays: 31,
    version: 0,
  });
  protected readonly $awards = signal<AwardDraft[]>([]);
  readonly #initial = signal('');
  protected readonly $dirty = computed(() => this.#snapshot() !== this.#initial());
  protected readonly $error = signal<string | null>(null);
  protected readonly $awardsError = signal<string | null>(null);
  protected readonly $saving = signal(false);

  protected readonly $companies = signal<readonly { id: string; number: number }[]>([]);
  protected readonly $dueCompanyId = signal('');
  protected readonly $due = signal<readonly AwardDueEntry[] | null>(null);
  protected readonly $selected = signal<ReadonlyMap<string, AwardDueEntry>>(new Map());
  readonly #reloadDue = signal(0);
  protected readonly $grantOpen = signal(false);
  protected readonly $grantedOn = signal(isoDay());
  protected readonly $minutes = signal('');
  protected readonly $granting = signal(false);
  protected readonly $grantDescription = computed(() => {
    const selected = [...this.$selected().values()];
    return selected.length === 1 ? `${selected[0].firefighterName} · ${awardName(selected[0].name, selected[0].periodYear)}` : `${selected.length} premios. Queda en la hoja de servicios de cada uno.`;
  });

  protected readonly $periods = signal<readonly AttendancePeriod[] | null>(null);
  protected readonly $periodBusy = signal<number | null>(null);

  constructor() {
    this.#api.settings().subscribe({ next: (settings) => this.#apply(settings), error: (error) => this.$error.set(errorText(error)) });
    this.#structure.companies().subscribe({ next: (companies) => this.$companies.set(companies.map((c) => ({ id: c.id, number: c.number }))), error: () => undefined });
    this.#loadPeriods();
    toObservable(computed(() => [this.$dueCompanyId(), this.#reloadDue()] as const))
      .pipe(
        tap(() => this.$due.set(null)),
        switchMap(([companyId]) =>
          this.#api.dueAwards(companyId || null).pipe(
            catchError((error) => {
              this.#toast.show(errorText(error), 'error');
              return EMPTY;
            }),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((due) => {
        this.$due.set([...due].sort((a, b) => Number(b.status === 'DUE') - Number(a.status === 'DUE') || a.firefighterName.localeCompare(b.firefighterName)));
        this.$selected.set(new Map());
      });
  }

  protected setCount(key: CountKey, value: boolean) {
    this.$draft.update((draft) => ({ ...draft, [key]: value }));
  }

  protected setNumber(key: 'periodStartMonth' | 'closeAfterDays', value: string) {
    this.$draft.update((draft) => ({ ...draft, [key]: Number(value) || 0 }));
  }

  protected addAward(kind: AwardKind) {
    const key = crypto.randomUUID();
    const seniority = this.$awards().filter((a) => a.kind === 'SENIORITY');
    const years = seniority.length ? Math.max(...seniority.map((a) => a.years ?? 0)) + 5 : 5;
    this.$awards.update((awards) => [
      ...awards,
      kind === 'SENIORITY' ? { key, kind, name: `${years} años de servicio`, years, minRate: null, fromServiceYear: null } : { key, kind, name: 'Constancia', years: null, minRate: 60, fromServiceYear: 0 },
    ]);
    setTimeout(() => document.getElementById(`award-name-${key}`)?.focus());
  }

  protected setAward(key: string, field: 'name' | 'years' | 'minRate' | 'fromServiceYear', value: string | number) {
    this.$awards.update((awards) => awards.map((a) => (a.key === key ? { ...a, [field]: value } : a)));
  }

  protected removeAward(key: string) {
    this.$awards.update((awards) => awards.filter((a) => a.key !== key));
  }

  protected save() {
    const awards = this.$awards();
    const invalid = awards.find((a) => !a.name.trim() || (a.kind === 'SENIORITY' ? !a.years || a.years < 1 : !a.minRate || a.minRate < 1 || a.minRate > 100));
    this.$awardsError.set(invalid ? `Revisa «${invalid.name || 'el premio sin nombre'}»: falta el nombre, los años o el porcentaje.` : null);
    if (invalid || this.$saving()) return;
    const body = {
      ...this.$draft(),
      awards: awards.map(
        (a): AwardRequestDto => ({
          ...(a.id ? { id: a.id } : {}),
          kind: a.kind,
          name: a.name.trim(),
          ...(a.kind === 'SENIORITY' ? { years: a.years! } : { minRate: a.minRate! / 100, fromServiceYear: a.fromServiceYear ?? 0 }),
        }),
      ),
    };
    this.$saving.set(true);
    this.#api
      .saveSettings(body)
      .pipe(finalize(() => this.$saving.set(false)))
      .subscribe({
        next: (settings) => {
          this.#apply(settings);
          this.#toast.show('Guardaste la configuración. Los años abiertos se recalculan.', 'success');
          this.#reloadDue.update((n) => n + 1);
        },
        error: (error) => {
          const { code } = readApiError(error);
          this.#toast.show(errorText(error), 'error');
          // Otra persona la cambió: se carga lo último.
          if (code === 'STALE_UPDATE') this.#api.settings().subscribe((settings) => this.#apply(settings));
        },
      });
  }

  protected dueKey = (entry: AwardDueEntry) => `${entry.firefighterId}:${entry.awardId}:${entry.periodYear ?? ''}`;
  protected dueTag = (entry: AwardDueEntry) => AWARD_STATUS[entry.status];
  protected date = longDate;
  protected named = awardName;

  protected toggle(entry: AwardDueEntry, checked: boolean) {
    this.$selected.update((selected) => {
      const next = new Map(selected);
      if (checked) next.set(this.dueKey(entry), entry);
      else next.delete(this.dueKey(entry));
      return next;
    });
  }

  protected openGrant() {
    this.$grantedOn.set(isoDay());
    this.$minutes.set('');
    this.$grantOpen.set(true);
  }

  protected grant() {
    const selected = [...this.$selected().values()];
    if (!selected.length || !this.$grantedOn() || this.$granting()) return;
    const minutes = this.$minutes().trim();
    this.$granting.set(true);
    this.#api
      .grantAwards(selected.map((e) => ({ firefighterId: e.firefighterId, awardId: e.awardId, grantedOn: this.$grantedOn(), ...(e.periodYear ? { periodYear: e.periodYear } : {}), ...(minutes ? { minutes } : {}) })))
      .pipe(finalize(() => this.$granting.set(false)))
      .subscribe({
        next: (results) => {
          const created = results.filter((r) => r.status === 'CREATED').length;
          const already = results.filter((r) => r.status === 'AWARD_ALREADY_GRANTED').length;
          const notDue = results.filter((r) => r.status === 'NOT_DUE').length;
          const extra = [already ? `${already} ya estaban registrados` : '', notDue ? `${notDue} ya no corresponden` : ''].filter(Boolean).join(' y ');
          this.#toast.show(`Registraste ${created} ${created === 1 ? 'entrega' : 'entregas'}${extra ? '. ' + extra + '.' : '.'}`, created ? 'success' : 'warning');
          this.$grantOpen.set(false);
          this.#reloadDue.update((n) => n + 1);
        },
        error: (error) => this.#toast.show(errorText(error), 'error'),
      });
  }

  protected async togglePeriod(period: AttendancePeriod) {
    const ok = await this.#confirm.ask(
      period.closed
        ? { title: `Reabrir ${period.year}`, message: 'Vuelve a cambiar con las listas, licencias y reclamos de ese año. Se cierra otra vez solo a mano.', confirmText: 'Reabrir' }
        : { title: `Cerrar ${period.year}`, message: 'El porcentaje de cada voluntario queda fijo y la constancia, por entregar. Ya no se aceptan cambios de ese año.', confirmText: 'Cerrar el año' },
    );
    if (!ok) return;
    this.$periodBusy.set(period.year);
    (period.closed ? this.#api.reopenPeriod(period.year) : this.#api.closePeriod(period.year)).pipe(finalize(() => this.$periodBusy.set(null))).subscribe({
      next: () => {
        this.#toast.show(period.closed ? `Reabriste ${period.year}.` : `Cerraste ${period.year}.`, 'success');
        this.#loadPeriods();
        this.#reloadDue.update((n) => n + 1);
      },
      error: (error) => this.#toast.show(errorText(error), 'error'),
    });
  }

  #loadPeriods() {
    this.#api.periods().subscribe({ next: (periods) => this.$periods.set([...periods].sort((a, b) => b.year - a.year)), error: () => this.$periods.set([]) });
  }

  #apply(settings: AttendanceSettings) {
    this.$settings.set(settings);
    const { awards, updatedAt: _updatedAt, ...rest } = settings;
    this.$draft.set(rest);
    this.$awards.set(
      awards
        .filter((a) => !a.archived)
        .sort((a, b) => (a.kind === b.kind ? (a.years ?? 0) - (b.years ?? 0) : a.kind === 'SENIORITY' ? -1 : 1))
        .map((a) => ({ key: a.id, id: a.id, kind: a.kind, name: a.name, years: a.years, minRate: a.minRate === null ? null : Math.round(a.minRate * 100), fromServiceYear: a.fromServiceYear })),
    );
    this.#initial.set(this.#snapshot());
  }

  #snapshot(): string {
    return JSON.stringify([this.$draft(), this.$awards().map(({ key: _key, ...a }) => a)]);
  }

  protected kindLabel = (kind: AwardKind) => AWARD_KIND[kind];
}

function errorText(error: unknown): string {
  const { code, status, details } = readApiError(error);
  return serviceRecordErrorText(code, status, details);
}
