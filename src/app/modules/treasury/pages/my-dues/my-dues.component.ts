import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { catchError, EMPTY, finalize, firstValueFrom, switchMap, tap } from 'rxjs';
import { registerPullToRefresh } from 'src/app/core/services/pull-to-refresh';
import { readApiError } from 'src/app/core/utils';
import { DuesPayment, DuesPaymentSheetComponent, PaymentTarget, PersonDues, PersonDuesComponent, TreasuryApi, treasuryErrorText } from 'src/app/shared/treasury';
import { HeadingComponent, IconButtonComponent, ListSkeletonComponent, NoticeComponent, ToastService } from 'src/ui';

/**
 * «Mis cuotas» del celular (T-077 · contrato 51): lo que debo, los meses del año, mis pagos con su comprobante, los
 * datos para transferir e «Informar un pago». Sin sala en vivo: se pide al abrir, al deslizar y después de cada acción.
 */
@Component({
  selector: 'app-my-dues',
  imports: [DuesPaymentSheetComponent, HeadingComponent, IconButtonComponent, ListSkeletonComponent, NoticeComponent, PersonDuesComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-3.5' },
  template: `
    <div class="flex items-center gap-2">
      <h1 app-heading class="grow">Mis cuotas</h1>
      <button app-icon-button type="button" icon="chevron-left" label="Año anterior" aria-label="Año anterior" (click)="$year.set($year() - 1)"></button>
      <span class="text-body font-mono">{{ $year() }}</span>
      <button app-icon-button type="button" icon="chevron-right" label="Año siguiente" aria-label="Año siguiente" [disabled]="$year() >= currentYear" (click)="$year.set($year() + 1)"></button>
    </div>
    @if ($error(); as error) {
      <app-notice variant="warning">{{ error }}</app-notice>
    }
    @if ($dues(); as dues) {
      <app-person-dues self [dues]="dues" [busy]="$busy()" (report)="$sheet.set({ treasuryId: null, suggested: dues.owed.amount })" (withdraw)="withdraw($event)" />
    } @else if (!$error()) {
      <app-list-skeleton rows="4" label="Cargando tus cuotas…" />
    }
    <app-dues-payment-sheet [target]="$sheet()" (saved)="saved()" (dismiss)="$sheet.set(null)" />
  `,
})
export class MyDuesComponent {
  readonly #api = inject(TreasuryApi);
  readonly #toast = inject(ToastService);

  protected readonly currentYear = new Date().getFullYear();
  protected readonly $year = signal(this.currentYear);
  protected readonly $dues = signal<PersonDues | null>(null);
  protected readonly $error = signal<string | null>(null);
  protected readonly $busy = signal<string | null>(null);
  protected readonly $sheet = signal<PaymentTarget | null>(null);

  constructor() {
    toObservable(this.$year)
      .pipe(
        switchMap(() => this.#load()),
        takeUntilDestroyed(),
      )
      .subscribe();
    registerPullToRefresh(() => firstValueFrom(this.#load(), { defaultValue: null }));
  }

  protected saved() {
    this.$sheet.set(null);
    this.#load().subscribe();
  }

  protected withdraw(p: DuesPayment) {
    this.$busy.set(p.id);
    this.#api
      .withdrawPayment(p.id)
      .pipe(finalize(() => this.$busy.set(null)))
      .subscribe({
        next: () => {
          this.#toast.show('Retiraste el pago informado.', 'success');
          this.#load().subscribe();
        },
        error: (error) => {
          const { code, status, details } = readApiError(error);
          this.#toast.show(treasuryErrorText(code, status, details), 'error');
        },
      });
  }

  #load() {
    return this.#api.mine(this.$year()).pipe(
      tap((dues) => {
        this.$error.set(null);
        this.$dues.set(dues);
      }),
      catchError((error) => {
        const { code, status, details } = readApiError(error);
        this.$error.set(treasuryErrorText(code, status, details));
        return EMPTY;
      }),
    );
  }
}
