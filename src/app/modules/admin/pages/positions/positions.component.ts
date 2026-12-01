import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { catchError, combineLatest, debounceTime, EMPTY, finalize, skip, switchMap, tap } from 'rxjs';
import { AccessService, PERMISSIONS } from 'src/app/core/permissions';
import { registerPullToRefresh } from 'src/app/core/services/pull-to-refresh';
import { RealtimeService } from 'src/app/core/services/realtime';
import { readApiError } from 'src/app/core/utils';
import { AttendanceScope, AttendanceScopeInfo } from 'src/app/modules/service-record/data-access';
import {
  levelLabel,
  Occupant,
  PERMISSION_GROUPS,
  PermissionGroup,
  PermissionScope,
  periodText,
  POSITION_GROUPS,
  PositionDetail,
  positionErrorText,
  PositionHistoryLine,
  PositionPermission,
  PositionPermissions,
  PositionsApi,
  PositionSummary,
  Seat,
  shortDay,
  summaryText,
} from 'src/app/shared/positions';
import {
  ButtonComponent,
  ChipComponent,
  ConfirmService,
  EmptyStateComponent,
  FieldComponent,
  HeadingComponent,
  IconComponent,
  InputComponent,
  ListSkeletonComponent,
  NoticeComponent,
  SectionLabelComponent,
  SegmentedComponent,
  SegmentedOption,
  SelectComponent,
  ToastService,
  ToggleComponent,
} from 'src/ui';
import { PositionSheetComponent, PositionSheetMode, PositionSheetTarget } from './position-sheet.component';

type Draft = Readonly<{ granted: boolean; scope: PermissionScope }>;
const SCOPES: SegmentedOption<PermissionScope>[] = [
  { value: 'COMPANY', label: 'Su compañía' },
  { value: 'TENANT', label: 'Todo el cuerpo' },
];

/**
 * Administración › «Cargos» (T-073 · contrato 47, mockup `10-Cargos.jpg`): a la izquierda los cargos por grupo con su
 * nivel y quién los ocupa o «4 de 5 compañías · 1 vacante»; al centro los ocupantes por compañía con «Cambiar»,
 * «Subrogante», «Nombrar» y «Terminar antes», qué ve el cargo y su historial; a la derecha los permisos del cargo con su
 * alcance («Su compañía» o «Todo el cuerpo») y «Guardar cambios». Con alcance de compañía, solo su compañía y solo
 * subrogantes.
 */
