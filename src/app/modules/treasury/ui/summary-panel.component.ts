import { ChangeDetectionStrategy, Component, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { catchError, combineLatest, EMPTY, finalize, Observable, switchMap, tap } from 'rxjs';
import { readApiError } from 'src/app/core/utils';
import { ACCOUNT_KIND_LABEL, ACCOUNT_KINDS, AccountKind, dayText, money, monthLong, parseMoney, thisMonth, todayIso, Treasury, TreasuryAccount, TreasuryApi, treasuryErrorText, TreasurySummary } from 'src/app/shared/treasury';
import {
  ButtonComponent,
  ChipComponent,
  FieldComponent,
  FormSheetComponent,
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

interface AccountForm { name: string; kind: AccountKind; opening: string; openingOn: string }
interface TransferForm { bank: string; accountType: string; accountNumber: string; holder: string; rut: string; email: string }

/**
 * Resumen de la tesorería (contrato 51): el mes con lo que entró y salió por categoría, las cuotas cobradas y por
 * cobrar, los fondos por rendir con su plazo, lo que falta de comprobante, y las cuentas con su saldo. Quien la maneja
 * crea cuentas, corrige su saldo inicial, las archiva y carga los datos para transferir.
 */
@Component({
  selector: 'app-summary-panel',
  imports: [ButtonComponent, ChipComponent, FieldComponent, FormSheetComponent, IconButtonComponent, IconComponent, InputComponent, ListSkeletonComponent, NoticeComponent, SectionLabelComponent, SelectComponent, StatComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-3.5' },
  template: `
    <div class="flex items-center gap-2">
      <button app-icon-button type="button" icon="chevron-left" label="Mes anterior" aria-label="Mes anterior" (click)="move(-1)"></button>
      <span class="text-body-lg grow text-center font-bold capitalize">{{ long($month()) }}</span>
      <button app-icon-button type="button" icon="chevron-right" label="Mes siguiente" aria-label="Mes siguiente" [disabled]="$month() >= current" (click)="move(1)"></button>
    </div>
    @if ($error(); as error) {
      <app-notice variant="warning">{{ error }}</app-notice>
    }
    @if ($summary(); as s) {
      @if (s.closed) {
        <app-notice variant="info" icon="lock">Este mes está cerrado.</app-notice>
      }
      <div class="grid grid-cols-2 gap-3 @2xl:grid-cols-4">
        <app-stat label="Entró" [value]="money(s.totalIn)" tone="success" />
        <app-stat label="Salió" [value]="money(s.totalOut)" />
        <app-stat label="Cuotas cobradas" [value]="money(s.dues.collected)" />
        <app-stat label="Cuotas por cobrar" [value]="money(s.dues.owed)" [tone]="s.dues.owed ? 'warning' : 'default'" />
      </div>
      <div class="flex flex-wrap gap-2">
        @if (s.dues.toConfirm) {
          <button app-button type="button" variant="tonal" (click)="openTab.emit({ tab: 'dues' })">
            <app-icon name="hourglass" [size]="18" />
            {{ s.dues.toConfirm }} {{ s.dues.toConfirm === 1 ? 'pago por confirmar' : 'pagos por confirmar' }}
          </button>
        }
        @if (s.withoutFile) {
          <button app-button type="button" variant="tonal" (click)="openTab.emit({ tab: 'movements', withoutFile: true })">
            <app-icon name="paperclip" [size]="18" />
            {{ s.withoutFile }} sin comprobante
          </button>
        }
        @if (s.dues.firefightersOwing) {
          <app-chip variant="warning"><app-icon name="users" [size]="14" />{{ s.dues.firefightersOwing }} {{ s.dues.firefightersOwing === 1 ? 'voluntario debe' : 'voluntarios deben' }}</app-chip>
        }
      </div>

      @if (s.funds.length) {
        <app-section-label>Fondos por rendir</app-section-label>
        <ul class="bg-card border-border rounded-card material:border-0 material:shadow-xs flex flex-col border">
          @for (f of s.funds; track f.id; let first = $first) {
            <li [class.border-t]="!first" class="border-border">
              <button type="button" class="min-h-touch hover:bg-muted flex w-full items-center gap-3 px-4 py-2 text-left" (click)="openFund(f.id)">
                <span class="flex grow flex-col">
                  <b class="text-body">{{ f.name }}</b>
                  <span class="text-caption text-muted-foreground">Por rendir {{ money(f.toReport) }}{{ f.reportDueOn ? ' · plazo ' + day(f.reportDueOn) : '' }}</span>
                </span>
                @if (f.overdue) {
                  <app-chip variant="critical"><app-icon name="triangle-alert" [size]="14" />Atrasada</app-chip>
                }
                <app-icon name="chevron-right" [size]="18" class="text-muted-foreground" />
              </button>
            </li>
          }
        </ul>
      }

      <div class="grid gap-3.5 @4xl:grid-cols-2">
        <section class="flex flex-col gap-2" aria-labelledby="income-title">
          <app-section-label id="income-title">Ingresos del mes</app-section-label>
          <ul class="bg-card border-border rounded-card material:border-0 material:shadow-xs flex flex-col border">
            @for (c of s.incomeByCategory; track c.categoryId; let first = $first) {
              <li class="text-body flex justify-between gap-2 px-4 py-2" [class.border-t]="!first" [class.border-border]="!first"><span>{{ c.name }}</span><span class="font-mono">{{ money(c.amount) }}</span></li>
            } @empty {
              <li class="text-body text-muted-foreground px-4 py-3">Sin ingresos.</li>
            }
          </ul>
        </section>
        <section class="flex flex-col gap-2" aria-labelledby="expense-title">
          <app-section-label id="expense-title">Egresos del mes</app-section-label>
          <ul class="bg-card border-border rounded-card material:border-0 material:shadow-xs flex flex-col border">
            @for (c of s.expenseByCategory; track c.categoryId; let first = $first) {
              <li class="text-body flex justify-between gap-2 px-4 py-2" [class.border-t]="!first" [class.border-border]="!first"><span>{{ c.name }}</span><span class="font-mono">{{ money(c.amount) }}</span></li>
            } @empty {
              <li class="text-body text-muted-foreground px-4 py-3">Sin egresos.</li>
            }
          </ul>
        </section>
      </div>

      <div class="flex items-center gap-2">
        <app-section-label class="grow">Cuentas</app-section-label>
        @if ($treasury().canManage) {
          <button app-button type="button" variant="text" (click)="openAccount(null)">
            <app-icon name="plus" [size]="18" />
            Nueva cuenta
          </button>
        }
      </div>
      <ul class="bg-card border-border rounded-card material:border-0 material:shadow-xs flex flex-col border">
        @for (a of $accounts(); track a.id; let first = $first) {
          <li class="flex flex-wrap items-center gap-2 px-4 py-2" [class.border-t]="!first" [class.border-border]="!first" [class.opacity-60]="a.archived">
            <span class="flex min-w-0 grow flex-col">
              <b class="text-body">{{ a.name }}{{ a.archived ? ' (archivada)' : '' }}</b>
              <span class="text-caption text-muted-foreground">{{ kind(a) }} · saldo inicial {{ money(a.openingBalance) }} el {{ day(a.openingOn) }}</span>
            </span>
            <span class="text-body-lg font-mono font-bold" [class.text-accent]="a.balance < 0">{{ money(a.balance) }}</span>
            @if ($treasury().canManage) {
              <button app-button type="button" variant="text" (click)="openAccount(a)">Editar</button>
              <button app-button type="button" variant="text" [loading]="$busy() === a.id" (click)="archive(a)">{{ a.archived ? 'Restaurar' : 'Archivar' }}</button>
            }
          </li>
        } @empty {
          <li class="text-body text-muted-foreground px-4 py-3">Sin cuentas. Crea la cuenta del banco y la caja chica.</li>
        }
      </ul>

      <div class="flex items-center gap-2">
        <app-section-label class="grow">Datos para transferir</app-section-label>
        @if ($treasury().canManage) {
          <button app-button type="button" variant="text" (click)="openTransfer()">Editar</button>
        }
      </div>
      @if (transferText(); as text) {
        <p class="text-body whitespace-pre-line">{{ text }}</p>
      } @else {
        <p class="text-caption text-muted-foreground">Sin datos. Los voluntarios los ven en «Mis cuotas» para transferir.</p>
      }
    } @else if (!$error()) {
      <app-list-skeleton rows="5" label="Cargando el resumen…" />
    }

    <app-form-sheet [open]="!!$accountForm()" [title]="$editing() ? 'Editar cuenta' : 'Nueva cuenta'" (dismiss)="$accountForm.set(null)">
      @if ($accountForm(); as form) {
        <form id="account-form" class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); saveAccount()">
          <app-field label="Nombre" for="account-name" hint="Por ejemplo: BancoEstado cuenta corriente.">
            <input app-input id="account-name" maxlength="80" autocomplete="off" enterkeyhint="next" [value]="form.name" (input)="patch({ name: $any($event.target).value })" />
          </app-field>
          @if (!$editing()) {
            <app-field label="Tipo" for="account-kind" [hint]="form.kind === 'CASH' ? 'La caja chica nunca queda en negativo.' : ''">
              <select app-select id="account-kind" [value]="form.kind" (change)="patch({ kind: $any($event.target).value })">
                @for (k of kinds; track k.value) {
                  <option [value]="k.value">{{ k.label }}</option>
                }
              </select>
            </app-field>
          }
          <div class="grid grid-cols-2 gap-3">
            <app-field label="Saldo inicial" for="account-opening">
              <input app-input mono id="account-opening" inputmode="numeric" autocomplete="off" [value]="form.opening" (input)="patch({ opening: $any($event.target).value })" />
            </app-field>
            <app-field label="Al día" for="account-opening-on">
              <input app-input id="account-opening-on" type="date" [max]="today" [value]="form.openingOn" (input)="patch({ openingOn: $any($event.target).value })" />
            </app-field>
          </div>
          @if ($sheetError(); as error) {
            <app-notice variant="warning">{{ error }}</app-notice>
          }
        </form>
      }
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$accountForm.set(null)">Volver</button>
        <button app-button type="submit" form="account-form" [loading]="$saving()">Guardar</button>
      </ng-container>
    </app-form-sheet>

    <app-form-sheet [open]="!!$transferForm()" title="Datos para transferir" description="Los voluntarios los ven en «Mis cuotas»." (dismiss)="$transferForm.set(null)">
      @if ($transferForm(); as form) {
        <form id="transfer-info-form" class="grid gap-3 @md:grid-cols-2" novalidate (submit)="$event.preventDefault(); saveTransfer()">
          <app-field label="Titular" for="ti-holder"><input app-input id="ti-holder" maxlength="120" [value]="form.holder" (input)="patchTransfer({ holder: $any($event.target).value })" /></app-field>
          <app-field label="RUT" for="ti-rut"><input app-input mono id="ti-rut" maxlength="12" [value]="form.rut" (input)="patchTransfer({ rut: $any($event.target).value })" /></app-field>
          <app-field label="Banco" for="ti-bank"><input app-input id="ti-bank" maxlength="60" [value]="form.bank" (input)="patchTransfer({ bank: $any($event.target).value })" /></app-field>
          <app-field label="Tipo de cuenta" for="ti-type"><input app-input id="ti-type" maxlength="40" [value]="form.accountType" (input)="patchTransfer({ accountType: $any($event.target).value })" /></app-field>
          <app-field label="N° de cuenta" for="ti-number"><input app-input mono id="ti-number" inputmode="numeric" maxlength="30" [value]="form.accountNumber" (input)="patchTransfer({ accountNumber: $any($event.target).value })" /></app-field>
          <app-field label="Correo" for="ti-email"><input app-input id="ti-email" type="email" inputmode="email" maxlength="120" enterkeyhint="done" [value]="form.email" (input)="patchTransfer({ email: $any($event.target).value })" /></app-field>
          @if ($sheetError(); as error) {
            <app-notice class="@md:col-span-2" variant="warning">{{ error }}</app-notice>
          }
        </form>
      }
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$transferForm.set(null)">Volver</button>
        <button app-button type="submit" form="transfer-info-form" [loading]="$saving()">Guardar</button>
      </ng-container>
    </app-form-sheet>
  `,
})
export class SummaryPanelComponent {
  readonly #api = inject(TreasuryApi);
  readonly #toast = inject(ToastService);
  readonly #router = inject(Router);

  readonly $treasury = input.required<Treasury>({ alias: 'treasury' });
  readonly $refresh = input(0, { alias: 'refresh' });
  readonly openTab = output<{ tab: 'dues' | 'movements'; withoutFile?: boolean }>();
  /** Cambiaron los datos para transferir. */
  readonly changed = output<void>();

  protected readonly current = thisMonth();
  protected readonly today = todayIso();
  protected readonly kinds = ACCOUNT_KINDS;
  protected readonly $month = signal(thisMonth());
  protected readonly $summary = signal<TreasurySummary | null>(null);
  protected readonly $accounts = signal<readonly TreasuryAccount[]>([]);
  protected readonly $error = signal<string | null>(null);
  protected readonly $busy = signal<string | null>(null);
  protected readonly $saving = signal(false);
  protected readonly $sheetError = signal<string | null>(null);
  protected readonly $editing = signal<TreasuryAccount | null>(null);
  protected readonly $accountForm = signal<AccountForm | null>(null);
  protected readonly $transferForm = signal<TransferForm | null>(null);
  readonly #reload = signal(0);

  constructor() {
    combineLatest([toObservable(this.$treasury), toObservable(this.$month), toObservable(this.$refresh), toObservable(this.#reload)])
      .pipe(
        switchMap(([treasury, month]) =>
          this.#api.summary(treasury.id, month).pipe(
            tap((summary) => {
              this.$error.set(null);
              this.$summary.set(summary);
              // El resumen trae solo las cuentas vigentes; quien maneja ve también las archivadas.
              if (treasury.canManage) this.#api.accounts(treasury.id).subscribe({ next: (list) => this.$accounts.set(list), error: () => this.$accounts.set(summary.accounts) });
              else this.$accounts.set(summary.accounts);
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
  }

  protected move(delta: number) {
    const [y, m] = this.$month().split('-').map(Number);
    const date = new Date(y, m - 1 + delta, 1);
    this.$month.set(`${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`);
  }

  protected openFund(id: string) {
    void this.#router.navigate(['/treasury/funds', id], { queryParams: { treasury: this.$treasury().id } });
  }

  protected transferText(): string {
    const info = this.$treasury().transferInfo;
    if (!info) return '';
    return [info.holder, info.rut ? `RUT ${info.rut}` : null, [info.bank, info.accountType].filter(Boolean).join(' · ') || null, info.accountNumber ? `N° ${info.accountNumber}` : null, info.email].filter(Boolean).join('\n');
  }

  // ---------- Cuentas ----------
  protected openAccount(account: TreasuryAccount | null) {
    this.$editing.set(account);
    this.$sheetError.set(null);
    this.$accountForm.set(
      account ? { name: account.name, kind: account.kind, opening: String(account.openingBalance), openingOn: account.openingOn } : { name: '', kind: 'BANK', opening: '0', openingOn: todayIso() },
    );
  }

  protected patch(change: Partial<AccountForm>) {
    this.$accountForm.update((form) => (form ? { ...form, ...change } : form));
  }

  protected saveAccount() {
    const form = this.$accountForm();
    if (!form) return;
    const name = form.name.trim();
    const openingBalance = parseMoney(form.opening) ?? 0;
    if (!name) return this.$sheetError.set('Escribe el nombre.');
    const editing = this.$editing();
    this.#save(
      editing
        ? this.#api.updateAccount(editing.id, { version: editing.version, name, openingBalance, openingOn: form.openingOn })
        : this.#api.createAccount(this.$treasury().id, { name, kind: form.kind, openingBalance, openingOn: form.openingOn }),
      `Cuenta «${name}» guardada.`,
      () => this.$accountForm.set(null),
    );
  }

  protected archive(account: TreasuryAccount) {
    this.$busy.set(account.id);
    this.#api
      .archiveAccount(account.id, !account.archived)
      .pipe(finalize(() => this.$busy.set(null)))
      .subscribe({
        next: () => this.#reload.update((n) => n + 1),
        error: (error) => {
          const { code, status, details } = readApiError(error);
          this.#toast.show(treasuryErrorText(code, status, details), 'error');
        },
      });
  }

  // ---------- Datos para transferir ----------
  protected openTransfer() {
    const info = this.$treasury().transferInfo;
    this.$sheetError.set(null);
    this.$transferForm.set({ bank: info?.bank ?? '', accountType: info?.accountType ?? '', accountNumber: info?.accountNumber ?? '', holder: info?.holder ?? '', rut: info?.rut ?? '', email: info?.email ?? '' });
  }

  protected patchTransfer(change: Partial<TransferForm>) {
    this.$transferForm.update((form) => (form ? { ...form, ...change } : form));
  }

  protected saveTransfer() {
    const form = this.$transferForm();
    if (!form) return;
    const clean = (v: string) => v.trim() || null;
    this.#save(
      this.#api.saveTransferInfo(this.$treasury().id, {
        version: this.$treasury().version,
        bank: clean(form.bank),
        accountType: clean(form.accountType),
        accountNumber: clean(form.accountNumber),
        holder: clean(form.holder),
        rut: clean(form.rut),
        email: clean(form.email),
      }),
      'Datos para transferir guardados.',
      () => {
        this.$transferForm.set(null);
        this.changed.emit();
      },
    );
  }

  #save(request: Observable<unknown>, success: string, done: () => void) {
    this.$saving.set(true);
    this.$sheetError.set(null);
    request.pipe(finalize(() => this.$saving.set(false))).subscribe({
      next: () => {
        this.#toast.show(success, 'success');
        done();
        this.#reload.update((n) => n + 1);
      },
      error: (error) => {
        const { code, status, details } = readApiError(error);
        this.$sheetError.set(treasuryErrorText(code, status, details));
        if (code === 'STALE_UPDATE') this.changed.emit();
      },
    });
  }

  protected money = money;
  protected day = dayText;
  protected long = monthLong;
  protected kind = (a: TreasuryAccount) => ACCOUNT_KIND_LABEL[a.kind];
}
