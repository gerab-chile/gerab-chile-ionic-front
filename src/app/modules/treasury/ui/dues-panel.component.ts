import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { catchError, combineLatest, EMPTY, finalize, switchMap, tap } from 'rxjs';
import { readApiError } from 'src/app/core/utils';
import { saveFile } from 'src/app/modules/dispatch/data-access/fleet.api';
import { NoteSheetComponent, NoteSheetRequest } from 'src/app/shared/service-record';
import { dayText, DUES_MONTH_TAG, DuesMonthStatus, DuesPayment, DuesRow, DuesTable, MEMBERSHIP_LABEL, money, monthText, parseMoney, thisMonth, Treasury, TreasuryAccount, TreasuryApi, treasuryErrorText } from 'src/app/shared/treasury';
import {
  ButtonComponent,
  EmptyStateComponent,
  FieldComponent,
  FormSheetComponent,
  IconButtonComponent,
  IconComponent,
  InputComponent,
  ListSkeletonComponent,
  NoticeComponent,
  SectionLabelComponent,
  SelectComponent,
  TableCardComponent,
  TableComponent,
  TdComponent,
  ThComponent,
  ToastService,
  ToggleComponent,
  TrComponent,
} from 'src/ui';

const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

/**
 * Cuotas de la tesorería (contrato 51): los pagos informados por confirmar (con la cuenta donde entran) o rechazar con
 * motivo; la tabla del año por voluntario y mes, con el estado de cada mes por ícono y texto para el lector de pantalla,
 * «Solo los que deben», «Recordar a los que deben», la planilla y los montos de la cuota. Tocar una fila abre las cuotas
 * de ese voluntario para registrar un pago o eximir.
 */
