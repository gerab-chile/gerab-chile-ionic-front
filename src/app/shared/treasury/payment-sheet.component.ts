import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { readApiError } from 'src/app/core/utils';
import { ButtonComponent, ChipComponent, FieldComponent, FormSheetComponent, IconComponent, InputComponent, NoticeComponent, SelectComponent, ToastService } from 'src/ui';
import { DuesPayment, money, parseMoney, todayIso, TREASURY_FILE_MAX, TREASURY_FILE_TYPES, TreasuryAccount, treasuryErrorText } from './treasury';
import { TreasuryApi } from './treasury.api';

/**
 * El pago de cuotas: `treasuryId` nulo = «Informar un pago» del voluntario (con el comprobante obligatorio, queda por
 * confirmar); con `treasuryId` = «Registrar pago» del tesorero (con la cuenta donde entra, queda confirmado). El monto
 * sugerido es lo que debe y queda seleccionado; Enter guarda.
 */
export type PaymentTarget = Readonly<{ treasuryId: string | null; firefighterId?: string; name?: string; suggested: number; accounts?: readonly TreasuryAccount[] }>;

@Component({
  selector: 'app-dues-payment-sheet',
  imports: [ButtonComponent, ChipComponent, FieldComponent, FormSheetComponent, IconComponent, InputComponent, NoticeComponent, SelectComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-form-sheet [open]="!!$target()" [title]="$officer() ? 'Registrar pago' : 'Informar un pago'" [description]="$description()" (dismiss)="dismiss.emit()">
      <form id="dues-payment-form" class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); save()">
        <div class="grid grid-cols-2 gap-3">
          <app-field label="Monto" for="dues-amount" [error]="$amountError()" [hint]="$hint()">
            <input app-input mono id="dues-amount" inputmode="numeric" autocomplete="off" enterkeyhint="done" [value]="$amount()" [invalid]="!!$amountError()" (input)="$amount.set($any($event.target).value)" />
          </app-field>
          <app-field label="Pagado el" for="dues-paid-on">
            <input app-input id="dues-paid-on" type="date" [max]="today" [value]="$paidOn()" (input)="$paidOn.set($any($event.target).value)" />
          </app-field>
        </div>
        @if ($officer()) {
          <app-field label="Entra a la cuenta" for="dues-account">
            <select app-select id="dues-account" [value]="$accountId()" (change)="$accountId.set($any($event.target).value)">
              @for (a of $accounts(); track a.id) {
                <option [value]="a.id">{{ a.name }}</option>
              }
            </select>
          </app-field>
        }
        <div class="flex flex-wrap items-center gap-2">
          <button app-button type="button" variant="tonal" (click)="fileInput.click()">
            <app-icon name="camera" [size]="20" />
            {{ $file() ? 'Cambiar comprobante' : $officer() ? 'Comprobante (opcional)' : 'Foto o PDF del comprobante' }}
          </button>
          <input #fileInput type="file" class="sr-only" tabindex="-1" aria-hidden="true" accept="application/pdf,image/jpeg,image/png,image/webp" (change)="pick($any($event.target))" />
          @if ($file(); as file) {
            <app-chip><app-icon name="paperclip" [size]="14" />{{ file.name }}</app-chip>
          }
        </div>
        <app-field label="Nota (opcional)" for="dues-note">
          <input app-input id="dues-note" maxlength="300" autocomplete="off" [value]="$note()" (input)="$note.set($any($event.target).value)" />
        </app-field>
        @if ($error(); as error) {
          <app-notice variant="warning">{{ error }}</app-notice>
        }
      </form>
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="dismiss.emit()">Volver</button>
        <button app-button type="submit" form="dues-payment-form" [loading]="$saving()">{{ $officer() ? 'Registrar' : 'Informar' }}</button>
      </ng-container>
    </app-form-sheet>
  `,
})
export class DuesPaymentSheetComponent {
  readonly #api = inject(TreasuryApi);
  readonly #toast = inject(ToastService);

  readonly $target = input<PaymentTarget | null>(null, { alias: 'target' });
  readonly saved = output<DuesPayment>();
  readonly dismiss = output<void>();

  protected readonly today = todayIso();
  protected readonly $officer = computed(() => !!this.$target()?.treasuryId);
  protected readonly $accounts = computed(() => (this.$target()?.accounts ?? []).filter((a) => !a.archived));
  protected readonly $description = computed(() => {
    const target = this.$target();
    if (!target) return null;
    return target.treasuryId ? `${target.name ?? 'Voluntario'}. Salda los meses más antiguos.` : 'El tesorero lo confirma. Mientras tanto queda «por confirmar».';
  });
  protected readonly $hint = computed(() => {
    const suggested = this.$target()?.suggested ?? 0;
    return suggested ? `Debe ${money(suggested)}.` : 'Puedes adelantar meses.';
  });
  protected readonly $amount = signal('');
  protected readonly $paidOn = signal(todayIso());
  protected readonly $accountId = signal('');
  protected readonly $note = signal('');
  protected readonly $file = signal<File | null>(null);
  protected readonly $amountError = signal<string | null>(null);
  protected readonly $error = signal<string | null>(null);
  protected readonly $saving = signal(false);

  constructor() {
    effect(() => {
      const target = this.$target();
      if (!target) return;
      untracked(() => {
        this.$amount.set(target.suggested ? String(target.suggested) : '');
        this.$paidOn.set(todayIso());
        this.$accountId.set(this.$accounts().find((a) => a.kind === 'BANK')?.id ?? this.$accounts()[0]?.id ?? '');
        this.$note.set('');
        this.$file.set(null);
        this.$amountError.set(null);
        this.$error.set(null);
        // El monto sugerido queda seleccionado para cambiarlo con un toque.
        setTimeout(() => (document.getElementById('dues-amount') as HTMLInputElement | null)?.select(), 50);
      });
    });
  }

  protected pick(input: HTMLInputElement) {
    const file = input.files?.[0] ?? null;
    input.value = '';
    if (!file) return;
    if (!TREASURY_FILE_TYPES.includes(file.type)) return this.$error.set('Solo PDF, JPEG, PNG o WEBP.');
    if (file.size > TREASURY_FILE_MAX) return this.$error.set('El archivo pesa más de 10 MB.');
    this.$error.set(null);
    this.$file.set(file);
  }

  protected async save() {
    const target = this.$target();
    if (!target || this.$saving()) return;
    const amount = parseMoney(this.$amount());
    this.$amountError.set(amount && amount > 0 ? null : 'Escribe el monto.');
    if (!amount) return;
    if (!target.treasuryId && !this.$file()) return this.$error.set('Agrega el comprobante de la transferencia.');
    if (target.treasuryId && !this.$accountId()) return this.$error.set('Elige la cuenta.');
    this.$saving.set(true);
    this.$error.set(null);
    try {
      const file = this.$file();
      const fileId = file ? await this.#api.upload(file) : null;
      const note = this.$note().trim() || null;
      const saved = target.treasuryId
        ? await firstValueFrom(this.#api.recordPayment(target.treasuryId, { firefighterId: target.firefighterId!, amount, paidOn: this.$paidOn(), accountId: this.$accountId(), fileId, note }))
        : await firstValueFrom(this.#api.reportPayment({ amount, paidOn: this.$paidOn(), fileId: fileId!, note }));
      this.#toast.show(target.treasuryId ? `Registraste ${money(amount)}.` : 'Informaste el pago. Te avisamos cuando lo confirmen.', 'success');
      this.saved.emit(saved);
    } catch (error) {
      const { code, status, details } = readApiError(error);
      this.$error.set(treasuryErrorText(code, status, details));
    } finally {
      this.$saving.set(false);
    }
  }
}