@Component({
  selector: 'app-positions',
  imports: [
    ButtonComponent,
    ChipComponent,
    EmptyStateComponent,
    FieldComponent,
    HeadingComponent,
    IconComponent,
    InputComponent,
    ListSkeletonComponent,
    NoticeComponent,
    PositionSheetComponent,
    SectionLabelComponent,
    SegmentedComponent,
    SelectComponent,
    ToggleComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-3.5' },
  template: `
    <div class="flex flex-wrap items-end gap-3">
      <div class="flex grow flex-col gap-0.5">
        <h1 app-heading>Cargos</h1>
        <p class="text-body text-muted-foreground">Los permisos se asignan al cargo, no a la persona.</p>
      </div>
      @if ($scope()?.tenantWide && ($scope()?.companies?.length ?? 0) > 1) {
        <app-field label="Compañía" for="positions-company">
          <select app-select id="positions-company" [value]="$companyId()" (change)="$companyId.set($any($event.target).value)">
            <option value="">Todas</option>
            @for (company of $scope()!.companies; track company.id) {
              <option [value]="company.id">{{ company.number }}ª Compañía</option>
            }
          </select>
        </app-field>
      }
    </div>

    @if ($error(); as error) {
      <app-notice variant="warning" icon="circle-alert">{{ error }}</app-notice>
    }

    <div class="grid items-start gap-5 @5xl:grid-cols-[17rem_1fr] @7xl:grid-cols-[17rem_1fr_24rem]">
      <!-- Cargos por grupo -->
      <div class="flex flex-col gap-3" [class]="$code() ? '@max-5xl:hidden' : ''">
        <app-field label="Buscar persona o cargo" for="positions-search">
          <input app-input id="positions-search" autocomplete="off" [value]="$search()" (input)="$search.set($any($event.target).value)" />
        </app-field>
        <div class="min-h-touch text-body flex items-center gap-2">
          <app-toggle ariaLabel="Solo vacantes" [checked]="$vacantOnly()" (changed)="$vacantOnly.set($event)" />
          Solo vacantes
        </div>
        @if ($groups(); as groups) {
          @for (group of groups; track group.value) {
            <app-section-label class="mt-2">{{ group.label }}</app-section-label>
            @for (position of group.items; track position.code) {
              <button
                type="button"
                class="bg-card border-border rounded-card flex items-start gap-2 border p-3 text-left"
                [class.outline-2]="$code() === position.code"
                [class.outline-accent]="$code() === position.code"
                [attr.aria-pressed]="$code() === position.code"
                (click)="select(position)">
                <span class="flex min-w-0 grow flex-col">
                  <b class="text-body">{{ position.name }}</b>
                  <span class="text-caption text-muted-foreground">{{ summary(position) }}</span>
                </span>
                <app-chip [variant]="position.level === 'TENANT' ? 'warning' : 'info'">{{ level(position) }}</app-chip>
                @if (position.unique && position.summary.vacant) {
                  <span class="sr-only">Con vacantes</span>
                }
              </button>
            } @empty {
              <span class="text-caption text-muted-foreground">Nada en este grupo.</span>
            }
          }
        } @else {
          <app-list-skeleton rows="6" label="Cargando los cargos…" />
        }
      </div>

      <!-- El cargo elegido -->
      <div class="flex flex-col gap-3.5" [class]="$code() ? '' : '@max-5xl:hidden'">
        @if ($detail(); as detail) {
          <button app-button type="button" variant="text" class="self-start @5xl:hidden" (click)="$code.set(null)">
            <app-icon name="arrow-left" [size]="20" />
            Cargos
          </button>
          <div class="flex flex-wrap items-start gap-2">
            <div class="flex min-w-0 grow flex-col gap-0.5">
              <h2 app-heading level="card-title">{{ detail.name }}</h2>
              @if (detail.description) {
                <p class="text-body text-muted-foreground">{{ detail.description }}</p>
              }
            </div>
            <app-chip [variant]="detail.level === 'TENANT' ? 'warning' : 'info'">{{ detail.level === 'TENANT' ? 'Cargo de cuerpo' : 'Cargo por compañía' }}</app-chip>
          </div>

          <app-section-label>{{ detail.unique ? (detail.level === 'COMPANY' ? 'Ocupantes por compañía' : 'Ocupante') : 'Asignados' }}</app-section-label>
          @for (seat of detail.seats; track seat.companyId ?? 'tenant') {
            <section class="bg-card border-border rounded-card material:border-0 material:shadow-xs flex flex-col gap-2 border p-4" [attr.aria-label]="seat.companyNumber ? seat.companyNumber + 'ª Compañía' : detail.name">
              <div class="flex flex-wrap items-start gap-3">
                @if (seat.companyNumber) {
                  <app-chip variant="info">{{ seat.companyNumber }}ª Cía</app-chip>
                }
                <div class="flex min-w-0 grow basis-56 flex-col gap-0.5">
                  @if (detail.unique) {
                    @if (seat.holder; as holder) {
                      <b class="text-body">{{ holder.name }}</b>
                      <span class="text-caption text-muted-foreground">{{ period(holder) }}{{ holder.position ? ' · también ' + holder.position : '' }}</span>
                    } @else {
                      <span class="text-body inline-flex items-center gap-1.5 font-bold"><app-icon name="circle-alert" [size]="16" class="text-warning" />Vacante</span>
                    }
                    @if (seat.acting; as acting) {
                      <span class="text-caption text-warning">Subrogante: {{ acting.position ? acting.position + ' ' : '' }}{{ acting.name }} hasta el {{ day(acting.to) }}{{ acting.reason ? ' (' + acting.reason + ')' : '' }}</span>
                    }
                    @for (next of seat.upcoming; track next.assignmentId) {
                      <span class="text-caption text-muted-foreground">Programado: {{ next.acting ? 'subrogante ' : '' }}{{ next.name }} · {{ period(next) }}</span>
                    }
                    @if (seat.conflict) {
                      <app-notice variant="warning" icon="circle-alert">Hay dos titulares a la vez ({{ others(seat) }}). Termina uno con «Terminar antes».</app-notice>
                    }
                  } @else {
                    @for (holder of seat.holders; track holder.assignmentId) {
                      <span class="text-body">{{ holder.name }} <span class="text-caption text-muted-foreground">· {{ period(holder) }}</span></span>
                    } @empty {
                      <span class="text-body text-muted-foreground">Nadie asignado.</span>
                    }
                  }
                </div>
                @if (detail.unique) {
                  <div class="flex flex-wrap gap-2">
                    @if ($canAppoint()) {
                      <button app-button type="button" variant="tonal" (click)="open(seat.holder ? 'replace' : 'appoint', detail, seat, seat.holder)">{{ seat.holder ? 'Cambiar' : 'Nombrar' }}</button>
                    }
                    <button app-button type="button" variant="tonal" (click)="open('acting', detail, seat, seat.holder)">Subrogante</button>
                    @if (seat.acting; as acting) {
                      <button app-button type="button" variant="text" (click)="open('end', detail, seat, acting)">Terminar subrogancia</button>
                    } @else if (seat.holder && $canAppoint()) {
                      <button app-button type="button" variant="text" (click)="open('end', detail, seat, seat.holder)">Terminar antes</button>
                    }
                  </div>
                }
              </div>
            </section>
          }

          <section class="bg-info-muted rounded-card flex flex-col gap-2 p-4" aria-labelledby="position-can">
            <b id="position-can" class="text-body">Qué ve y qué puede hacer quien tenga este cargo</b>
            <div class="flex flex-wrap gap-1.5">
              @for (group of detail.permissionsSummary; track group.group) {
                <app-chip [variant]="group.granted ? 'neutral' : 'info'">{{ group.label }} · {{ group.granted ? group.granted + '/' + group.total : 'sin acceso' }}</app-chip>
              }
            </div>
            <p class="text-caption">Si una persona tiene más de un cargo, recibe la suma de los permisos. El subrogante recibe los permisos del cargo solo durante el período indicado.</p>
          </section>

          <app-section-label>Historial del cargo</app-section-label>
          <section class="bg-card border-border rounded-card material:border-0 material:shadow-xs flex flex-col border px-4 py-1" aria-label="Historial del cargo">
            @for (line of $history(); track line.id) {
              <div class="border-border flex gap-3 border-b py-2 last:border-b-0">
                <span class="text-caption text-muted-foreground font-mono whitespace-nowrap">{{ day(line.at) }}</span>
                <span class="text-body">{{ line.text }}{{ line.by ? ' · ' + line.by : '' }}</span>
              </div>
            } @empty {
              <span class="text-body text-muted-foreground py-2">Sin movimientos.</span>
            }
          </section>
          @if ($historyCursor() !== undefined && $historyCursor() !== null) {
            <button app-button type="button" variant="text" class="self-start" (click)="moreHistory()">Ver más</button>
          }
        } @else if ($code()) {
          <app-list-skeleton rows="5" label="Cargando el cargo…" />
        } @else {
          <app-empty-state class="hidden @5xl:flex" icon="shield-check" title="Elige un cargo" description="Verás quién lo ocupa en cada compañía, sus subrogantes y sus permisos." />
        }
      </div>

      <!-- Permisos del cargo -->
      @if ($code() && $permissions(); as permissions) {
        <aside class="bg-card border-border rounded-card material:border-0 material:shadow-xs flex flex-col gap-3 border p-4 @5xl:col-start-2 @7xl:col-start-3 @7xl:row-start-1" aria-labelledby="position-perms">
          <div class="flex flex-wrap items-center gap-2">
            <b id="position-perms" class="text-body-lg grow">Permisos de {{ $detail()?.name }}</b>
            <span class="text-caption text-muted-foreground" aria-live="polite">{{ $pendingText() }}</span>
          </div>
          <p class="text-caption text-muted-foreground">
            Activa cada acción{{ permissions.level === 'COMPANY' ? ' y define su alcance' : '' }}. Se aplica al tiro a todos los ocupantes.
          </p>
          @for (group of $permissionGroups(); track group.group) {
            <app-section-label class="mt-1">{{ group.label }}</app-section-label>
            @for (permission of group.items; track permission.code) {
              <div class="border-border flex flex-wrap items-center gap-x-3 gap-y-2 border-b pb-2 last:border-b-0">
                <app-toggle [ariaLabel]="permission.label" [checked]="draft(permission).granted" [disabled]="!$canEditPermissions()" (changed)="setGranted(permission, $event)" />
                <span class="flex min-w-0 grow basis-40 flex-col">
                  <span class="text-body">{{ permission.label }}</span>
                  @if (permission.sensitive) {
                    <span class="text-caption text-warning">Sensible</span>
                  }
                </span>
                @if (permissions.level === 'COMPANY' && draft(permission).granted) {
                  <app-segmented class="w-full @md:w-64" [label]="'Alcance de ' + permission.label" [options]="scopes" [value]="draft(permission).scope" (valueChange)="setScope(permission, $event)" />
                }
              </div>
            }
          }
          @if ($canEditPermissions()) {
            <button app-button type="button" class="self-start" [disabled]="!$pending()" [loading]="$savingPerms()" (click)="savePermissions()">
              <app-icon name="save" [size]="20" />
              Guardar cambios
            </button>
          } @else {
            <span class="text-caption text-muted-foreground">Solo quien administra roles y permisos puede cambiarlos.</span>
          }
        </aside>
      }
    </div>

    <app-position-sheet [target]="$sheet()" (saved)="saved($event)" (dismiss)="$sheet.set(null)" />
  `,
})
export class PositionsComponent {
  readonly #api = inject(PositionsApi);
  readonly #toast = inject(ToastService);
  readonly #confirm = inject(ConfirmService);
  readonly #access = inject(AccessService);
  readonly #router = inject(Router);
  readonly #realtime = inject(RealtimeService);

  protected readonly scopes = SCOPES;
  protected readonly $scope = signal<AttendanceScopeInfo | null>(null);
  protected readonly $companyId = signal('');
  protected readonly $search = signal('');
  protected readonly $vacantOnly = signal(false);
  protected readonly $list = signal<readonly PositionSummary[] | null>(null);
  protected readonly $code = signal<string | null>(inject(ActivatedRoute).snapshot.queryParamMap.get('code'));
  protected readonly $detail = signal<PositionDetail | null>(null);
  protected readonly $history = signal<readonly PositionHistoryLine[]>([]);
  protected readonly $historyCursor = signal<string | null | undefined>(undefined);
  protected readonly $permissions = signal<PositionPermissions | null>(null);
  readonly #draft = signal<ReadonlyMap<string, Draft>>(new Map());
  protected readonly $savingPerms = signal(false);
  protected readonly $error = signal<string | null>(null);
  protected readonly $sheet = signal<PositionSheetTarget | null>(null);
  readonly #reload = signal(0);

  /** Con alcance de compañía, solo su compañía y solo subrogantes (decisión 2). */
  protected readonly $canAppoint = computed(() => !!this.$scope()?.tenantWide);
  protected readonly $canEditPermissions = computed(() => this.#access.can(PERMISSIONS.ROLES_PERMISSIONS.ASSIGN));
  /** La compañía que se consulta: la elegida o, con alcance de compañía, la suya. */
  readonly #filterCompany = computed(() => {
    const scope = this.$scope();
    if (!scope) return null;
    if (!scope.tenantWide) return scope.companies[0]?.id ?? null;
    return this.$companyId() || null;
  });
  protected readonly $groups = computed(() => {
    const list = this.$list();
    if (!list) return null;
    return POSITION_GROUPS.map((group) => ({ ...group, items: list.filter((p) => p.group === group.value) })).filter((group) => group.items.length || !this.$vacantOnly());
  });
  protected readonly $permissionGroups = computed(() => {
    const items = this.$permissions()?.items ?? [];
    const groups = [...new Set(items.map((p) => p.group))];
    return groups.map((group) => ({ group, label: PERMISSION_GROUPS[group as PermissionGroup], items: items.filter((p) => p.group === group) }));
  });
  protected readonly $pending = computed(() => {
    const permissions = this.$permissions();
    if (!permissions) return 0;
    return permissions.items.filter((p) => {
      const draft = this.#draft().get(p.code);
      return draft && (draft.granted !== p.granted || (draft.granted && draft.scope !== p.scope));
    }).length;
  });
  protected readonly $pendingText = computed(() => (this.$pending() ? `${this.$pending()} ${this.$pending() === 1 ? 'cambio' : 'cambios'} sin guardar` : 'Sin cambios pendientes'));

  constructor() {
    inject(AttendanceScope)
      .load(PERMISSIONS.POSITIONS.MANAGE)
      .subscribe({ next: (scope) => this.$scope.set(scope), error: () => this.$scope.set({ companies: [], stations: [], tenantWide: false }) });

    combineLatest([toObservable(this.$scope), toObservable(this.#filterCompany), toObservable(this.$vacantOnly), toObservable(this.$search).pipe(debounceTime(300)), toObservable(this.#reload)])
      .pipe(
        switchMap(([scope, companyId, vacantOnly, search]) =>
          scope
            ? this.#api.list({ companyId, vacantOnly, search: search.trim() }).pipe(
                catchError((error) => {
                  this.#fail(error);
                  return EMPTY;
                }),
              )
            : EMPTY,
        ),
        takeUntilDestroyed(),
      )
      .subscribe((list) => {
        this.$error.set(null);
        this.$list.set(list);
      });

    combineLatest([toObservable(this.$code), toObservable(this.#filterCompany), toObservable(this.#reload)])
      .pipe(
        tap(([code]) => {
          void this.#router.navigate([], { queryParams: { code }, queryParamsHandling: 'merge', replaceUrl: true });
          if (!code) this.$detail.set(null);
        }),
        switchMap(([code, companyId]) =>
          code
            ? this.#api.find(code, companyId).pipe(
                catchError((error) => {
                  this.#fail(error);
                  return EMPTY;
                }),
              )
            : EMPTY,
        ),
        takeUntilDestroyed(),
      )
      .subscribe((detail) => {
        this.$detail.set(detail);
        this.$history.set(detail.history);
        this.$historyCursor.set(detail.history.length >= 10 ? '' : null);
      });

    toObservable(this.$code)
      .pipe(
        tap(() => {
          this.$permissions.set(null);
          this.#draft.set(new Map());
        }),
        switchMap((code) => (code ? this.#api.permissions(code).pipe(catchError(() => EMPTY)) : EMPTY)),
        takeUntilDestroyed(),
      )
      .subscribe((permissions) => this.$permissions.set(permissions));

    this.#realtime
      .watch({ rooms: () => [this.#realtime.tenantRoom()], types: ['positions.updated'], pollMs: 120_000 })
      .pipe(skip(1), takeUntilDestroyed())
      .subscribe(() => {
        if (!this.$sheet() && !this.$pending()) this.#reload.update((n) => n + 1);
      });
    registerPullToRefresh(async () => this.#reload.update((n) => n + 1));
  }

  protected async select(position: PositionSummary) {
    if (this.$pending() && !(await this.#confirm.ask({ title: 'Cambios sin guardar', message: 'Tienes cambios de permisos sin guardar. Si cambias de cargo, se descartan.', confirmText: 'Descartar', destructive: true }))) return;
    this.$detail.set(null);
    this.$code.set(position.code);
  }

  protected open(mode: PositionSheetMode, detail: PositionDetail, seat: Seat, occupant: Occupant | null) {
    this.$sheet.set({ mode, code: detail.code, positionName: detail.name, companyId: seat.companyId, companyNumber: seat.companyNumber, occupant });
  }

  protected saved(detail: PositionDetail) {
    this.$sheet.set(null);
    this.$detail.set(detail);
    this.$history.set(detail.history);
    this.#reload.update((n) => n + 1);
  }

  protected moreHistory() {
    const code = this.$code();
    if (!code) return;
    const cursor = this.$historyCursor();
    this.#api.history(code, this.#filterCompany(), cursor || null).subscribe({
      next: (page) => {
        this.$history.update((lines) => (cursor ? [...lines, ...page.items] : page.items));
        this.$historyCursor.set(page.nextCursor);
      },
      error: (error) => this.#fail(error, true),
    });
  }

  protected draft(permission: PositionPermission): Draft {
    return this.#draft().get(permission.code) ?? { granted: permission.granted, scope: permission.scope };
  }

  protected setGranted(permission: PositionPermission, granted: boolean) {
    this.#draft.update((map) => new Map(map).set(permission.code, { ...this.draft(permission), granted }));
  }

  protected setScope(permission: PositionPermission, scope: PermissionScope) {
    this.#draft.update((map) => new Map(map).set(permission.code, { ...this.draft(permission), scope }));
  }

  protected savePermissions() {
    const code = this.$code();
    const permissions = this.$permissions();
    if (!code || !permissions || this.$savingPerms()) return;
    const items = permissions.items
      .map((p) => ({ p, d: this.#draft().get(p.code) }))
      .filter(({ p, d }) => d && (d.granted !== p.granted || (d.granted && d.scope !== p.scope)))
      .map(({ p, d }) => ({ code: p.code, granted: d!.granted, ...(permissions.level === 'COMPANY' ? { scope: d!.scope } : {}) }));
    this.$savingPerms.set(true);
    this.#api
      .savePermissions(code, items, permissions.version)
      .pipe(finalize(() => this.$savingPerms.set(false)))
      .subscribe({
        next: (saved) => {
          this.$permissions.set(saved);
          this.#draft.set(new Map());
          this.#toast.show(`Guardaste los permisos de ${this.$detail()?.name ?? 'el cargo'}. Ya rigen para sus ocupantes.`, 'success');
          this.#reload.update((n) => n + 1);
        },
        error: (error) => {
          this.#fail(error, true);
          if (readApiError(error).code === 'STALE_UPDATE') this.#api.permissions(code).subscribe((fresh) => this.$permissions.set(fresh));
        },
      });
  }

  #fail(error: unknown, toast = false) {
    const { code, status, details } = readApiError(error);
    const text = positionErrorText(code, status, details);
    if (toast) this.#toast.show(text, 'error');
    else this.$error.set(text);
  }

  protected summary = summaryText;
  protected level = (position: PositionSummary) => levelLabel(position.level);
  protected period = (occupant: Occupant) => periodText(occupant);
  protected day = shortDay;
  protected others = (seat: Seat) => [seat.holder, ...seat.otherHolders].filter(Boolean).map((o) => o!.name).join(' y ');
}
