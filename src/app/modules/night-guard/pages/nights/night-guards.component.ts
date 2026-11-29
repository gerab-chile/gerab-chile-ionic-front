import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { catchError, combineLatest, EMPTY, filter, finalize, firstValueFrom, map, Observable, of, switchMap, tap, timer } from 'rxjs';
import { registerPullToRefresh } from 'src/app/core/services/pull-to-refresh';
import { readApiError } from 'src/app/core/utils';
import { CompanyApi } from 'src/app/modules/company/data-access';
import {
  GuardPerson,
  guardHours,
  localDate,
  NightGuard,
  NightGuardActions,
  NightGuardApi,
  nightGuardErrorText,
  NightGuardReasonKind,
  NightGuardReasonSheetComponent,
  NightGuardSettingsSheetComponent,
} from 'src/app/shared/night-guard';
import { AccessService, PERMISSIONS } from 'src/app/core/permissions';
import { WhoamiService } from 'src/app/core/services/whoami';
import {
  ButtonComponent,
  EmptyStateComponent,
  FieldComponent,
  FormSheetComponent,
  HeadingComponent,
  IconButtonComponent,
  IconComponent,
  ListSkeletonComponent,
  NoticeComponent,
  SelectComponent,
} from 'src/ui';
import { NightCardAction, NightCardComponent } from './night-card.component';

const REFRESH_MS = 60_000;
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

/**
 * «Guardias» del celular (T-068 · contrato 42): el mes del cuartel, noche por noche, con «3 de 5», lo que falta y quién
 * pidió cobertura. Un voluntario se anota, pide cobertura o cubre; un oficial además inscribe o saca a alguien.
 * El cuartel es el de mi compañía, o el que llega en `?station=` (desde un push).
 */
@Component({
  selector: 'app-night-guards',
  imports: [
    ButtonComponent,
    EmptyStateComponent,
    FieldComponent,
    FormSheetComponent,
    HeadingComponent,
    IconButtonComponent,
    IconComponent,
    ListSkeletonComponent,
    NightCardComponent,
    NightGuardReasonSheetComponent,
    NightGuardSettingsSheetComponent,
    NoticeComponent,
    SelectComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'grid items-start gap-3.5 @4xl:grid-cols-2' },
  template: `
    <div class="col-span-full flex flex-col gap-0.5">
      <h1 app-heading>Guardias</h1>
      @if ($stationName()) {
        <p class="text-body text-muted-foreground">Guardia nocturna · {{ $stationName() }}</p>
      }
      @if ($canConfigure()) {
        <button app-button type="button" variant="tonal" class="mt-2 self-start" (click)="$settingsOpen.set(true)">
          <app-icon name="settings" [size]="20" />
          Configurar la guardia
        </button>
      }
    </div>

    <nav class="col-span-full flex items-center gap-2" aria-label="Mes">
      <button app-icon-button type="button" icon="chevron-left" label="Mes anterior" aria-label="Mes anterior" (click)="move(-1)"></button>
      <h2 class="text-body-lg grow text-center font-bold capitalize" aria-live="polite">{{ $monthLabel() }}</h2>
      <button app-icon-button type="button" icon="chevron-right" label="Mes siguiente" aria-label="Mes siguiente" (click)="move(1)"></button>
    </nav>

    @if ($error(); as error) {
      <app-notice class="col-span-full" variant="warning">{{ error }}</app-notice>
    }

    @if ($nights(); as nights) {
      @for (night of nights; track night.id) {
        <app-night-card [night]="night" [busy]="$busy()" (action)="act($event)" />
      } @empty {
        <app-empty-state class="col-span-full" icon="moon" title="Sin guardia este mes" description="Tu cuartel no tiene guardia nocturna en estas fechas." />
      }
    } @else if (!$error()) {
      <app-list-skeleton class="col-span-full" rows="4" label="Cargando las guardias…" />
    }

    <app-night-guard-reason-sheet
      [kind]="$reasonFor()?.kind ?? null"
      [night]="$reasonFor() ? $reasonFor()!.night.label + ' · ' + hours($reasonFor()!.night) + ($reasonFor()!.other ? ' · ' + $reasonFor()!.other : '') : ''"
      [busy]="!!$busy()"
      (send)="sendReason($event)"
      (dismiss)="$reasonFor.set(null)" />

    <app-night-guard-settings-sheet [open]="$settingsOpen()" [stationId]="$stationId()" [stationName]="$stationName()" (saved)="settingsSaved()" (dismiss)="$settingsOpen.set(false)" />

    <app-form-sheet [open]="!!$addTo()" title="Inscribir a alguien" [description]="$addTo() ? $addTo()!.label + ' · ' + hours($addTo()!) : null" (dismiss)="$addTo.set(null)">
      <form id="night-guard-add-form" class="flex flex-col gap-4" (submit)="$event.preventDefault(); add()">
        <app-field label="Voluntario" for="night-guard-person" [error]="$addError()">
          <select app-select id="night-guard-person" [value]="$personId()" (change)="$personId.set($any($event.target).value)">
            <option value="">Elegir voluntario…</option>
            @for (person of $candidates(); track person.id) {
              <option [value]="person.id">{{ person.name }}</option>
            }
          </select>
        </app-field>
        <p class="text-caption text-muted-foreground">Como oficial puedes pasarte del cupo; queda en la bitácora de la noche con tu nombre.</p>
      </form>
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$addTo.set(null)">Volver</button>
        <button app-button type="submit" form="night-guard-add-form" [loading]="!!$busy()">Inscribir</button>
      </ng-container>
    </app-form-sheet>
  `,
})
export class NightGuardsComponent {
  readonly #api = inject(NightGuardApi);
  readonly #actions = inject(NightGuardActions);
  readonly #company = inject(CompanyApi);

