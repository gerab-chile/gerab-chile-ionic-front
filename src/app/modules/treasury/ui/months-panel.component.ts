import { ChangeDetectionStrategy, Component, computed, ElementRef, inject, input, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { catchError, combineLatest, EMPTY, finalize, switchMap, tap } from 'rxjs';
import { WhoamiService } from 'src/app/core/services/whoami';
import { readApiError } from 'src/app/core/utils';
import { NoteSheetComponent, NoteSheetRequest, printSheet } from 'src/app/shared/service-record';
import { dateTimeText, dayText, money, monthLong, MonthState, MonthSummary, thisMonth, Treasury, TreasuryApi, treasuryErrorText } from 'src/app/shared/treasury';
import {
  ButtonComponent,
  ChipComponent,
  FormSheetComponent,
  IconButtonComponent,
  IconComponent,
  ListSkeletonComponent,
  NoticeComponent,
  PrintFieldComponent,
  PrintSignaturesComponent,
  PrintTableComponent,
  PrintTdComponent,
  PrintThComponent,
  PrintTrComponent,
  ToastService,
  TplPrintDocumentComponent,
} from 'src/ui';

/**
 * Cierres de mes (contrato 51): cada mes del año, abierto o cerrado (con texto e ícono), con su resumen para imprimir y
 * firmar (saldo inicial, entradas, salidas y saldo final de cada cuenta, categorías, cuotas cobradas y lo que falta de
 * comprobante), «Cerrar mes» (solo un mes terminado) y «Reabrir» con motivo (solo desde el cuerpo).
 */
@Component({
  selector: 'app-months-panel',
  imports: [
    ButtonComponent,
    ChipComponent,
    FormSheetComponent,
    IconButtonComponent,
    IconComponent,
    ListSkeletonComponent,
    NoteSheetComponent,
    NoticeComponent,
    PrintFieldComponent,
    PrintSignaturesComponent,
    PrintTableComponent,
    PrintTdComponent,
    PrintThComponent,
    PrintTrComponent,
    TplPrintDocumentComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-3.5' },
  template: `
    <div class="flex items-center gap-2">
      <button app-icon-button type="button" icon="chevron-left" label="Año anterior" aria-label="Año anterior" (click)="$year.set($year() - 1)"></button>
      <span class="text-body font-mono">{{ $year() }}</span>
      <button app-icon-button type="button" icon="chevron-right" label="Año siguiente" aria-label="Año siguiente" [disabled]="$year() >= currentYear" (click)="$year.set($year() + 1)"></button>
    </div>
    @if ($error(); as error) {
      <app-notice variant="warning">{{ error }}</app-notice>
    }
    @if ($months(); as months) {
      <ul class="bg-card border-border rounded-card material:border-0 material:shadow-xs flex flex-col border">
        @for (m of months; track m.month; let first = $first) {
          <li class="flex flex-wrap items-center gap-2 px-4 py-2" [class.border-t]="!first" [class.border-border]="!first">
            <span class="flex min-w-0 grow basis-48 flex-col">
              <b class="text-body capitalize">{{ long(m.month) }}</b>
              <span class="text-caption text-muted-foreground">
                {{ m.closed ? 'Cerrado' + (m.closedBy ? ' por ' + m.closedBy : '') + (m.closedAt ? ' el ' + when(m.closedAt) : '') : m.month < current ? 'Terminado, sin cerrar' : 'En curso' }}{{ m.reopenReason ? ' · reabierto: ' + m.reopenReason : '' }}
              </span>
            </span>
            @if (m.closed) {
              <app-chip><app-icon name="lock" [size]="14" />Cerrado</app-chip>
            } @else {
              <app-chip variant="info"><app-icon name="lock-open" [size]="14" />Abierto</app-chip>
            }
            <button app-button type="button" variant="text" [loading]="$loadingMonth() === m.month" (click)="openSummary(m.month)">Ver resumen</button>
            @if ($treasury().canManage) {
              @if (!m.closed && m.month < current) {
                <button app-button type="button" variant="tonal" [loading]="$busy() === m.month" (click)="$closing.set(m.month)">Cerrar mes</button>
              } @else if (m.closed) {
                <button app-button type="button" variant="text" (click)="$reopening.set(m)">Reabrir</button>
              }
            }
          </li>
        } @empty {
          <li class="text-body text-muted-foreground px-4 py-3">Sin meses este año.</li>
        }
      </ul>
    } @else if (!$error()) {
      <app-list-skeleton rows="6" label="Cargando los meses…" />
    }

    <app-form-sheet [open]="!!$closing()" title="Cerrar el mes" [description]="$closing() ? long($closing()!) : null" [autofocus]="false" (dismiss)="$closing.set(null)">
      <p class="text-body">Después ya no se agregan ni se anulan movimientos con fecha de ese mes. Los comprobantes se pueden completar igual.</p>
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$closing.set(null)">Volver</button>
        <button app-button type="button" [loading]="!!$busy()" (click)="close()">
          <app-icon name="lock" [size]="20" />
          Cerrar mes
        </button>
      </ng-container>
    </app-form-sheet>

    <app-note-sheet [request]="$reopenRequest()" [busy]="!!$busy()" (send)="reopen($event)" (dismiss)="$reopening.set(null)" />

    <!-- Resumen del mes -->
    <app-form-sheet [open]="!!$summary()" [title]="$summary() ? 'Resumen de ' + long($summary()!.month) : ''" [description]="$treasury().name" [autofocus]="false" (dismiss)="$summary.set(null)">
      @if ($summary(); as s) {
        <ul class="border-border rounded-card flex flex-col border">
          @for (a of s.accounts; track a.accountId; let first = $first) {
            <li class="flex flex-col px-4 py-2" [class.border-t]="!first" [class.border-border]="!first">
              <b class="text-body">{{ a.name }}</b>
              <span class="text-caption text-muted-foreground font-mono">{{ money(a.opening) }} + {{ money(a.totalIn) }} − {{ money(a.totalOut) }} = {{ money(a.closing) }}</span>
            </li>
          }
        </ul>
        <p class="text-body">Cuotas cobradas: <b>{{ money(s.duesCollected) }}</b></p>
        @if (s.withoutFile.length) {
          <app-notice variant="warning">{{ s.withoutFile.length }} {{ s.withoutFile.length === 1 ? 'movimiento sin comprobante' : 'movimientos sin comprobante' }}.</app-notice>
        }
      }
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$summary.set(null)">Volver</button>
        <button app-button type="button" (click)="print()">
          <app-icon name="printer" [size]="20" />
          Imprimir para firmar
        </button>
      </ng-container>
    </app-form-sheet>

    <div #sheet class="hidden">
      @if ($summary(); as s) {
        <app-tpl-print-document [tenantName]="$tenantName()" [crestUrl]="$crestUrl()" [unit]="$treasury().name" docType="Cierre de mes" [code]="long(s.month)" [codeMono]="false" title="Resumen de tesorería" [subtitle]="s.state.closed ? 'Mes cerrado' : 'Mes abierto'">
          <div printMeta class="grid grid-cols-3 gap-2">
            <app-print-field label="Cuotas cobradas" mono>{{ money(s.duesCollected) }}</app-print-field>
            <app-print-field label="Sin comprobante" mono>{{ s.withoutFile.length }}</app-print-field>
            <app-print-field label="Cuentas" mono>{{ s.accounts.length }}</app-print-field>
          </div>
          <table app-print-table>
            <thead>
              <tr>
                <th app-print-th>Cuenta</th>
                <th app-print-th class="text-right">Saldo inicial</th>
                <th app-print-th class="text-right">Entradas</th>
                <th app-print-th class="text-right">Salidas</th>
                <th app-print-th class="text-right">Saldo final</th>
              </tr>
            </thead>
            <tbody>
              @for (a of s.accounts; track a.accountId) {
                <tr app-print-tr>
                  <td app-print-td>{{ a.name }}</td>
                  <td app-print-td class="text-right font-mono">{{ money(a.opening) }}</td>
                  <td app-print-td class="text-right font-mono">{{ money(a.totalIn) }}</td>
                  <td app-print-td class="text-right font-mono">{{ money(a.totalOut) }}</td>
                  <td app-print-td class="text-right font-mono">{{ money(a.closing) }}</td>
                </tr>
              }
            </tbody>
          </table>
          <table app-print-table>
            <thead>
              <tr>
                <th app-print-th>Categoría</th>
                <th app-print-th class="text-right">Ingresos</th>
                <th app-print-th class="text-right">Egresos</th>
              </tr>
            </thead>
            <tbody>
              @for (c of $categories(); track c.name) {
                <tr app-print-tr>
                  <td app-print-td>{{ c.name }}</td>
                  <td app-print-td class="text-right font-mono">{{ c.in ? money(c.in) : '' }}</td>
                  <td app-print-td class="text-right font-mono">{{ c.out ? money(c.out) : '' }}</td>
                </tr>
              }
            </tbody>
          </table>
          @if (s.withoutFile.length) {
            <p class="text-caption">Sin comprobante: {{ withoutFileText(s) }}.</p>
          }
          <app-print-signatures [signers]="[{ name: '', role: 'Tesorero' }, { name: '', role: $treasury().kind === 'TENANT' ? 'Superintendente' : 'Director' }]" />
        </app-tpl-print-document>
      }
    </div>
  `,
})
export class MonthsPanelComponent {
  readonly #api = inject(TreasuryApi);
  readonly #toast = inject(ToastService);
  readonly #whoami = inject(WhoamiService);

  readonly $treasury = input.required<Treasury>({ alias: 'treasury' });
  readonly $refresh = input(0, { alias: 'refresh' });

  protected readonly current = thisMonth();
  protected readonly currentYear = new Date().getFullYear();
  protected readonly $year = signal(this.currentYear);
  protected readonly $months = signal<readonly MonthState[] | null>(null);
  protected readonly $error = signal<string | null>(null);
  protected readonly $busy = signal<string | null>(null);
  protected readonly $loadingMonth = signal<string | null>(null);
  protected readonly $closing = signal<string | null>(null);
  protected readonly $reopening = signal<MonthState | null>(null);
  protected readonly $summary = signal<MonthSummary | null>(null);
  protected readonly $reopenRequest = computed<NoteSheetRequest | null>(() => {
    const m = this.$reopening();
    return m ? { title: 'Reabrir el mes', description: `${monthLong(m.month)}. Queda registrado quién lo reabrió y por qué.`, label: 'Motivo', required: true, confirm: 'Reabrir' } : null;
  });
  protected readonly $categories = computed(() => {
    const s = this.$summary();
    if (!s) return [];
    const map = new Map<string, { name: string; in: number; out: number }>();
    for (const c of s.incomeByCategory) map.set(c.categoryId, { name: c.name, in: c.amount, out: 0 });
    for (const c of s.expenseByCategory) map.set(c.categoryId, { name: c.name, in: map.get(c.categoryId)?.in ?? 0, out: c.amount });
    return [...map.values()];
  });
  protected readonly $tenantName = computed(() => this.#whoami.$whoami()?.user.tenantName ?? '');
  protected readonly $crestUrl = computed(() => this.#whoami.$whoami()?.user.tenantLogoUrl ?? null);
  private readonly sheet = viewChild<ElementRef<HTMLElement>>('sheet');
  readonly #reload = signal(0);

  constructor() {
    combineLatest([toObservable(this.$treasury), toObservable(this.$year), toObservable(this.$refresh), toObservable(this.#reload)])
      .pipe(
        switchMap(([treasury, year]) =>
          this.#api.months(treasury.id, year).pipe(
            tap((months) => {
              this.$error.set(null);
              this.$months.set([...months].sort((a, b) => b.month.localeCompare(a.month)));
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

  protected openSummary(month: string) {
    this.$loadingMonth.set(month);
    this.#api
      .month(this.$treasury().id, month)
      .pipe(finalize(() => this.$loadingMonth.set(null)))
      .subscribe({ next: (s) => this.$summary.set(s), error: (error) => this.#toastError(error) });
  }

  protected close() {
    const month = this.$closing();
    if (!month) return;
    this.$busy.set(month);
    this.#api
      .closeMonth(this.$treasury().id, month)
      .pipe(finalize(() => this.$busy.set(null)))
      .subscribe({
        next: () => {
          this.#toast.show(`Cerraste ${monthLong(month)}.`, 'success');
          this.$closing.set(null);
          this.#reload.update((n) => n + 1);
        },
        error: (error) => this.#toastError(error),
      });
  }

  protected reopen(reason: string | null) {
    const m = this.$reopening();
    if (!m || !reason) return;
    this.$busy.set(m.month);
    this.#api
      .reopenMonth(this.$treasury().id, m.month, reason)
      .pipe(finalize(() => this.$busy.set(null)))
      .subscribe({
        next: () => {
          this.#toast.show(`Reabriste ${monthLong(m.month)}.`, 'success');
          this.$reopening.set(null);
          this.#reload.update((n) => n + 1);
        },
        error: (error) => this.#toastError(error),
      });
  }

  protected print() {
    const s = this.$summary();
    if (s) printSheet(this.sheet()?.nativeElement.firstElementChild, `Cierre ${this.$treasury().name} ${s.month}`, { footer: true });
  }

  #toastError(error: unknown) {
    const { code, status, details } = readApiError(error);
    this.#toast.show(status === 403 && code !== 'COMPANY_TREASURY_READ_ONLY' ? 'Solo el tesorero general reabre un mes.' : treasuryErrorText(code, status, details), 'error');
  }

  protected withoutFileText = (s: MonthSummary) => s.withoutFile.map((m) => `${dayText(m.occurredOn)} ${m.description} (${money(m.amount)})`).join('; ');
  protected money = money;
  protected long = monthLong;
  protected when = dateTimeText;
}