@Component({
  selector: 'app-dues-panel',
  imports: [
    ButtonComponent,
    EmptyStateComponent,
    FieldComponent,
    FormSheetComponent,
    IconButtonComponent,
    IconComponent,
    InputComponent,
    ListSkeletonComponent,
    NoteSheetComponent,
    NoticeComponent,
    SectionLabelComponent,
    SelectComponent,
    TableCardComponent,
    TableComponent,
    TdComponent,
    ThComponent,
    ToggleComponent,
    TrComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-3.5' },
  template: `
    @if ($toConfirm().length) {
      <app-section-label>Pagos por confirmar · {{ $toConfirm().length }}</app-section-label>
      <div class="grid gap-3 @4xl:grid-cols-2">
        @for (p of $toConfirm(); track p.id) {
          <article class="bg-card border-border rounded-card material:border-0 material:shadow-xs flex flex-col gap-2 border p-4" [attr.aria-label]="p.firefighter.name">
            <div class="flex flex-wrap items-start gap-2">
              <span class="flex grow flex-col">
                <b class="text-body-lg">{{ p.firefighter.name }}</b>
                <span class="text-body">{{ money(p.amount) }} · pagado el {{ day(p.paidOn) }}</span>
                <span class="text-caption text-muted-foreground">{{ months(p) }}{{ p.note ? ' · «' + p.note + '»' : '' }}</span>
              </span>
              @if (p.file) {
                <button app-button type="button" variant="text" (click)="openFile(p)">
                  <app-icon name="paperclip" [size]="18" />
                  Comprobante
                </button>
              }
            </div>
            @if ($treasury().canManage) {
              <div class="flex flex-wrap items-end gap-2">
                <app-field class="grow" label="Entra a" [for]="'confirm-account-' + p.id">
                  <select app-select [id]="'confirm-account-' + p.id" [value]="$confirmAccount()" (change)="$confirmAccount.set($any($event.target).value)">
                    @for (a of $accounts(); track a.id) {
                      <option [value]="a.id">{{ a.name }}</option>
                    }
                  </select>
                </app-field>
                <button app-button type="button" variant="success" [loading]="$busy() === p.id" (click)="confirm(p)">
                  <app-icon name="check" [size]="18" />
                  Confirmar
                </button>
                <button app-button type="button" variant="outline" (click)="$rejecting.set(p)">Rechazar</button>
              </div>
            }
          </article>
        }
      </div>
    }

    <div class="flex flex-wrap items-center gap-3">
      <button app-icon-button type="button" icon="chevron-left" label="Año anterior" aria-label="Año anterior" (click)="$year.set($year() - 1)"></button>
      <span class="text-body font-mono">{{ $year() }}</span>
      <button app-icon-button type="button" icon="chevron-right" label="Año siguiente" aria-label="Año siguiente" [disabled]="$year() >= currentYear" (click)="$year.set($year() + 1)"></button>
      <div class="min-h-touch text-body flex items-center gap-2">
        <app-toggle ariaLabel="Solo los que deben" [checked]="$onlyOwing()" (changed)="$onlyOwing.set($event)" />
        Solo los que deben
      </div>
      <span class="grow"></span>
      @if ($treasury().canManage) {
        <button app-button type="button" [loading]="$reminding()" [disabled]="!$owingCount()" (click)="remind()">
          <app-icon name="bell" [size]="20" />
          Recordar a los que deben
        </button>
        <button app-button type="button" variant="tonal" (click)="openRates()">
          <app-icon name="settings" [size]="20" />
          Montos
        </button>
      }
      <button app-button type="button" variant="tonal" [loading]="$exporting()" [disabled]="!$table()?.rows?.length" (click)="export()">
        <app-icon name="download" [size]="20" />
        Exportar a planilla
      </button>
    </div>
    @if ($table(); as table) {
      <p class="text-caption text-muted-foreground">Cuota mensual: {{ rates(table) }}.</p>
    }
    @if ($error(); as error) {
      <app-notice variant="warning">{{ error }}</app-notice>
    }
    @if ($table(); as table) {
      @if (table.rows.length) {
        <div app-table-card>
          <table app-table>
            <thead>
              <tr>
                <th app-th>Voluntario</th>
                @for (m of monthNames; track m) {
                  <th app-th class="text-center">{{ m }}</th>
                }
                <th app-th class="text-right">Debe</th>
              </tr>
            </thead>
            <tbody>
              @for (row of table.rows; track row.firefighterId) {
                <tr app-tr selectable (click)="openPerson(row)">
                  <td app-td>
                    <span class="flex flex-col">
                      <b>{{ row.name }}</b>
                      <span class="text-caption text-muted-foreground">{{ membership(row) }}{{ row.active ? '' : ' · retirado' }}</span>
                    </span>
                  </td>
                  @for (m of monthNames; track m; let i = $index) {
                    <td app-td class="text-center">
                      @if (cell(row, i); as c) {
                        <app-icon [name]="tag(c.status).icon" [size]="18" [class]="toneClass(c.status)" [attr.aria-label]="monthLabel(c.month) + ': ' + tag(c.status).label" role="img" />
                      } @else {
                        <span class="text-muted-foreground" aria-hidden="true">·</span>
                      }
                    </td>
                  }
                  <td app-td class="text-right font-mono whitespace-nowrap" [class.text-accent]="row.owed.amount > 0">{{ row.owed.amount ? money(row.owed.amount) : '—' }}</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
        <div class="text-caption text-muted-foreground flex flex-wrap gap-3" aria-hidden="true">
          @for (s of legend; track s) {
            <span class="inline-flex items-center gap-1"><app-icon [name]="tag(s).icon" [size]="14" [class]="toneClass(s)" />{{ tag(s).label }}</span>
          }
          <span>· sin cuota ese mes</span>
        </div>
      } @else {
        <app-empty-state icon="wallet" [title]="$onlyOwing() ? 'Nadie debe' : 'Sin cuotas'" [description]="$onlyOwing() ? 'Todos están al día este año.' : 'Las cuotas se generan desde el mes que fija el cuerpo.'" />
      }
    } @else if (!$error()) {
      <app-list-skeleton rows="6" label="Cargando las cuotas…" />
    }

    <app-note-sheet [request]="$rejectRequest()" [busy]="!!$busy()" (send)="reject($event)" (dismiss)="$rejecting.set(null)" />

    <app-form-sheet [open]="$ratesOpen()" title="Montos de la cuota" description="Vacío: usa el del cuerpo. Los meses ya generados no cambian." (dismiss)="$ratesOpen.set(false)">
      <form id="rates-form" class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); saveRates()">
        <app-field label="Desde el mes" for="rates-from">
          <input app-input id="rates-from" type="month" [value]="$ratesFrom()" (input)="$ratesFrom.set($any($event.target).value)" />
        </app-field>
        @for (r of $rates(); track r.membershipType) {
          <app-field [label]="membershipLabel(r.membershipType)" [for]="'rate-' + r.membershipType" [hint]="'Hoy: ' + money(r.effective)">
            <input app-input mono [id]="'rate-' + r.membershipType" inputmode="numeric" autocomplete="off" [value]="r.value" (input)="setRate(r.membershipType, $any($event.target).value)" />
          </app-field>
        }
        @if ($sheetError(); as error) {
          <app-notice variant="warning">{{ error }}</app-notice>
        }
      </form>
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$ratesOpen.set(false)">Volver</button>
        <button app-button type="submit" form="rates-form" [loading]="!!$busy()">Guardar</button>
      </ng-container>
    </app-form-sheet>
  `,
})
export class DuesPanelComponent {
  readonly #api = inject(TreasuryApi);
  readonly #toast = inject(ToastService);
  readonly #router = inject(Router);

  readonly $treasury = input.required<Treasury>({ alias: 'treasury' });
  readonly $refresh = input(0, { alias: 'refresh' });

  protected readonly monthNames = MONTHS;
  protected readonly legend: DuesMonthStatus[] = ['PAID', 'PENDING', 'TO_CONFIRM', 'EXEMPT'];
  protected readonly currentYear = new Date().getFullYear();
  protected readonly $year = signal(this.currentYear);
  protected readonly $onlyOwing = signal(false);
  protected readonly $table = signal<DuesTable | null>(null);
  protected readonly $toConfirm = signal<readonly DuesPayment[]>([]);
  protected readonly $accounts = signal<readonly TreasuryAccount[]>([]);
  protected readonly $confirmAccount = signal('');
  protected readonly $error = signal<string | null>(null);
  protected readonly $busy = signal<string | null>(null);
  protected readonly $reminding = signal(false);
  protected readonly $exporting = signal(false);
  protected readonly $rejecting = signal<DuesPayment | null>(null);
  protected readonly $rejectRequest = computed<NoteSheetRequest | null>(() => {
    const p = this.$rejecting();
    return p ? { title: 'Rechazar el pago', description: `${p.firefighter.name} · ${money(p.amount)}. Sus meses vuelven a quedar pendientes y le avisamos.`, label: 'Motivo', required: true, hint: 'Por ejemplo: la transferencia no llegó.', confirm: 'Rechazar', variant: 'destructive' } : null;
  });
  protected readonly $owingCount = computed(() => (this.$table()?.rows ?? []).filter((r) => r.owed.amount > 0 && r.active).length);
  protected readonly $ratesOpen = signal(false);
  protected readonly $ratesFrom = signal(thisMonth());
  protected readonly $rates = signal<readonly { membershipType: 'ACTIVE' | 'HONORARY'; value: string; effective: number }[]>([]);
  protected readonly $sheetError = signal<string | null>(null);
  readonly #reload = signal(0);

  constructor() {
    combineLatest([toObservable(this.$treasury), toObservable(this.$year), toObservable(this.$onlyOwing), toObservable(this.$refresh), toObservable(this.#reload)])
      .pipe(
        switchMap(([treasury, year, onlyOwing]) => {
          this.#api.payments(treasury.id, 'TO_CONFIRM').subscribe({ next: (list) => this.$toConfirm.set(list), error: () => this.$toConfirm.set([]) });
          return this.#api.dues(treasury.id, year, onlyOwing).pipe(
            tap((table) => {
              this.$error.set(null);
              this.$table.set(table);
            }),
            catchError((error) => {
              this.#fail(error);
              return EMPTY;
            }),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe();
    toObservable(this.$treasury)
      .pipe(takeUntilDestroyed())
      .subscribe((treasury) => {
        if (!treasury.canManage) return;
        this.#api.accounts(treasury.id).subscribe({
          next: (list) => {
            const live = list.filter((a) => !a.archived);
            this.$accounts.set(live);
            this.$confirmAccount.set(live.find((a) => a.kind === 'BANK')?.id ?? live[0]?.id ?? '');
          },
          error: () => this.$accounts.set([]),
        });
      });
  }

  protected cell(row: DuesRow, index: number) {
    const month = `${this.$year()}-${String(index + 1).padStart(2, '0')}`;
    return row.months.find((m) => m.month === month) ?? null;
  }

  protected openPerson(row: DuesRow) {
    const treasury = this.$treasury();
    void this.#router.navigate(['/treasury/firefighters', row.firefighterId], { queryParams: { name: row.name, treasury: treasury.id, manage: treasury.canManage ? 'true' : null } });
  }

  protected confirm(p: DuesPayment) {
    const accountId = this.$confirmAccount();
    if (!accountId) return this.#toast.show('Crea primero una cuenta en «Resumen».', 'warning');
    this.$busy.set(p.id);
    this.#api
      .confirmPayment(p.id, accountId)
      .pipe(finalize(() => this.$busy.set(null)))
      .subscribe({
        next: () => {
          this.#toast.show(`Confirmaste el pago de ${p.firefighter.name}. Le avisamos.`, 'success');
          this.#reload.update((n) => n + 1);
        },
        error: (error) => this.#fail(error, true),
      });
  }

  protected reject(reason: string | null) {
    const p = this.$rejecting();
    if (!p || !reason) return;
    this.$busy.set(p.id);
    this.#api
      .rejectPayment(p.id, reason)
      .pipe(finalize(() => this.$busy.set(null)))
      .subscribe({
        next: () => {
          this.#toast.show(`Rechazaste el pago de ${p.firefighter.name}. Le avisamos.`, 'success');
          this.$rejecting.set(null);
          this.#reload.update((n) => n + 1);
        },
        error: (error) => this.#fail(error, true),
      });
  }

  protected remind() {
    this.$reminding.set(true);
    this.#api
      .remind(this.$treasury().id)
      .pipe(finalize(() => this.$reminding.set(false)))
      .subscribe({
        next: (r) => this.#toast.show(`Recordamos a ${r.sent} ${r.sent === 1 ? 'voluntario' : 'voluntarios'}${r.skipped ? ` · ${r.skipped} ya tenían un recordatorio esta semana` : ''}.`, 'success'),
        error: (error) => this.#fail(error, true),
      });
  }

  protected export() {
    this.$exporting.set(true);
    this.#api
      .exportDues(this.$treasury().id, this.$year(), this.$onlyOwing(), `cuotas-${this.$year()}.csv`)
      .pipe(finalize(() => this.$exporting.set(false)))
      .subscribe({ next: (file) => saveFile(file), error: (error) => this.#fail(error, true) });
  }

  protected openRates() {
    const table = this.$table();
    if (!table) return;
    this.$sheetError.set(null);
    this.$ratesFrom.set(thisMonth());
    this.$rates.set(table.rates.map((r) => ({ membershipType: r.membershipType as 'ACTIVE' | 'HONORARY', value: r.amount === null ? '' : String(r.amount), effective: r.effective })));
    this.$ratesOpen.set(true);
  }

  protected setRate(type: string, value: string) {
    this.$rates.update((list) => list.map((r) => (r.membershipType === type ? { ...r, value } : r)));
  }

  protected saveRates() {
    const treasury = this.$treasury();
    if (!this.$ratesFrom()) return this.$sheetError.set('Elige desde qué mes.');
    this.$busy.set('rates');
    this.$sheetError.set(null);
    this.#api
      .saveRates(
        treasury.id,
        treasury.version,
        this.$ratesFrom(),
        this.$rates().map((r) => ({ membershipType: r.membershipType, amount: r.value.trim() === '' ? null : parseMoney(r.value) })),
      )
      .pipe(finalize(() => this.$busy.set(null)))
      .subscribe({
        next: (table) => {
          this.#toast.show('Montos guardados.', 'success');
          this.$table.set(table);
          this.$ratesOpen.set(false);
        },
        error: (error) => {
          const { code, status, details } = readApiError(error);
          this.$sheetError.set(treasuryErrorText(code, status, details));
        },
      });
  }

  protected async openFile(p: DuesPayment) {
    const url = await this.#api.fileUrl(p.file).catch(() => null);
    if (url) window.open(url, '_blank', 'noopener');
    else this.#toast.show('No pudimos abrir el comprobante.', 'error');
  }

  #fail(error: unknown, toast = false) {
    const { code, status, details } = readApiError(error);
    const text = treasuryErrorText(code, status, details);
    if (toast) this.#toast.show(text, 'error');
    else this.$error.set(text);
  }

  protected rates(table: DuesTable): string {
    return table.rates.map((r) => `${MEMBERSHIP_LABEL[r.membershipType] ?? r.membershipType} ${money(r.effective)}${r.amount === null ? ' (del cuerpo)' : ''}`).join(' · ');
  }

  protected toneClass(status: DuesMonthStatus): string {
    return { PAID: 'text-success', PENDING: 'text-accent', TO_CONFIRM: 'text-info', EXEMPT: 'text-muted-foreground' }[status];
  }

  protected money = money;
  protected day = dayText;
  protected monthLabel = monthText;
  protected months = (p: DuesPayment) => (p.months.length ? p.months.map(monthText).join(', ') : 'Sin meses');
  protected tag = (status: DuesMonthStatus) => DUES_MONTH_TAG[status];
  protected membership = (row: DuesRow) => (row.membershipType === 'HONORARY' ? 'Honorario' : 'Activo');
  protected membershipLabel = (type: string) => MEMBERSHIP_LABEL[type] ?? type;
}
