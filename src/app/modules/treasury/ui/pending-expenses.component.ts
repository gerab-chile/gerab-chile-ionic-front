import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { forkJoin } from 'rxjs';
import { PendingExpenseResponseDto } from 'src/app/core/api/operations/models';
import { logisticsErrorText, pesosText } from 'src/app/shared/logistics/logistics';
import { Fund, Treasury, TreasuryAccount, TreasuryApi, TreasuryCategory } from 'src/app/shared/treasury';
import { ButtonComponent, FieldComponent, FormSheetComponent, IconComponent, InputComponent, SectionLabelComponent, SelectComponent, ToastService } from 'src/ui';

type Pending = Readonly<PendingExpenseResponseDto>;
interface AcceptDraft { expense: Pending; accountId: string; categoryId: string; fundId: string }

/**
 * «Gastos por registrar» (contrato 54): las cargas de combustible con costo que pagó el cuerpo en una emergencia. El
 * tesorero las acepta (queda el egreso, imputado a un fondo si corresponde) o las descarta con un motivo. GERAB no crea
 * egresos solo. Sin gastos pendientes no se muestra.
 */
@Component({
  selector: 'app-pending-expenses',
  imports: [ButtonComponent, FieldComponent, FormSheetComponent, IconComponent, InputComponent, SectionLabelComponent, SelectComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    @if ($items().length) {
      <section class="bg-card border-border rounded-card flex flex-col gap-3 border p-4" aria-labelledby="pending-expenses-title">
        <h2 id="pending-expenses-title"><app-section-label>Gastos por registrar · {{ $items().length }}</app-section-label></h2>
        <p class="text-body text-muted-foreground">Cargas de combustible pagadas por el cuerpo en una emergencia. Acéptalas para registrar el egreso.</p>
        @for (expense of $items(); track expense.id) {
          <article class="bg-background rounded-tile flex flex-wrap items-center gap-2 p-3" [attr.aria-label]="expense.description">
            <span class="text-body min-w-0 grow">
              <b>{{ expense.description }}</b>
              <span class="text-muted-foreground block">{{ expense.occurredOn }} · <span class="font-mono">{{ pesos(expense.amount) }}</span>{{ expense.fileId ? ' · con comprobante' : ' · sin comprobante' }}</span>
            </span>
            <button app-button type="button" variant="success" (click)="openAccept(expense)"><app-icon name="check" [size]="18" />Registrar</button>
            <button app-button type="button" variant="text" (click)="openDismiss(expense)">Descartar</button>
          </article>
        }
      </section>
    }

    <app-form-sheet [open]="!!$accept()" title="Registrar el gasto" [description]="$accept()?.expense?.description ?? null" (dismiss)="$accept.set(null)">
      @if ($accept(); as draft) {
        <app-field label="Cuenta" for="pending-account">
          <select app-select id="pending-account" (change)="$accept.set({ ...draft, accountId: $any($event.target).value })">
            @for (account of $accounts(); track account.id) {
              <option [value]="account.id" [selected]="draft.accountId === account.id">{{ account.name }}</option>
            }
          </select>
        </app-field>
        <app-field label="Categoría" for="pending-category">
          <select app-select id="pending-category" (change)="$accept.set({ ...draft, categoryId: $any($event.target).value })">
            @for (category of $categories(); track category.id) {
              <option [value]="category.id" [selected]="draft.categoryId === category.id">{{ category.name }}</option>
            }
          </select>
        </app-field>
        @if ($funds().length) {
          <app-field label="Fondo (opcional)" for="pending-fund" hint="Si este gasto se rinde a quien dio el fondo.">
            <select app-select id="pending-fund" (change)="$accept.set({ ...draft, fundId: $any($event.target).value })">
              <option value="">Sin fondo</option>
              @for (fund of $funds(); track fund.id) {
                <option [value]="fund.id" [selected]="draft.fundId === fund.id">{{ fund.name }}</option>
              }
            </select>
          </app-field>
        }
      }
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$accept.set(null)">Cancelar</button>
        <button app-button type="button" [disabled]="!$accept()?.accountId || !$accept()?.categoryId" [loading]="$busy()" (click)="accept()"><app-icon name="check" [size]="20" />Registrar egreso</button>
      </ng-container>
    </app-form-sheet>

    <app-form-sheet [open]="!!$dismiss()" title="Descartar el gasto" (dismiss)="$dismiss.set(null)">
      <app-field label="Motivo" for="pending-reason" hint="Por ejemplo: lo pagó el municipio.">
        <input app-input id="pending-reason" maxlength="200" enterkeyhint="done" [value]="$reason()" (input)="$reason.set($any($event.target).value)" (keydown.enter)="dismiss()" />
      </app-field>
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$dismiss.set(null)">Cancelar</button>
        <button app-button type="button" [disabled]="$reason().trim().length < 3" [loading]="$busy()" (click)="dismiss()">Descartar</button>
      </ng-container>
    </app-form-sheet>
  `,
})
export class PendingExpensesComponent {
  readonly #api = inject(TreasuryApi);
  readonly #toast = inject(ToastService);
  readonly $treasury = input.required<Treasury>({ alias: 'treasury' });
  readonly $refresh = input(0, { alias: 'refresh' });
  readonly $changed = output<void>({ alias: 'changed' });

  protected readonly pesos = pesosText;
  protected readonly $items = signal<readonly Pending[]>([]);
  protected readonly $accounts = signal<readonly TreasuryAccount[]>([]);
  protected readonly $allCategories = signal<readonly TreasuryCategory[]>([]);
  protected readonly $categories = computed(() => this.$allCategories().filter((category) => !category.archived && category.kind !== 'INCOME'));
  protected readonly $funds = signal<readonly Fund[]>([]);
  protected readonly $accept = signal<AcceptDraft | null>(null);
  protected readonly $dismiss = signal<Pending | null>(null);
  protected readonly $reason = signal('');
  protected readonly $busy = signal(false);

  constructor() {
    effect(() => {
      this.$refresh();
      this.#load(this.$treasury().id);
    });
  }

  #load(treasuryId: string) {
    this.#api.pendingExpenses(treasuryId).subscribe({ next: (items) => this.$items.set(items), error: () => this.$items.set([]) });
  }

  protected openAccept(expense: Pending) {
    const treasuryId = this.$treasury().id;
    forkJoin({ accounts: this.#api.accounts(treasuryId), categories: this.#api.categories(), funds: this.#api.funds(treasuryId, 'OPEN') }).subscribe({
      next: ({ accounts, categories, funds }) => {
        const open = accounts.filter((account) => !account.archived);
        this.$accounts.set(open);
        this.$allCategories.set(categories);
        this.$funds.set(funds);
        const fuel = this.$categories().find((category) => /combustible/i.test(category.name)) ?? this.$categories()[0];
        this.$accept.set({ expense, accountId: open[0]?.id ?? '', categoryId: fuel?.id ?? '', fundId: '' });
      },
      error: (error: unknown) => this.#toast.show(logisticsErrorText(error, 'No se pudieron cargar las cuentas.'), 'error'),
    });
  }

  protected accept() {
    const draft = this.$accept();
    if (!draft?.accountId || !draft.categoryId) return;
    this.$busy.set(true);
    this.#api.acceptPendingExpense(draft.expense.id, { accountId: draft.accountId, categoryId: draft.categoryId, fundId: draft.fundId || null }).subscribe({
      next: () => this.#done(draft.expense.id, 'Egreso registrado.', () => this.$accept.set(null)),
      error: (error: unknown) => this.#fail(error),
    });
  }

  protected openDismiss(expense: Pending) {
    this.$reason.set('');
    this.$dismiss.set(expense);
  }

  protected dismiss() {
    const expense = this.$dismiss();
    if (!expense || this.$reason().trim().length < 3) return;
    this.$busy.set(true);
    this.#api.dismissPendingExpense(expense.id, this.$reason().trim()).subscribe({
      next: () => this.#done(expense.id, 'Gasto descartado.', () => this.$dismiss.set(null)),
      error: (error: unknown) => this.#fail(error),
    });
  }

  #done(id: string, message: string, close: () => void) {
    this.$busy.set(false);
    this.$items.update((items) => items.filter((item) => item.id !== id));
    close();
    this.#toast.show(message, 'success');
    this.$changed.emit();
  }

  #fail(error: unknown) {
    this.$busy.set(false);
    this.#toast.show(logisticsErrorText(error), 'error');
    this.#load(this.$treasury().id);
  }
}
