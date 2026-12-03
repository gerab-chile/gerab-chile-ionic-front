import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, combineLatest, EMPTY, finalize, Observable, switchMap, tap } from 'rxjs';
import { readApiError } from 'src/app/core/utils';
import { NoteSheetComponent, NoteSheetRequest } from 'src/app/shared/service-record';
import { DuesPayment, DuesPaymentSheetComponent, money, monthText, PaymentTarget, PersonDues, PersonDuesComponent, TreasuryAccount, TreasuryApi, treasuryErrorText } from 'src/app/shared/treasury';
import { ButtonComponent, HeadingComponent, IconButtonComponent, IconComponent, ListSkeletonComponent, NoticeComponent, ToastService } from 'src/ui';

/**
 * Las cuotas de un voluntario para el tesorero (contrato 51): lo que debe, sus meses y pagos, «Registrar pago»,
 * «Eximir» los meses pendientes con motivo y «Anular» un pago confirmado. Con solo lectura, sin acciones.
 */
@Component({
  selector: 'app-firefighter-dues',
  imports: [ButtonComponent, DuesPaymentSheetComponent, HeadingComponent, IconButtonComponent, IconComponent, ListSkeletonComponent, NoteSheetComponent, NoticeComponent, PersonDuesComponent, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-3.5' },
  template: `
    <a app-button variant="text" class="self-start" routerLink="/treasury" [queryParams]="{ treasury: $treasury() || null, tab: 'dues' }">
      <app-icon name="arrow-left" [size]="20" />
      Cuotas de la compañía
    </a>
    <div class="flex items-center gap-2">
      <h1 app-heading class="grow">{{ $name() || 'Cuotas del voluntario' }}</h1>
      <button app-icon-button type="button" icon="chevron-left" label="Año anterior" aria-label="Año anterior" (click)="$year.set($year() - 1)"></button>
      <span class="text-body font-mono">{{ $year() }}</span>
      <button app-icon-button type="button" icon="chevron-right" label="Año siguiente" aria-label="Año siguiente" [disabled]="$year() >= currentYear" (click)="$year.set($year() + 1)"></button>
    </div>
    @if ($error(); as error) {
      <app-notice variant="warning">{{ error }}</app-notice>
    }
    @if ($dues(); as dues) {
      <app-person-dues
        [officer]="$canManage()"
        [dues]="dues"
        (record)="openRecord(dues)"
        (exempt)="$asking.set({ kind: 'exempt', months: $event })"
        (voidPayment)="$asking.set({ kind: 'void', payment: $event })" />
    } @else if (!$error()) {
      <app-list-skeleton rows="4" label="Cargando las cuotas…" />
    }
    <app-dues-payment-sheet [target]="$sheet()" (saved)="changed()" (dismiss)="$sheet.set(null)" />
    <app-note-sheet [request]="$request()" [busy]="$busy()" (send)="sendNote($event)" (dismiss)="$asking.set(null)" />
  `,
})
export class FirefighterDuesComponent {
  readonly #api = inject(TreasuryApi);
  readonly #toast = inject(ToastService);

  readonly $id = input.required<string>({ alias: 'id' });
  readonly $name = input<string>('', { alias: 'name' });
  readonly $treasury = input<string>('', { alias: 'treasury' });
  /** `?manage=true` desde la tabla, cuando la tesorería se puede cambiar. */
  readonly $manage = input<string>('', { alias: 'manage' });
  protected readonly currentYear = new Date().getFullYear();
  protected readonly $year = signal(this.currentYear);
  protected readonly $dues = signal<PersonDues | null>(null);
  protected readonly $accounts = signal<readonly TreasuryAccount[]>([]);
  protected readonly $error = signal<string | null>(null);
  protected readonly $busy = signal(false);
  protected readonly $sheet = signal<PaymentTarget | null>(null);
  protected readonly $asking = signal<{ kind: 'exempt'; months: readonly string[] } | { kind: 'void'; payment: DuesPayment } | null>(null);
  protected readonly $canManage = computed(() => this.$manage() === 'true' && !!this.$treasury());
  protected readonly $request = computed<NoteSheetRequest | null>(() => {
    const asking = this.$asking();
    if (!asking) return null;
    return asking.kind === 'exempt'
      ? { title: 'Eximir', description: `${asking.months.map(monthText).join(', ')}. Ya no los debe.`, label: 'Motivo', required: true, hint: 'Por ejemplo: licencia médica.', confirm: 'Eximir' }
      : { title: 'Anular el pago', description: `${money(asking.payment.amount)}. Se anula también su ingreso y los meses vuelven a quedar pendientes.`, label: 'Motivo', required: true, confirm: 'Anular', variant: 'destructive' };
  });
  readonly #reload = signal(0);

  constructor() {
    combineLatest([toObservable(this.$id), toObservable(this.$year), toObservable(this.#reload)])
      .pipe(
        switchMap(([id, year]) =>
          this.#api.ofFirefighter(id, year).pipe(
            tap((dues) => {
              this.$error.set(null);
              this.$dues.set(dues);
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

  protected openRecord(dues: PersonDues) {
    const treasuryId = this.$treasury();
    if (!treasuryId) return;
    const open = (accounts: readonly TreasuryAccount[]) => this.$sheet.set({ treasuryId, firefighterId: this.$id(), name: this.$name(), suggested: dues.owed.amount, accounts });
    if (this.$accounts().length) return open(this.$accounts());
    this.#api.accounts(treasuryId).subscribe({
      next: (accounts) => {
        this.$accounts.set(accounts);
        open(accounts);
      },
      error: (error) => this.#fail(error),
    });
  }

  protected changed() {
    this.$sheet.set(null);
    this.#reload.update((n) => n + 1);
  }

  protected sendNote(reason: string | null) {
    const asking = this.$asking();
    const treasuryId = this.$treasury();
    if (!asking || !reason) return;
    if (asking.kind === 'exempt') this.#run(this.#api.exempt(treasuryId, this.$id(), asking.months, reason), 'Quedó eximido de esos meses.');
    else this.#run(this.#api.voidPayment(asking.payment.id, reason), 'Anulaste el pago.');
  }

  #run(request: Observable<unknown>, success: string) {
    if (this.$busy()) return;
    this.$busy.set(true);
    request.pipe(finalize(() => this.$busy.set(false))).subscribe({
      next: () => {
        this.#toast.show(success, 'success');
        this.$asking.set(null);
        this.#reload.update((n) => n + 1);
      },
      error: (error) => this.#fail(error),
    });
  }

  #fail(error: unknown) {
    const { code, status, details } = readApiError(error);
    this.#toast.show(treasuryErrorText(code, status, details), 'error');
  }
}
