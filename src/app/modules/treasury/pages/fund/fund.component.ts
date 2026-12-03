import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { catchError, combineLatest, EMPTY, finalize, Observable, skip, switchMap, tap } from 'rxjs';
import { RealtimeService } from 'src/app/core/services/realtime';
import { readApiError } from 'src/app/core/utils';
import {
  dayText,
  documentText,
  FUND_SOURCE_LABEL,
  FUND_SOURCES,
  FundDetail,
  FundSource,
  money,
  Movement,
  parseMoney,
  REPORT_STATUS_TAG,
  Treasury,
  TreasuryApi,
  treasuryErrorText,
} from 'src/app/shared/treasury';
import {
  ButtonComponent,
  CheckboxComponent,
  ChipComponent,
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
  StatComponent,
  ToastService,
} from 'src/ui';

type FundExpense = FundDetail['expenses'][number];
interface EditForm { name: string; source: FundSource; sourceName: string; granted: string; reportDueOn: string; purpose: string }

/**
 * Un fondo (contrato 51): lo otorgado, recibido, imputado, rendido y por rendir; los ingresos; los gastos imputados (con
 * su comprobante o «Sin comprobante», y en qué rendición van); «Imputar gastos» eligiendo egresos de la tesorería;
 * «Generar rendición» por período; sus rendiciones; editar, cerrar y reabrir el fondo.
 */