  /** El primer día del mes que se ve. */
  protected readonly $month = signal(this.#firstOfMonth(new Date()));
  protected readonly $monthLabel = computed(() => `${MONTHS[this.$month().getMonth()]} ${this.$month().getFullYear()}`);
  readonly #station = signal<{ id: string; name: string } | null>(null);
  protected readonly $stationName = computed(() => this.#station()?.name ?? '');
  protected readonly $stationId = computed(() => this.#station()?.id ?? null);
  /** Capitán, teniente o comandante (`night-guard:manage`): cupos y plantilla, también sin guardia todavía. */
  readonly #access = inject(AccessService);
  readonly #whoami = inject(WhoamiService);
  protected readonly $canConfigure = computed(() => {
    this.#whoami.$whoami();
    return !!this.$stationId() && (this.#access.can(PERMISSIONS.NIGHT_GUARD.MANAGE) || this.#access.can(PERMISSIONS.TENANT_SETTINGS.MANAGE));
  });
  protected readonly $settingsOpen = signal(false);
  protected readonly $nights = signal<NightGuard[] | null>(null);
  protected readonly $error = signal<string | null>(null);
  protected readonly $busy = signal<string | null>(null);
  protected readonly $reasonFor = signal<{ kind: NightGuardReasonKind; night: NightGuard; shiftId: string; other?: string } | null>(null);

  // Inscribir a alguien (oficial).
  protected readonly $addTo = signal<NightGuard | null>(null);
  protected readonly $personId = signal('');
  protected readonly $addError = signal<string | null>(null);
  readonly #people = signal<readonly GuardPerson[] | null>(null);
  /** Quienes no están ya en esa noche. */
  protected readonly $candidates = computed(() => {
    const night = this.$addTo();
    const taken = new Set(night?.shifts.filter((s) => s.status !== 'RELEASED' && s.status !== 'COVERED').map((s) => s.firefighterId) ?? []);
    return (this.#people() ?? []).filter((p) => !taken.has(p.id));
  });

  constructor() {
    const query = inject(ActivatedRoute).snapshot.queryParamMap.get('station');
    this.#resolveStation(query).subscribe({
      next: (station) => (station ? this.#station.set(station) : this.$nights.set([])),
      error: (error) => this.$error.set(nightGuardErrorText(readApiError(error).code, readApiError(error).status)),
    });

    // El celular no entra a las salas del cuartel: vuelve a pedir cada minuto (con ETag) y después de cada acción.
    combineLatest([toObservable(this.#station).pipe(filter(Boolean)), toObservable(this.$month)])
      .pipe(
        switchMap(([station, month]) => timer(0, REFRESH_MS).pipe(switchMap(() => this.#load(station.id, month)))),
        takeUntilDestroyed(),
      )
      .subscribe();
    registerPullToRefresh(() => {
      const station = this.#station();
      return station ? firstValueFrom(this.#load(station.id, this.$month()), { defaultValue: null }) : Promise.resolve();
    });
  }

  protected settingsSaved() {
    this.$settingsOpen.set(false);
    const station = this.#station();
    if (station) this.#load(station.id, this.$month()).subscribe();
  }

  protected move(delta: number) {
    const month = this.$month();
    this.$nights.set(null);
    this.$month.set(new Date(month.getFullYear(), month.getMonth() + delta, 1));
  }

  protected hours(night: NightGuard): string {
    return guardHours(night);
  }

  protected act(action: NightCardAction) {
    switch (action.kind) {
      case 'join':
        return this.#do(action.night.id, this.#actions.join(action.night.id, action.night.label));
      case 'cover':
        return this.#do(action.shift.id, this.#actions.cover(action.shift.id, action.shift.shortName));
      case 'withdraw':
        return this.#do(action.shift.id, this.#actions.change(action.shift.id, 'SCHEDULED'));
      case 'cover-request':
        return this.$reasonFor.set({ kind: 'COVER_REQUESTED', night: action.night, shiftId: action.shift.id });
      case 'release':
        return this.$reasonFor.set({ kind: 'RELEASED', night: action.night, shiftId: action.shift.id, ...(action.mine ? {} : { other: action.shift.name }) });
      case 'add':
        this.$personId.set('');
        this.$addError.set(null);
        this.$addTo.set(action.night);
        if (!this.#people()) this.#api.people([]).subscribe({ next: (people) => this.#people.set(people), error: () => this.#people.set([]) });
        return;
    }
  }

  protected sendReason(reason: string | null) {
    const target = this.$reasonFor();
    if (!target) return;
    this.#do(target.shiftId, this.#actions.change(target.shiftId, target.kind, reason, target.other), () => this.$reasonFor.set(null));
  }

  protected add() {
    const night = this.$addTo();
    const person = this.#people()?.find((p) => p.id === this.$personId());
    if (!night) return;
    if (!person) {
      this.$addError.set('Elige a quién inscribir.');
      return;
    }
    this.#do(night.id, this.#actions.join(night.id, night.label, person.id, person.name), () => this.$addTo.set(null));
  }

  #do(key: string, action: Observable<boolean>, done?: () => void) {
    if (this.$busy()) return;
    this.$busy.set(key);
    action.pipe(finalize(() => this.$busy.set(null))).subscribe((ok) => {
      if (ok) done?.();
      const station = this.#station();
      if (station) this.#load(station.id, this.$month()).subscribe();
    });
  }

  #load(stationId: string, month: Date) {
    const last = new Date(month.getFullYear(), month.getMonth() + 1, 0);
    return this.#api.station(stationId, localDate(month), localDate(last)).pipe(
      tap((nights) => {
        this.$error.set(null);
        this.$nights.set(nights.filter((night) => night.status !== 'NOT_REQUIRED'));
        const station = this.#station();
        if (station && !station.name && nights[0]) this.#station.set({ ...station, name: nights[0].stationName });
      }),
      catchError((error) => {
        const { code, status } = readApiError(error);
        this.$error.set(nightGuardErrorText(code, status));
        return EMPTY;
      }),
    );
  }

  /** `?station=` (desde un push) o el cuartel de mi compañía. */
  #resolveStation(id: string | null): Observable<{ id: string; name: string } | null> {
    return this.#company.station().pipe(
      map((mine) => {
        if (id && id !== mine.station?.id) return { id, name: '' };
        return mine.station ? { id: mine.station.id, name: mine.station.name } : null;
      }),
      catchError((error) => (id ? of({ id, name: '' }) : Promise.reject(error))),
    );
  }

  #firstOfMonth(date: Date): Date {
    return new Date(date.getFullYear(), date.getMonth(), 1);
  }
}
