import { ChangeDetectionStrategy, Component, computed, effect, ElementRef, inject, input, output, signal, untracked, viewChild } from '@angular/core';
import { finalize } from 'rxjs';
import { WhoamiService } from 'src/app/core/services/whoami';
import { readApiError } from 'src/app/core/utils';
import { printSheet } from 'src/app/shared/service-record';
import {
  ButtonComponent,
  ChipComponent,
  FormSheetComponent,
  IconComponent,
  ListSkeletonComponent,
  NoticeComponent,
  PinPadComponent,
  PrintFieldComponent,
  PrintSignaturesComponent,
  PrintTableComponent,
  PrintTdComponent,
  PrintThComponent,
  PrintTrComponent,
  ToastService,
  TplPrintDocumentComponent,
} from 'src/ui';
import { dateTimeText, equipmentErrorText, Receipt, RECEIPT_KIND_LABEL } from './equipment';
import { EquipmentInventoryApi } from './equipment.api';

/**
 * El acta de entrega, devolución o cambio (contrato 50): las líneas con talla y N° de serie, quién entrega y quién
 * recibe, y si está firmada. «Firmar con mi PIN» abre el teclado del PIN de marcaje (el mismo del marcador y del parte);
 * «Imprimir acta» usa la plantilla de documentos del cuerpo con las firmas al pie.
 */