@Component({
  selector: 'app-fund',
  imports: [
    ButtonComponent,
    CheckboxComponent,
    ChipComponent,
    FieldComponent,
    FormSheetComponent,
    HeadingComponent,
    IconButtonComponent,
    IconComponent,
    InputComponent,
    ListSkeletonComponent,
    NoticeComponent,
    RouterLink,
    SectionLabelComponent,
    SelectComponent,
    StatComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-3.5' },
  template: `
    <a app-button variant="text" class="self-start" routerLink="/treasury" [queryParams]="{ treasury: $treasuryId() || null, tab: 'funds' }">
      <app-icon name="arrow-left" [size]="20" />
      Fondos
    </a>
    @if ($error(); as error) {
      <app-notice variant="warning">{{ error }}</app-notice>
    }
    @if ($fund(); as f) {
      <div class="flex flex-wrap items-start gap-3">
        <div class="flex grow flex-col gap-0.5">
          <h1 app-heading>{{ f.name }}</h1>
          <p class="text-body text-muted-foreground">{{ f.sourceName || source(f.source) }} · otorgado el {{ day(f.grantedOn) }}{{ f.reportDueOn ? ' · plazo para rendir ' + day(f.reportDueOn) : '' }}</p>
          @if (f.purpose) {
            <p class="text-body">{{ f.purpose }}</p>
          }
        </div>
        @if (f.overdue) {
          <app-chip variant="critical"><app-icon name="triangle-alert" [size]="14" />Rendición atrasada</app-chip>
        }
        @if (f.closed) {
          <app-chip><app-icon name="lock" [size]="14" />Cerrado</app-chip>
        }
      </div>
      <div class="grid grid-cols-2 gap-3 @2xl:grid-cols-5">
        <app-stat label="Otorgado" [value]="money(f.totals.granted)" />
        <app-stat label="Recibido" [value]="money(f.totals.received)" />
        <app-stat label="Imputado" [value]="money(f.totals.allocated)" />
        <app-stat label="Rendido" [value]="money(f.totals.reported)" tone="success" />
        <app-stat label="Por rendir" [value]="money(f.totals.toReport)" [tone]="f.totals.toReport ? 'warning' : 'default'" />
      </div>
      @if ($canManage()) {
        <div class="flex flex-wrap gap-2">
          @if (!f.closed) {
            <button app-button type="button" (click)="openAllocate()">
              <app-icon name="plus" [size]="20" />
              Imputar gastos
            </button>
            <button app-button type="button" variant="tonal" [disabled]="!$unreported().length" (click)="openGenerate()">
              <app-icon name="file-text" [size]="20" />
              Generar rendición
            </button>
            <button app-button type="button" variant="tonal" (click)="openEdit(f)">
              <app-icon name="pencil" [size]="20" />
              Editar
            </button>
          }
          <button app-button type="button" variant="text" [loading]="$busy() === 'close'" (click)="toggleClose(f)">{{ f.closed ? 'Reabrir el fondo' : 'Cerrar el fondo' }}</button>
        </div>
      }

      <app-section-label>Rendiciones</app-section-label>
      <ul class="bg-card border-border rounded-card material:border-0 material:shadow-xs flex flex-col border">
        @for (r of f.reports; track r.id; let first = $first) {
          <li [class.border-t]="!first" class="border-border">
            <a class="min-h-touch hover:bg-muted flex w-full items-center gap-3 px-4 py-2" [routerLink]="['/treasury/reports', r.id]" [queryParams]="{ treasury: $treasuryId() || null, manage: $canManage() ? 'true' : null }">
              <span class="flex grow flex-col">
                <span class="text-body"><b>Rendición N° {{ r.number }}</b> · {{ money(r.total) }} · {{ r.lines }} {{ r.lines === 1 ? 'gasto' : 'gastos' }}</span>
                <span class="text-caption text-muted-foreground">{{ r.periodFrom ? day(r.periodFrom) + ' al ' + day(r.periodTo) : 'Todo el período' }}{{ r.submittedOn ? ' · presentada el ' + day(r.submittedOn) : '' }}{{ r.observation ? ' · ' + r.observation : '' }}</span>
              </span>
              <app-chip [variant]="status(r.status).tone"><app-icon [name]="status(r.status).icon" [size]="14" />{{ status(r.status).label }}</app-chip>
              <app-icon name="chevron-right" [size]="18" class="text-muted-foreground" />
            </a>
          </li>
        } @empty {
          <li class="text-body text-muted-foreground px-4 py-3">Sin rendiciones. Imputa los gastos y genera la primera.</li>
        }
      </ul>

      <app-section-label>Gastos imputados · {{ f.expenses.length }}</app-section-label>
      <ul class="bg-card border-border rounded-card material:border-0 material:shadow-xs flex flex-col border">
        @for (e of f.expenses; track e.id; let first = $first) {
          <li class="flex flex-wrap items-center gap-2 px-4 py-2" [class.border-t]="!first" [class.border-border]="!first">
            <span class="flex min-w-0 grow basis-52 flex-col">
              <span class="text-body"><b>{{ e.description }}</b> · {{ money(e.amount) }}</span>
              <span class="text-caption text-muted-foreground">{{ day(e.occurredOn) }} · {{ e.category.name }}{{ e.counterparty ? ' · ' + e.counterparty : '' }}{{ doc(e) ? ' · ' + doc(e) : '' }}</span>
            </span>
            @if (!e.file) {
              <app-chip variant="warning"><app-icon name="paperclip" [size]="14" />Sin comprobante</app-chip>
            }
            @if (e.reportId) {
              <app-chip variant="info"><app-icon name="file-text" [size]="14" />{{ reportLabel(f, e.reportId) }}</app-chip>
            } @else if ($canManage() && !f.closed) {
              <button app-icon-button type="button" variant="ghost" icon="x" [label]="'Quitar ' + e.description + ' del fondo'" [attr.aria-label]="'Quitar ' + e.description + ' del fondo'" (click)="unallocate(e)"></button>
            }
          </li>
        } @empty {
          <li class="text-body text-muted-foreground px-4 py-3">Sin gastos imputados.</li>
        }
      </ul>
      @if ($missingFiles()) {
        <p class="text-caption text-warning">{{ $missingFiles() }} {{ $missingFiles() === 1 ? 'gasto no tiene' : 'gastos no tienen' }} comprobante: complétalos en «Movimientos» para poder rendirlos.</p>
      }

      <app-section-label>Ingresos</app-section-label>
      <ul class="bg-card border-border rounded-card material:border-0 material:shadow-xs flex flex-col border">
        @for (m of f.incomes; track m.id; let first = $first) {
          <li class="flex flex-col px-4 py-2" [class.border-t]="!first" [class.border-border]="!first">
            <span class="text-body"><b>{{ money(m.amount) }}</b> · {{ day(m.occurredOn) }} · {{ m.account.name }}</span>
            <span class="text-caption text-muted-foreground">{{ m.description }}{{ doc(m) ? ' · ' + doc(m) : '' }}</span>
          </li>
        } @empty {
          <li class="text-body text-muted-foreground px-4 py-3">Aún no llega el dinero. Regístralo como ingreso con este fondo en «Movimientos».</li>
        }
      </ul>

      <!-- Imputar -->
      <app-form-sheet [open]="$allocating()" title="Imputar gastos" [description]="'Disponible: ' + money(f.totals.available)" [autofocus]="false" (dismiss)="$allocating.set(false)">
        <div class="flex flex-col gap-3">
          <app-field label="Buscar" for="allocate-search">
            <input app-input id="allocate-search" type="search" autocomplete="off" [value]="$search()" (input)="$search.set($any($event.target).value)" />
          </app-field>
          <ul class="border-border rounded-card flex max-h-96 flex-col overflow-y-auto border">
            @for (m of $candidates(); track m.id; let first = $first) {
              <li class="px-3 py-1" [class.border-t]="!first" [class.border-border]="!first">
                <app-checkbox [checked]="$picked().has(m.id)" (checkedChange)="toggle(m.id, $event)">
                  {{ day(m.occurredOn) }} · {{ m.description }} · <b>{{ money(m.amount) }}</b>
                  @if (!m.file) {
                    <span class="text-warning"> · sin comprobante</span>
                  }
                </app-checkbox>
              </li>
            } @empty {
              <li class="text-body text-muted-foreground px-4 py-3">{{ $loadingCandidates() ? 'Cargando…' : 'No hay egresos sin fondo.' }}</li>
            }
          </ul>
          <p class="text-body">Elegidos: <b>{{ money($pickedTotal()) }}</b></p>
          @if ($sheetError(); as error) {
            <app-notice variant="warning">{{ error }}</app-notice>
          }
        </div>
        <ng-container sheetActions>
          <button app-button type="button" variant="outline" (click)="$allocating.set(false)">Volver</button>
          <button app-button type="button" [loading]="$busy() === 'allocate'" [disabled]="!$picked().size" (click)="allocate()">Imputar {{ $picked().size }}</button>
        </ng-container>
      </app-form-sheet>

      <!-- Generar rendición -->
      <app-form-sheet [open]="$generating()" title="Generar rendición" description="Junta los gastos imputados del período que no están en otra rendición." (dismiss)="$generating.set(false)">
        <form id="generate-form" class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); generate()">
          <div class="grid grid-cols-2 gap-3">
            <app-field label="Desde (opcional)" for="report-from">
              <input app-input id="report-from" type="date" [value]="$from()" (input)="$from.set($any($event.target).value)" />
            </app-field>
            <app-field label="Hasta (opcional)" for="report-to">
              <input app-input id="report-to" type="date" [min]="$from()" [value]="$to()" (input)="$to.set($any($event.target).value)" />
            </app-field>
          </div>
          <p class="text-body">{{ $unreported().length }} {{ $unreported().length === 1 ? 'gasto sin rendir' : 'gastos sin rendir' }} · {{ money($unreportedTotal()) }}</p>
          @if ($sheetError(); as error) {
            <app-notice variant="warning">{{ error }}</app-notice>
          }
        </form>
        <ng-container sheetActions>
          <button app-button type="button" variant="outline" (click)="$generating.set(false)">Volver</button>
          <button app-button type="submit" form="generate-form" [loading]="$busy() === 'generate'">Generar</button>
        </ng-container>
      </app-form-sheet>

      <!-- Editar -->
      <app-form-sheet [open]="!!$edit()" title="Editar fondo" (dismiss)="$edit.set(null)">
        @if ($edit(); as form) {
          <form id="fund-edit-form" class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); saveEdit(f)">
            <app-field label="Nombre" for="fe-name">
              <input app-input id="fe-name" maxlength="120" autocomplete="off" [value]="form.name" (input)="patchEdit({ name: $any($event.target).value })" />
            </app-field>
            <div class="grid gap-3 @md:grid-cols-2">
              <app-field label="Origen" for="fe-source">
                <select app-select id="fe-source" [value]="form.source" (change)="patchEdit({ source: $any($event.target).value })">
                  @for (s of sources; track s.value) {
                    <option [value]="s.value">{{ s.label }}</option>
                  }
                </select>
              </app-field>
              <app-field label="Quién lo da" for="fe-source-name">
                <input app-input id="fe-source-name" maxlength="120" autocomplete="off" [value]="form.sourceName" (input)="patchEdit({ sourceName: $any($event.target).value })" />
              </app-field>
              <app-field label="Monto otorgado" for="fe-granted">
                <input app-input mono id="fe-granted" inputmode="numeric" autocomplete="off" [value]="form.granted" (input)="patchEdit({ granted: $any($event.target).value })" />
              </app-field>
              <app-field label="Plazo para rendir" for="fe-due">
                <input app-input id="fe-due" type="date" [value]="form.reportDueOn" (input)="patchEdit({ reportDueOn: $any($event.target).value })" />
              </app-field>
            </div>
            <app-field label="Objetivo" for="fe-purpose">
              <input app-input id="fe-purpose" maxlength="300" autocomplete="off" enterkeyhint="done" [value]="form.purpose" (input)="patchEdit({ purpose: $any($event.target).value })" />
            </app-field>
            @if ($sheetError(); as error) {
              <app-notice variant="warning">{{ error }}</app-notice>
            }
          </form>
        }
        <ng-container sheetActions>
          <button app-button type="button" variant="outline" (click)="$edit.set(null)">Volver</button>
          <button app-button type="submit" form="fund-edit-form" [loading]="$busy() === 'edit'">Guardar</button>
        </ng-container>
      </app-form-sheet>
    } @else if (!$error()) {
      <app-list-skeleton rows="5" label="Cargando el fondo…" />
    }
  `,
})
export class FundComponent {
  readonly #api = inject(TreasuryApi);
  readonly #toast = inject(ToastService);
  readonly #router = inject(Router);

  readonly $id = input.required<string>({ alias: 'id' });
  readonly $treasuryId = input<string>('', { alias: 'treasury' });
  protected readonly sources = FUND_SOURCES;
  protected readonly $fund = signal<FundDetail | null>(null);
  protected readonly $treasury = signal<Treasury | null>(null);
  protected readonly $canManage = computed(() => !!this.$treasury()?.canManage);
  protected readonly $error = signal<string | null>(null);
  protected readonly $busy = signal<string | null>(null);
  protected readonly $sheetError = signal<string | null>(null);
  protected readonly $allocating = signal(false);
  protected readonly $candidatesAll = signal<readonly Movement[]>([]);
  protected readonly $loadingCandidates = signal(false);
  protected readonly $search = signal('');
  protected readonly $picked = signal<ReadonlySet<string>>(new Set());
  protected readonly $candidates = computed(() => {
    const q = this.$search().trim().toLowerCase();
    return this.$candidatesAll().filter((m) => !q || `${m.description} ${m.counterparty ?? ''} ${m.category.name}`.toLowerCase().includes(q));
  });
  protected readonly $pickedTotal = computed(() => this.$candidatesAll().filter((m) => this.$picked().has(m.id)).reduce((n, m) => n + m.amount, 0));
  protected readonly $generating = signal(false);
  protected readonly $from = signal('');
  protected readonly $to = signal('');
  protected readonly $unreported = computed(() => (this.$fund()?.expenses ?? []).filter((e) => !e.reportId && !e.voided));
  protected readonly $unreportedTotal = computed(() => this.$unreported().reduce((n, e) => n + e.amount, 0));
  protected readonly $missingFiles = computed(() => this.$unreported().filter((e) => !e.file).length);
  protected readonly $edit = signal<EditForm | null>(null);
  readonly #reload = signal(0);

  constructor() {
    combineLatest([toObservable(this.$id), toObservable(this.#reload)])
      .pipe(
        switchMap(([id]) =>
          this.#api.fund(id).pipe(
            tap((fund) => {
              this.$error.set(null);
              this.$fund.set(fund);
              if (!this.$treasury()) this.#api.treasuries().subscribe({ next: (list) => this.$treasury.set(list.find((t) => t.id === fund.treasuryId) ?? null) });
            }),
            catchError((error) => {
              const { code, status, details } = readApiError(error);
              this.$error.set(treasuryErrorText(code, status, details));
              return EMPTY;
            }),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe();
    const realtime = inject(RealtimeService);
    realtime
      .watch({ rooms: () => (this.$fund() ? [`treasury:${this.$fund()!.treasuryId}`] : []), types: ['treasury.updated'], pollMs: 300_000 })
      .pipe(skip(1), takeUntilDestroyed())
      .subscribe(() => this.#reload.update((n) => n + 1));
  }

  protected openAllocate() {
    const fund = this.$fund();
    if (!fund) return;
    this.$sheetError.set(null);
    this.$search.set('');
    this.$picked.set(new Set());
    this.$candidatesAll.set([]);
    this.$allocating.set(true);
    this.$loadingCandidates.set(true);
    this.#api
      .movements(fund.treasuryId, {})
      .pipe(finalize(() => this.$loadingCandidates.set(false)))
      .subscribe({
        next: (list) => this.$candidatesAll.set(list.filter((m) => m.direction === 'OUT' && !m.fund && !m.voided && m.kind !== 'TRANSFER').sort((a, b) => b.occurredOn.localeCompare(a.occurredOn))),
        error: (error) => this.#sheetFail(error),
      });
  }

  protected toggle(id: string, checked: boolean) {
    this.$picked.update((set) => {
      const next = new Set(set);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  protected allocate() {
    const fund = this.$fund();
    if (!fund) return;
    this.#run('allocate', this.#api.allocate(fund.id, [...this.$picked()]), `Imputaste ${this.$picked().size} ${this.$picked().size === 1 ? 'gasto' : 'gastos'}.`, () => this.$allocating.set(false));
  }

  protected unallocate(e: FundExpense) {
    const fund = this.$fund();
    if (fund) this.#run(e.id, this.#api.unallocate(fund.id, e.id), 'Quitaste el gasto del fondo.');
  }

  protected openGenerate() {
    this.$sheetError.set(null);
    this.$from.set('');
    this.$to.set('');
    this.$generating.set(true);
  }

  protected generate() {
    const fund = this.$fund();
    if (!fund || this.$busy()) return;
    this.$busy.set('generate');
    this.$sheetError.set(null);
    this.#api
      .createReport(fund.id, this.$from() || null, this.$to() || null)
      .pipe(finalize(() => this.$busy.set(null)))
      .subscribe({
        next: (report) => {
          this.#toast.show(`Rendición N° ${report.number} generada como borrador.`, 'success');
          this.$generating.set(false);
          void this.#router.navigate(['/treasury/reports', report.id], { queryParams: { treasury: fund.treasuryId, manage: this.$canManage() ? 'true' : null } });
        },
        error: (error) => {
          const { code, status, details } = readApiError(error);
          const ids = Array.isArray(details['movementIds']) ? (details['movementIds'] as string[]) : [];
          const names = ids.map((id) => fund.expenses.find((e) => e.id === id)?.description).filter(Boolean);
          this.$sheetError.set(code === 'MISSING_RECEIPTS' && names.length ? `Faltan comprobantes en: ${names.join(', ')}. Complétalos en «Movimientos».` : treasuryErrorText(code, status, details));
        },
      });
  }

  protected openEdit(f: FundDetail) {
    this.$sheetError.set(null);
    this.$edit.set({ name: f.name, source: f.source, sourceName: f.sourceName ?? '', granted: String(f.grantedAmount), reportDueOn: f.reportDueOn ?? '', purpose: f.purpose ?? '' });
  }

  protected patchEdit(change: Partial<EditForm>) {
    this.$edit.update((form) => (form ? { ...form, ...change } : form));
  }

  protected saveEdit(f: FundDetail) {
    const form = this.$edit();
    if (!form) return;
    const grantedAmount = parseMoney(form.granted);
    if (!form.name.trim() || !grantedAmount) return this.$sheetError.set('Escribe el nombre y el monto.');
    this.#run(
      'edit',
      this.#api.updateFund(f.id, { version: f.version, name: form.name.trim(), source: form.source, sourceName: form.sourceName.trim() || null, grantedAmount, reportDueOn: form.reportDueOn || null, purpose: form.purpose.trim() || null }),
      'Fondo guardado.',
      () => this.$edit.set(null),
    );
  }

  protected toggleClose(f: FundDetail) {
    this.#run('close', this.#api.closeFund(f.id, !f.closed), f.closed ? 'Reabriste el fondo.' : 'Cerraste el fondo.');
  }

  #run(key: string, request: Observable<FundDetail>, success: string, done?: () => void) {
    if (this.$busy()) return;
    this.$busy.set(key);
    this.$sheetError.set(null);
    request.pipe(finalize(() => this.$busy.set(null))).subscribe({
      next: (fund) => {
        this.$fund.set(fund);
        this.#toast.show(success, 'success');
        done?.();
      },
      error: (error) => {
        if (done) this.#sheetFail(error);
        else {
          const { code, status, details } = readApiError(error);
          this.#toast.show(treasuryErrorText(code, status, details), 'error');
        }
        if (readApiError(error).code === 'STALE_UPDATE') this.#reload.update((n) => n + 1);
      },
    });
  }

  #sheetFail(error: unknown) {
    const { code, status, details } = readApiError(error);
    this.$sheetError.set(treasuryErrorText(code, status, details));
  }

  protected reportLabel(f: FundDetail, reportId: string): string {
    const r = f.reports.find((x) => x.id === reportId);
    return r ? `Rendición N° ${r.number}` : 'En una rendición';
  }

  protected money = money;
  protected day = dayText;
  protected doc = documentText;
  protected source = (s: FundSource) => FUND_SOURCE_LABEL[s];
  protected status = (s: keyof typeof REPORT_STATUS_TAG) => REPORT_STATUS_TAG[s];
}
