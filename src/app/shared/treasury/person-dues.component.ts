import { booleanAttribute, ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { ButtonComponent, ChipComponent, IconComponent, SectionLabelComponent, ToastService } from 'src/ui';
import { dayText, DUES_MONTH_TAG, DuesPayment, money, monthText, PAYMENT_TAG, PersonDues } from './treasury';
import { TreasuryApi } from './treasury.api';

/**
 * Las cuotas de una persona (contrato 51): lo que debe («Debes 3 meses ($15.000)» o «Estás al día»), cada mes del año
 * con su estado (texto e ícono), sus pagos con el comprobante y, en «Mis cuotas» (`self`), los datos para transferir.
 * En «Mis cuotas» se informa un pago y se retira uno por confirmar; el tesorero (`officer`) registra pagos, exime y anula.
 */
@Component({
  selector: 'app-person-dues',
  imports: [ButtonComponent, ChipComponent, IconComponent, SectionLabelComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-3' },
  template: `
    @let dues = $dues();
    <section class="rounded-card flex flex-wrap items-center gap-3 p-4" [class]="dues.owed.months ? 'bg-warning-muted' : 'bg-success-muted'" aria-labelledby="dues-owed">
      <app-icon [name]="dues.owed.months ? 'circle-alert' : 'circle-check'" [size]="22" [class]="dues.owed.months ? 'text-warning' : 'text-success'" />
      <span class="flex grow flex-col">
        <b id="dues-owed" class="text-body-lg">{{ $self() ? dues.owedText : owedOther() }}</b>
        <span class="text-caption text-muted-foreground">Cuota mensual: {{ money(dues.monthlyAmount) }}</span>
      </span>
      @if ($self() && $canPay()) {
        <button app-button type="button" (click)="report.emit()">
          <app-icon name="upload" [size]="20" />
          Informar un pago
        </button>
      }
      @if ($officer()) {
        <button app-button type="button" (click)="record.emit()">
          <app-icon name="banknote" [size]="20" />
          Registrar pago
        </button>
        <button app-button type="button" variant="tonal" [disabled]="!$pendingMonths().length" (click)="exempt.emit($pendingMonths())">Eximir</button>
      }
    </section>

    <app-section-label>{{ dues.year }}</app-section-label>
    @if (dues.months.length) {
      <ul class="grid grid-cols-2 gap-2 @md:grid-cols-3 @2xl:grid-cols-4" aria-label="Meses">
        @for (m of dues.months; track m.month) {
          <li class="bg-card border-border rounded-tile material:border-0 material:shadow-xs flex flex-col gap-1 border p-3">
            <span class="text-body font-bold capitalize">{{ month(m.month) }}</span>
            <app-chip class="self-start" [variant]="tag(m.status).tone"><app-icon [name]="tag(m.status).icon" [size]="14" />{{ tag(m.status).label }}</app-chip>
            <span class="text-caption text-muted-foreground">
              {{ money(m.amount) }}{{ m.status === 'PENDING' && m.paidAmount ? ' · abonado ' + money(m.paidAmount) : '' }}{{ m.paidOn ? ' · ' + day(m.paidOn) : '' }}{{ m.reason ? ' · ' + m.reason : '' }}
            </span>
          </li>
        }
      </ul>
    } @else {
      <p class="text-body text-muted-foreground">Sin cuotas este año.</p>
    }

    <app-section-label>{{ $self() ? 'Mis pagos' : 'Pagos' }}</app-section-label>
    <ul class="bg-card border-border rounded-card material:border-0 material:shadow-xs flex flex-col border">
      @for (p of $payments(); track p.id; let first = $first) {
        <li class="flex flex-wrap items-center gap-2 px-4 py-2" [class.border-t]="!first" [class.border-border]="!first">
          <span class="flex min-w-0 grow basis-48 flex-col">
            <span class="text-body"><b>{{ money(p.amount) }}</b> · {{ day(p.paidOn) }}</span>
            <span class="text-caption text-muted-foreground">{{ months(p) }}{{ p.decisionNote ? ' · ' + p.decisionNote : '' }}</span>
          </span>
          <app-chip [variant]="payment(p).tone"><app-icon [name]="payment(p).icon" [size]="14" />{{ payment(p).label }}</app-chip>
          @if (p.file) {
            <button app-button type="button" variant="text" (click)="openFile(p)">
              <app-icon name="paperclip" [size]="18" />
              Comprobante
            </button>
          }
          @if ($self() && p.status === 'TO_CONFIRM') {
            <button app-button type="button" variant="text" [loading]="$busy() === p.id" (click)="withdraw.emit(p)">Retirar</button>
          }
          @if ($officer() && p.status === 'CONFIRMED') {
            <button app-button type="button" variant="text" (click)="voidPayment.emit(p)">Anular</button>
          }
        </li>
      } @empty {
        <li class="text-body text-muted-foreground px-4 py-3">Sin pagos este año.</li>
      }
    </ul>

    @if ($self() && dues.transferInfo; as info) {
      <section class="bg-card border-border rounded-card material:border-0 material:shadow-xs flex flex-col gap-1 border p-4" aria-labelledby="transfer-info">
        <app-section-label id="transfer-info">Para transferir</app-section-label>
        @if (info.holder) {
          <span class="text-body">{{ info.holder }}</span>
        }
        @if (info.rut) {
          <span class="text-body">RUT <span class="font-mono">{{ info.rut }}</span></span>
        }
        <span class="text-body">{{ bankLine(info) }}</span>
        @if (info.accountNumber) {
          <span class="text-body">N° <span class="font-mono">{{ info.accountNumber }}</span></span>
        }
        @if (info.email) {
          <span class="text-body">{{ info.email }}</span>
        }
        <button app-button type="button" variant="text" class="self-start" (click)="copy(info)">
          <app-icon name="copy" [size]="18" />
          Copiar los datos
        </button>
      </section>
    }
  `,
})
export class PersonDuesComponent {
  readonly #api = inject(TreasuryApi);
  readonly #toast = inject(ToastService);

  readonly $dues = input.required<PersonDues>({ alias: 'dues' });
  readonly $self = input(false, { alias: 'self', transform: booleanAttribute });
  readonly $officer = input(false, { alias: 'officer', transform: booleanAttribute });
  readonly $busy = input<string | null>(null, { alias: 'busy' });
  readonly report = output<void>();
  readonly record = output<void>();
  readonly exempt = output<readonly string[]>();
  readonly withdraw = output<DuesPayment>();
  readonly voidPayment = output<DuesPayment>();

  /** Sin tesorería en su compañía no hay a quién pagar. */
  protected readonly $canPay = computed(() => !!this.$dues().treasuryId);
  protected readonly $pendingMonths = computed(() => this.$dues().months.filter((m) => m.status === 'PENDING').map((m) => m.month));
  protected readonly $payments = computed(() => [...this.$dues().payments].sort((a, b) => Number(b.status === 'TO_CONFIRM') - Number(a.status === 'TO_CONFIRM') || b.paidOn.localeCompare(a.paidOn)));

  protected owedOther(): string {
    const owed = this.$dues().owed;
    return owed.months ? `Debe ${owed.months} ${owed.months === 1 ? 'mes' : 'meses'} (${money(owed.amount)})` : 'Está al día';
  }

  protected async openFile(p: DuesPayment) {
    const url = await this.#api.fileUrl(p.file).catch(() => null);
    if (url) window.open(url, '_blank', 'noopener');
    else this.#toast.show('No pudimos abrir el comprobante.', 'error');
  }

  protected async copy(info: NonNullable<PersonDues['transferInfo']>) {
    const text = [info.holder, info.rut ? `RUT ${info.rut}` : null, info.bank, info.accountType, info.accountNumber, info.email].filter(Boolean).join('\n');
    try {
      await navigator.clipboard.writeText(text);
      this.#toast.show('Datos copiados.', 'success');
    } catch {
      this.#toast.show('No se pudo copiar.', 'error');
    }
  }

  protected bankLine = (info: NonNullable<PersonDues['transferInfo']>) => [info.bank, info.accountType].filter((v) => !!v).join(' · ');
  protected money = money;
  protected day = dayText;
  protected month = monthText;
  protected months = (p: DuesPayment) => (p.months.length ? p.months.map(monthText).join(', ') : 'Sin meses');
  protected tag = (status: keyof typeof DUES_MONTH_TAG) => DUES_MONTH_TAG[status];
  protected payment = (p: DuesPayment) => PAYMENT_TAG[p.status];
}