@Component({
  selector: 'app-receipt-sheet',
  imports: [
    ButtonComponent,
    ChipComponent,
    FormSheetComponent,
    IconComponent,
    ListSkeletonComponent,
    NoticeComponent,
    PinPadComponent,
    PrintFieldComponent,
    PrintSignaturesComponent,
    PrintTableComponent,
    PrintTdComponent,
    PrintThComponent,
    PrintTrComponent,
    TplPrintDocumentComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-form-sheet [open]="!!$receiptId()" [title]="$title()" [description]="$description()" [autofocus]="false" (dismiss)="dismiss.emit()">
      @if ($receipt(); as r) {
        @if ($signing()) {
          <p class="text-body text-center">{{ r.firefighter.name }}: escribe tu PIN de marcaje para firmar que {{ r.kind === 'RETURN' ? 'devolviste' : 'recibiste' }} este equipo.</p>
          @if ($error(); as error) {
            <app-notice variant="warning">{{ error }}</app-notice>
          }
          <app-pin-pad #pad action="Firmar" [busy]="$busy()" (entered)="sign($event)" (dismiss)="$signing.set(false)" />
        } @else {
          <div class="flex flex-wrap items-center gap-2">
            @if (r.signed) {
              <app-chip variant="success"><app-icon name="check" [size]="14" />Firmada el {{ when(r.signedAt) }}</app-chip>
            } @else {
              <app-chip variant="warning"><app-icon name="pen-line" [size]="14" />Por firmar</app-chip>
            }
            @if (r.warnings.includes('SIZE_MISMATCH')) {
              <app-chip variant="info"><app-icon name="ruler" [size]="14" />Una talla distinta a la registrada</app-chip>
            }
          </div>
          <ul class="border-border rounded-card flex flex-col border">
            @for (line of r.lines; track $index; let first = $first) {
              <li class="flex items-center gap-3 px-4 py-2" [class.border-t]="!first" [class.border-border]="!first">
                <app-icon [name]="line.direction === 'OUT' ? 'arrow-right' : 'arrow-left'" [size]="18" [class]="line.direction === 'OUT' ? 'text-success' : 'text-muted-foreground'" />
                <span class="flex min-w-0 grow flex-col">
                  <span class="text-body">{{ line.itemName }}{{ line.serial ? '' : ' · ' + line.quantity }}</span>
                  <span class="text-caption text-muted-foreground">{{ line.direction === 'OUT' ? 'Entrega' : 'Devuelve' }}{{ line.size ? ' · talla ' + line.size : '' }}{{ line.serial ? ' · N° ' + line.serial : '' }}</span>
                </span>
              </li>
            }
          </ul>
          <p class="text-caption text-muted-foreground">Entregó {{ r.deliveredBy ?? 'la compañía' }} el {{ when(r.deliveredAt) }}.{{ r.note ? ' Nota: ' + r.note : '' }}</p>
          @if ($error(); as error) {
            <app-notice variant="warning">{{ error }}</app-notice>
          }
        }
      } @else if ($error(); as error) {
        <app-notice variant="warning">{{ error }}</app-notice>
      } @else {
        <app-list-skeleton rows="3" label="Cargando el acta…" />
      }
      <ng-container sheetActions>
        @if ($signing()) {
          <button app-button type="button" variant="outline" (click)="$signing.set(false)">Volver</button>
        } @else {
          <button app-button type="button" variant="outline" [disabled]="!$receipt()" (click)="print()">
            <app-icon name="printer" [size]="20" />
            Imprimir acta
          </button>
          @if ($receipt() && !$receipt()!.signed && $canSign()) {
            <button app-button type="button" (click)="startSigning()">
              <app-icon name="pen-line" [size]="20" />
              Firmar con PIN
            </button>
          }
        }
      </ng-container>
    </app-form-sheet>

    <!-- Hoja para imprimir -->
    <div #sheet class="hidden">
      @if ($receipt(); as r) {
        <app-tpl-print-document [tenantName]="r.tenantName" [crestUrl]="$crestUrl()" [unit]="r.company.name" docType="Acta de equipo" [code]="r.number" [title]="'Acta de ' + kind(r).toLowerCase() + ' de equipo'" [subtitle]="r.firefighter.name">
          <div printMeta class="grid grid-cols-3 gap-2">
            <app-print-field label="Voluntario">{{ r.firefighter.name }}</app-print-field>
            <app-print-field label="N° de registro" mono>{{ r.firefighter.registryNumber ?? '—' }}</app-print-field>
            <app-print-field label="Fecha">{{ when(r.deliveredAt) }}</app-print-field>
          </div>
          <table app-print-table>
            <thead>
              <tr>
                <th app-print-th>Elemento</th>
                <th app-print-th>Talla</th>
                <th app-print-th>N° de serie</th>
                <th app-print-th class="text-right">Cantidad</th>
                <th app-print-th>Movimiento</th>
              </tr>
            </thead>
            <tbody>
              @for (line of r.lines; track $index) {
                <tr app-print-tr>
                  <td app-print-td>{{ line.itemName }}</td>
                  <td app-print-td>{{ line.size ?? '—' }}</td>
                  <td app-print-td class="font-mono">{{ line.serial ?? '—' }}</td>
                  <td app-print-td class="text-right font-mono">{{ line.quantity }}</td>
                  <td app-print-td>{{ line.direction === 'OUT' ? 'Entrega' : 'Devuelve' }}</td>
                </tr>
              }
            </tbody>
          </table>
          @if (r.note) {
            <p class="text-caption">Nota: {{ r.note }}</p>
          }
          <p class="text-caption">{{ r.signed ? 'Firmada con PIN de marcaje el ' + when(r.signedAt) + '.' : 'Por firmar.' }}</p>
          <app-print-signatures [signers]="[{ name: r.deliveredBy ?? '', role: 'Entrega' }, { name: r.firefighter.name, role: r.kind === 'RETURN' ? 'Devuelve' : 'Recibe' }]" />
        </app-tpl-print-document>
      }
    </div>
  `,
})
export class ReceiptSheetComponent {
  readonly #api = inject(EquipmentInventoryApi);
  readonly #toast = inject(ToastService);
  readonly #whoami = inject(WhoamiService);

  /** El acta a mostrar; `null` cierra la hoja. */
  readonly $receiptId = input<string | null>(null, { alias: 'receiptId' });
  /** El voluntario en su celular, o el oficial con el voluntario al lado. */
  readonly $canSign = input(true, { alias: 'canSign' });
  readonly signed = output<Receipt>();
  readonly dismiss = output<void>();

  protected readonly $receipt = signal<Receipt | null>(null);
  protected readonly $error = signal<string | null>(null);
  protected readonly $busy = signal(false);
  protected readonly $signing = signal(false);
  protected readonly $crestUrl = computed(() => this.#whoami.$whoami()?.user.tenantLogoUrl ?? null);
  protected readonly $title = computed(() => {
    const r = this.$receipt();
    return r ? `Acta ${r.number}` : 'Acta de equipo';
  });
  protected readonly $description = computed(() => {
    const r = this.$receipt();
    return r ? `${RECEIPT_KIND_LABEL[r.kind]} · ${r.firefighter.name}` : null;
  });
  private readonly pad = viewChild<PinPadComponent>('pad');
  private readonly sheet = viewChild<ElementRef<HTMLElement>>('sheet');

  constructor() {
    effect(() => {
      const id = this.$receiptId();
      untracked(() => {
        this.$receipt.set(null);
        this.$error.set(null);
        this.$signing.set(false);
        if (!id) return;
        this.#api.receipt(id).subscribe({
          next: (r) => this.$receipt.set(r),
          error: (error) => {
            const { code, status, details } = readApiError(error);
            this.$error.set(equipmentErrorText(code, status, details));
          },
        });
      });
    });
  }

  protected startSigning() {
    this.$error.set(null);
    this.$signing.set(true);
  }

  protected sign(pin: string) {
    const r = this.$receipt();
    if (!r || this.$busy()) return;
    this.$busy.set(true);
    this.$error.set(null);
    this.#api
      .sign(r.id, pin)
      .pipe(finalize(() => this.$busy.set(false)))
      .subscribe({
        next: (saved) => {
          this.$receipt.set(saved);
          this.$signing.set(false);
          this.#toast.show(`Acta ${saved.number} firmada.`, 'success');
          this.signed.emit(saved);
        },
        error: (error) => {
          const { code, status, details } = readApiError(error);
          this.pad()?.clear();
          this.$error.set(equipmentErrorText(code, status, details));
        },
      });
  }

  protected print() {
    const r = this.$receipt();
    if (r) printSheet(this.sheet()?.nativeElement.firstElementChild, `Acta ${r.number}`, { footer: true });
  }

  protected when = dateTimeText;
  protected kind = (r: Receipt) => RECEIPT_KIND_LABEL[r.kind];
}
