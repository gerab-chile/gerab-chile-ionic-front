import { ChangeDetectionStrategy, Component, computed, effect, ElementRef, inject, input, signal, untracked, viewChild } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { catchError, combineLatest, EMPTY, finalize, switchMap, tap } from 'rxjs';
import { ActivatedRoute } from '@angular/router';
import { WhoamiService } from 'src/app/core/services/whoami';
import { AfterFireApi, afterFireErrorText, incidentLabel } from 'src/app/shared/after-fire';
import { OperationsApi } from 'src/app/core/api/operations';
import { updateTreasuryMovementIncident } from 'src/app/core/api/operations/functions';
import { readApiError } from 'src/app/core/utils';
import { saveFile } from 'src/app/modules/dispatch/data-access/fleet.api';
import { NoteSheetComponent, NoteSheetRequest, printSheet } from 'src/app/shared/service-record';
import {
  dayText,
  DOCUMENT_KINDS,
  DocumentKind,
  documentText,
  Fund,
  money,
  monthLong,
  Movement,
  parseMoney,
  thisMonth,
  todayIso,
  Treasury,
  TREASURY_FILE_MAX,
  TREASURY_FILE_TYPES,
  TreasuryAccount,
  TreasuryApi,
  TreasuryCategory,
  treasuryErrorText,
} from 'src/app/shared/treasury';
import {
  ButtonComponent,
  ChipComponent,
  EmptyStateComponent,
  FieldComponent,
  FormSheetComponent,
  IconButtonComponent,
  IconComponent,
  InputComponent,
  ListSkeletonComponent,
  NoticeComponent,
  PrintFieldComponent,
  PrintTableComponent,
  PrintTdComponent,
  PrintThComponent,
  PrintTrComponent,
  SegmentedComponent,
  SegmentedOption,
  SelectComponent,
  TableCardComponent,
  TableComponent,
  TdComponent,
  ThComponent,
  ToastService,
  ToggleComponent,
  TplPrintDocumentComponent,
  TrComponent,
} from 'src/ui';

type Kind = 'IN' | 'OUT' | 'TRANSFER';
interface Form {
  kind: Kind;
  accountId: string;
  toAccountId: string;
  amount: string;
  occurredOn: string;
  categoryId: string;
  description: string;
  counterparty: string;
  documentKind: DocumentKind | '';
  documentNumber: string;
  fundId: string;
  /** Contrato 56: el incendio al que pertenece el gasto (opcional). */
  incidentId: string;
}

/**
 * Movimientos de la tesorería (contrato 51): la lista del mes con filtros por cuenta, categoría y «sin comprobante», y
 * el saldo después de cada uno al elegir una cuenta. «Nuevo movimiento» (ingreso, egreso o traspaso, con la cámara lista
 * para la boleta), «Completar comprobante» (también en un mes cerrado) y «Anular» con motivo. El libro del mes se
 * imprime con la plantilla del cuerpo y se exporta a planilla.
 */
@Component({
  selector: 'app-movements-panel',
  imports: [
    ButtonComponent,
    ChipComponent,
    EmptyStateComponent,
    FieldComponent,
    FormSheetComponent,
    IconButtonComponent,
    IconComponent,
    InputComponent,
    ListSkeletonComponent,
    NoteSheetComponent,
    NoticeComponent,
    PrintFieldComponent,
    PrintTableComponent,
    PrintTdComponent,
    PrintThComponent,
    PrintTrComponent,
    SegmentedComponent,
    SelectComponent,
    TableCardComponent,
    TableComponent,
    TdComponent,
    ThComponent,
    ToggleComponent,
    TplPrintDocumentComponent,
    TrComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-3.5' },
  template: `
    <div class="flex flex-wrap items-end gap-3">
      <app-field label="Mes" for="mv-month">
        <input app-input id="mv-month" type="month" [max]="current" [value]="$month()" (input)="$month.set($any($event.target).value || $month())" />
      </app-field>
      <app-field label="Cuenta" for="mv-account">
        <select app-select id="mv-account" [value]="$accountId()" (change)="$accountId.set($any($event.target).value)">
          <option value="">Todas</option>
          @for (a of $accounts(); track a.id) {
            <option [value]="a.id">{{ a.name }}</option>
          }
        </select>
      </app-field>
      <app-field label="Categoría" for="mv-category">
        <select app-select id="mv-category" [value]="$categoryId()" (change)="$categoryId.set($any($event.target).value)">
          <option value="">Todas</option>
          @for (c of $categories(); track c.id) {
            <option [value]="c.id">{{ c.name }}</option>
          }
        </select>
      </app-field>
      <div class="min-h-touch text-body flex items-center gap-2">
        <app-toggle ariaLabel="Sin comprobante" [checked]="$withoutFileOnly()" (changed)="$withoutFileOnly.set($event)" />
        Sin comprobante
      </div>
      <div class="min-h-touch text-body flex items-center gap-2">
        <app-toggle ariaLabel="Ver anulados" [checked]="$includeVoided()" (changed)="$includeVoided.set($event)" />
        Ver anulados
      </div>
    </div>
    <div class="flex flex-wrap items-center gap-2">
      <span class="grow"></span>
      @if ($treasury().canManage) {
        <button app-button type="button" (click)="open('OUT')">
          <app-icon name="plus" [size]="20" />
          Nuevo movimiento
        </button>
      }
      <button app-button type="button" variant="tonal" [loading]="$exporting()" (click)="export()">
        <app-icon name="download" [size]="20" />
        Exportar a planilla
      </button>
      <button app-button type="button" variant="tonal" [disabled]="!$movements()?.length" (click)="print()">
        <app-icon name="printer" [size]="20" />
        Imprimir libro
      </button>
    </div>
    @if ($error(); as error) {
      <app-notice variant="warning">{{ error }}</app-notice>
    }
    @if ($movements(); as list) {
      @if (list.length) {
        <div app-table-card>
          <table app-table>
            <thead>
              <tr>
                <th app-th>Fecha</th>
                <th app-th>Detalle</th>
                <th app-th>Cuenta</th>
                <th app-th class="text-right">Monto</th>
                @if ($accountId()) {
                  <th app-th class="text-right">Saldo</th>
                }
                <th app-th><span class="sr-only">Acciones</span></th>
              </tr>
            </thead>
            <tbody>
              @for (m of list; track m.id) {
                <tr app-tr [class.opacity-60]="!!m.voided">
                  <td app-td class="font-mono whitespace-nowrap">{{ day(m.occurredOn) }}</td>
                  <td app-td>
                    <span class="flex flex-col">
                      <b>{{ m.description }}</b>
                      <span class="text-caption text-muted-foreground">{{ m.category.name }}{{ m.counterparty || m.firefighter ? ' · ' + (m.firefighter?.name ?? m.counterparty) : '' }}{{ doc(m) ? ' · ' + doc(m) : '' }}{{ m.fund ? ' · fondo ' + m.fund.name : '' }}{{ m.incident ? ' · incendio N° ' + m.incident.number : '' }}</span>
                      @if (m.voided) {
                        <span class="text-caption text-accent">Anulado: {{ m.voided.reason }}</span>
                      } @else if (!m.file && m.direction === 'OUT') {
                        <span class="text-caption text-warning inline-flex items-center gap-1"><app-icon name="paperclip" [size]="14" />Sin comprobante</span>
                      }
                    </span>
                  </td>
                  <td app-td>{{ m.account.name }}</td>
                  <td app-td class="text-right font-mono whitespace-nowrap" [class.text-success]="m.direction === 'IN'">{{ m.direction === 'IN' ? '+' : '−' }}{{ money(m.amount) }}</td>
                  @if ($accountId()) {
                    <td app-td class="text-right font-mono">{{ m.balanceAfter === null ? '' : money(m.balanceAfter) }}</td>
                  }
                  <td app-td>
                    <span class="flex justify-end gap-1">
                      @if (m.file) {
                        <button app-icon-button type="button" variant="ghost" icon="paperclip" [label]="'Ver comprobante de ' + m.description" [attr.aria-label]="'Ver comprobante de ' + m.description" (click)="openFile(m)"></button>
                      }
                      @if ($treasury().canManage && !m.voided) {
                        <button app-icon-button type="button" variant="ghost" icon="receipt" [label]="'Comprobante de ' + m.description" [attr.aria-label]="'Comprobante de ' + m.description" (click)="openReceipt(m)"></button>
                        @if (m.direction === 'OUT' && $incidentOptions().length) {
                          <button app-icon-button type="button" variant="ghost" icon="flame" [label]="'Emergencia de ' + m.description" [attr.aria-label]="'Emergencia de ' + m.description" (click)="openIncident(m)"></button>
                        }
                        @if (m.kind !== 'DUES_PAYMENT') {
                          <button app-icon-button type="button" variant="ghost" icon="ban" [label]="'Anular ' + m.description" [attr.aria-label]="'Anular ' + m.description" (click)="$voiding.set(m)"></button>
                        }
                      }
                    </span>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
        <p class="text-caption text-muted-foreground">Entró {{ money($totals().in) }} · salió {{ money($totals().out) }}{{ $accountId() ? '' : ' · elige una cuenta para ver el saldo después de cada movimiento' }}.</p>
      } @else {
        <app-empty-state icon="receipt" title="Sin movimientos" [description]="$withoutFileOnly() ? 'Todo tiene su comprobante.' : 'Registra los ingresos y egresos del mes.'" />
      }
    } @else if (!$error()) {
      <app-list-skeleton rows="6" label="Cargando los movimientos…" />
    }

    <!-- Nuevo movimiento -->
    <app-form-sheet [open]="!!$form()" title="Nuevo movimiento" [autofocus]="false" (dismiss)="$form.set(null)">
      @if ($form(); as form) {
        <form id="movement-form" class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); save()">
          <app-segmented class="w-full" label="Tipo" [options]="kinds" [value]="form.kind" (valueChange)="setKind($event)" />
          <div class="grid grid-cols-2 gap-3">
            <app-field label="Monto" for="mv-amount">
              <input app-input mono id="mv-amount" inputmode="numeric" autocomplete="off" [value]="form.amount" (input)="patch({ amount: $any($event.target).value })" />
            </app-field>
            <app-field label="Fecha" for="mv-date">
              <input app-input id="mv-date" type="date" [max]="today" [value]="form.occurredOn" (input)="patch({ occurredOn: $any($event.target).value })" />
            </app-field>
          </div>
          <div class="grid gap-3 @md:grid-cols-2">
            <app-field [label]="form.kind === 'TRANSFER' ? 'Desde la cuenta' : 'Cuenta'" for="mv-form-account">
              <select app-select id="mv-form-account" [value]="form.accountId" (change)="patch({ accountId: $any($event.target).value })">
                @for (a of $accounts(); track a.id) {
                  <option [value]="a.id">{{ a.name }} · {{ money(a.balance) }}</option>
                }
              </select>
            </app-field>
            @if (form.kind === 'TRANSFER') {
              <app-field label="Hacia la cuenta" for="mv-form-to" hint="También de otra tesorería: un aporte.">
                <select app-select id="mv-form-to" [value]="form.toAccountId" (change)="patch({ toAccountId: $any($event.target).value })">
                  <option value="">Elegir…</option>
                  @for (a of $targets(); track a.id) {
                    <option [value]="a.id">{{ a.label }}</option>
                  }
                </select>
              </app-field>
            } @else {
              <app-field label="Categoría" for="mv-form-category">
                <select app-select id="mv-form-category" [value]="form.categoryId" (change)="patch({ categoryId: $any($event.target).value })">
                  <option value="">Elegir…</option>
                  @for (c of $formCategories(); track c.id) {
                    <option [value]="c.id">{{ c.name }}</option>
                  }
                </select>
              </app-field>
            }
          </div>
          <app-field label="Descripción" for="mv-description" [hint]="form.kind === 'OUT' ? 'Por ejemplo: bencina B-1, cuenta de la luz.' : ''">
            <input app-input id="mv-description" maxlength="200" autocomplete="off" [value]="form.description" (input)="patch({ description: $any($event.target).value })" />
          </app-field>
          @if (form.kind !== 'TRANSFER') {
            <app-field [label]="form.kind === 'IN' ? 'Quién pagó (opcional)' : 'A quién se le pagó (opcional)'" for="mv-counterparty">
              <input app-input id="mv-counterparty" maxlength="120" autocomplete="off" [value]="form.counterparty" (input)="patch({ counterparty: $any($event.target).value })" />
            </app-field>
            <div class="grid grid-cols-2 gap-3">
              <app-field label="Documento" for="mv-doc-kind">
                <select app-select id="mv-doc-kind" [value]="form.documentKind" (change)="patch({ documentKind: $any($event.target).value })">
                  <option value="">Sin documento</option>
                  @for (d of docKinds; track d.value) {
                    <option [value]="d.value">{{ d.label }}</option>
                  }
                </select>
              </app-field>
              <app-field label="N° de documento" for="mv-doc-number">
                <input app-input mono id="mv-doc-number" maxlength="40" autocomplete="off" enterkeyhint="done" [value]="form.documentNumber" (input)="patch({ documentNumber: $any($event.target).value })" />
              </app-field>
            </div>
            @if (form.kind === 'OUT' && $incidentOptions().length) {
              <app-field label="Emergencia (opcional)" for="mv-incident" hint="El gasto sale en el informe del incendio y en la solicitud de reembolso.">
                <select app-select id="mv-incident" [value]="form.incidentId" (change)="patch({ incidentId: $any($event.target).value })">
                  <option value="">Ninguna</option>
                  @for (i of $incidentOptions(); track i.id) {
                    <option [value]="i.id" [selected]="form.incidentId === i.id">{{ i.label }}</option>
                  }
                </select>
              </app-field>
            }
            @if (form.kind === 'OUT' && $funds().length) {
              <app-field label="Se rinde con el fondo (opcional)" for="mv-fund" hint="Para rendirlo, necesita comprobante.">
                <select app-select id="mv-fund" [value]="form.fundId" (change)="patch({ fundId: $any($event.target).value })">
                  <option value="">No se rinde</option>
                  @for (f of $funds(); track f.id) {
                    <option [value]="f.id">{{ f.name }} · quedan {{ money(f.totals.available) }}</option>
                  }
                </select>
              </app-field>
            }
            <div class="flex flex-wrap items-center gap-2">
              <button app-button type="button" variant="tonal" (click)="fileInput.click()">
                <app-icon name="camera" [size]="20" />
                {{ $file() ? 'Cambiar comprobante' : 'Foto o PDF del comprobante' }}
              </button>
              <input #fileInput type="file" class="sr-only" tabindex="-1" aria-hidden="true" accept="application/pdf,image/jpeg,image/png,image/webp" (change)="pick($any($event.target))" />
              @if ($file(); as file) {
                <app-chip><app-icon name="paperclip" [size]="14" />{{ file.name }}</app-chip>
              }
            </div>
          }
          @if ($sheetError(); as error) {
            <app-notice variant="warning">{{ error }}</app-notice>
          }
        </form>
      }
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$form.set(null)">Volver</button>
        <button app-button type="submit" form="movement-form" [loading]="$saving()">Registrar</button>
      </ng-container>
    </app-form-sheet>

    <!-- Contrato 56: unir un gasto que ya existe a un incendio, o soltarlo. -->
    <app-form-sheet [open]="!!$linking()" title="Emergencia del gasto" [description]="$linking()?.description ?? null" (dismiss)="$linking.set(null)">
      <app-field label="Emergencia" for="mv-link-incident">
        <select app-select id="mv-link-incident" [value]="$linkIncidentId()" (change)="$linkIncidentId.set($any($event.target).value)">
          <option value="">Ninguna</option>
          @for (i of $incidentOptions(); track i.id) {
            <option [value]="i.id" [selected]="$linkIncidentId() === i.id">{{ i.label }}</option>
          }
        </select>
      </app-field>
      <ng-container sheetActions>
        <button app-button variant="outline" type="button" (click)="$linking.set(null)">Cancelar</button>
        <button app-button type="button" [loading]="$saving()" (click)="saveIncident()">Guardar</button>
      </ng-container>
    </app-form-sheet>

    <!-- Completar comprobante -->
    <app-form-sheet [open]="!!$receiptFor()" title="Comprobante" [description]="$receiptFor()?.description ?? null" (dismiss)="$receiptFor.set(null)">
      <form id="receipt-form" class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); saveReceipt()">
        <div class="grid grid-cols-2 gap-3">
          <app-field label="Documento" for="rc-kind">
            <select app-select id="rc-kind" [value]="$receiptKind()" (change)="$receiptKind.set($any($event.target).value)">
              <option value="">Sin documento</option>
              @for (d of docKinds; track d.value) {
                <option [value]="d.value">{{ d.label }}</option>
              }
            </select>
          </app-field>
          <app-field label="N° de documento" for="rc-number">
            <input app-input mono id="rc-number" maxlength="40" autocomplete="off" enterkeyhint="done" [value]="$receiptNumber()" (input)="$receiptNumber.set($any($event.target).value)" />
          </app-field>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <button app-button type="button" variant="tonal" (click)="receiptInput.click()">
            <app-icon name="camera" [size]="20" />
            {{ $file() ? 'Cambiar archivo' : 'Foto o PDF' }}
          </button>
          <input #receiptInput type="file" class="sr-only" tabindex="-1" aria-hidden="true" accept="application/pdf,image/jpeg,image/png,image/webp" (change)="pick($any($event.target))" />
          @if ($file(); as file) {
            <app-chip><app-icon name="paperclip" [size]="14" />{{ file.name }}</app-chip>
          }
        </div>
        @if ($sheetError(); as error) {
          <app-notice variant="warning">{{ error }}</app-notice>
        }
      </form>
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$receiptFor.set(null)">Volver</button>
        <button app-button type="submit" form="receipt-form" [loading]="$saving()">Guardar</button>
      </ng-container>
    </app-form-sheet>

    <app-note-sheet [request]="$voidRequest()" [busy]="$saving()" (send)="voidMovement($event)" (dismiss)="$voiding.set(null)" />

    <!-- Libro del mes para imprimir -->
    <div #sheet class="hidden">
      @if ($movements(); as list) {
        <app-tpl-print-document [tenantName]="$tenantName()" [crestUrl]="$crestUrl()" [unit]="$treasury().name" docType="Libro de tesorería" [code]="long($month())" [codeMono]="false" title="Libro de movimientos" [subtitle]="$accountName()">
          <div printMeta class="grid grid-cols-3 gap-2">
            <app-print-field label="Entró" mono>{{ money($totals().in) }}</app-print-field>
            <app-print-field label="Salió" mono>{{ money($totals().out) }}</app-print-field>
            <app-print-field label="Movimientos" mono>{{ list.length }}</app-print-field>
          </div>
          <table app-print-table>
            <thead>
              <tr>
                <th app-print-th>Fecha</th>
                <th app-print-th>Detalle</th>
                <th app-print-th>Categoría</th>
                <th app-print-th>Documento</th>
                <th app-print-th class="text-right">Ingreso</th>
                <th app-print-th class="text-right">Egreso</th>
              </tr>
            </thead>
            <tbody>
              @for (m of list; track m.id) {
                <tr app-print-tr>
                  <td app-print-td class="font-mono whitespace-nowrap">{{ day(m.occurredOn) }}</td>
                  <td app-print-td>{{ m.description }}{{ m.voided ? ' (anulado)' : '' }}</td>
                  <td app-print-td>{{ m.category.name }}</td>
                  <td app-print-td>{{ doc(m) || '—' }}</td>
                  <td app-print-td class="text-right font-mono">{{ m.direction === 'IN' ? money(m.amount) : '' }}</td>
                  <td app-print-td class="text-right font-mono">{{ m.direction === 'OUT' ? money(m.amount) : '' }}</td>
                </tr>
              }
            </tbody>
          </table>
        </app-tpl-print-document>
      }
    </div>
  `,
})
export class MovementsPanelComponent {
  readonly #api = inject(TreasuryApi);
  readonly #toast = inject(ToastService);
  readonly #whoami = inject(WhoamiService);

  readonly $treasury = input.required<Treasury>({ alias: 'treasury' });
  readonly $refresh = input(0, { alias: 'refresh' });
  /** Desde el resumen: abrir con «Sin comprobante». */
  readonly $withoutFile = input(false, { alias: 'withoutFile' });

  protected readonly current = thisMonth();
  protected readonly today = todayIso();
  protected readonly docKinds = DOCUMENT_KINDS;
  protected readonly kinds: SegmentedOption<Kind>[] = [
    { value: 'OUT', label: 'Egreso' },
    { value: 'IN', label: 'Ingreso' },
    { value: 'TRANSFER', label: 'Traspaso' },
  ];
  protected readonly $month = signal(thisMonth());
  protected readonly $accountId = signal('');
  protected readonly $categoryId = signal('');
  protected readonly $withoutFileOnly = signal(false);
  protected readonly $includeVoided = signal(false);
  protected readonly $movements = signal<readonly Movement[] | null>(null);
  protected readonly $accounts = signal<readonly TreasuryAccount[]>([]);
  protected readonly $categories = signal<readonly TreasuryCategory[]>([]);
  protected readonly $funds = signal<readonly Fund[]>([]);
  /** Cuentas de destino de un traspaso: las propias y, para aportes, las de las otras tesorerías que veo. */
  protected readonly $targets = signal<readonly { id: string; label: string }[]>([]);
  protected readonly $error = signal<string | null>(null);
  protected readonly $exporting = signal(false);
  protected readonly $saving = signal(false);
  protected readonly $sheetError = signal<string | null>(null);
  protected readonly $form = signal<Form | null>(null);
  protected readonly $file = signal<File | null>(null);
  protected readonly $receiptFor = signal<Movement | null>(null);
  protected readonly $receiptKind = signal<DocumentKind | ''>('');
  protected readonly $receiptNumber = signal('');
  protected readonly $voiding = signal<Movement | null>(null);
  protected readonly $voidRequest = computed<NoteSheetRequest | null>(() => {
    const m = this.$voiding();
    return m ? { title: 'Anular el movimiento', description: `${m.description} · ${money(m.amount)}.${m.transferGroupId ? ' Se anulan las dos partes del traspaso.' : ''} Queda en el historial.`, label: 'Motivo', required: true, confirm: 'Anular', variant: 'destructive' } : null;
  });
  protected readonly $formCategories = computed(() => {
    const kind = this.$form()?.kind;
    return this.$categories().filter((c) => !c.archived && !c.systemCode && (c.kind === 'BOTH' || (kind === 'IN' ? c.kind === 'INCOME' : c.kind === 'EXPENSE')));
  });
  protected readonly $totals = computed(() => {
    const live = (this.$movements() ?? []).filter((m) => !m.voided);
    return { in: live.filter((m) => m.direction === 'IN').reduce((n, m) => n + m.amount, 0), out: live.filter((m) => m.direction === 'OUT').reduce((n, m) => n + m.amount, 0) };
  });
  protected readonly $accountName = computed(() => this.$accounts().find((a) => a.id === this.$accountId())?.name ?? 'Todas las cuentas');
  protected readonly $tenantName = computed(() => this.#whoami.$whoami()?.user.tenantName ?? '');
  protected readonly $crestUrl = computed(() => this.#whoami.$whoami()?.user.tenantLogoUrl ?? null);
  private readonly sheet = viewChild<ElementRef<HTMLElement>>('sheet');
  readonly #reload = signal(0);
  readonly #operations = inject(OperationsApi);
  /** Contrato 56: los incendios forestales de los últimos 6 meses, para «Emergencia (opcional)». */
  protected readonly $incidentOptions = signal<readonly { id: string; label: string }[]>([]);
  protected readonly $linking = signal<Movement | null>(null);
  protected readonly $linkIncidentId = signal('');
  /** `?incident=` desde «Agregar gasto» del informe del incendio: abre el egreso con la emergencia puesta. */
  readonly #fromIncident = inject(ActivatedRoute).snapshot.queryParamMap.get('incident');

  constructor() {
    const since = new Date(Date.now() - 183 * 86_400_000).toISOString().slice(0, 10);
    inject(AfterFireApi)
      .reports({ from: since })
      .subscribe({
        next: (rows) => this.$incidentOptions.set(rows.map((r) => ({ id: r.incidentId, label: `Incendio ${incidentLabel(r.number, r.isDrill)}${r.address ? ' · ' + r.address : ''}` }))),
        error: () => undefined,
      });
    let pending = this.#fromIncident;
    effect(() => {
      if (!pending || !this.$accounts().length || !this.$treasury().canManage) return;
      const incidentId = pending;
      pending = null;
      untracked(() => {
        this.open('OUT');
        this.patch({ incidentId });
      });
    });
    effect(() => {
      const value = this.$withoutFile();
      untracked(() => this.$withoutFileOnly.set(value));
    });
    toObservable(this.$treasury)
      .pipe(takeUntilDestroyed())
      .subscribe((treasury) => {
        this.$accountId.set('');
        this.#api.accounts(treasury.id).subscribe({ next: (list) => this.$accounts.set(list.filter((a) => !a.archived)), error: () => this.$accounts.set([]) });
        this.#api.funds(treasury.id, 'OPEN').subscribe({ next: (list) => this.$funds.set(list), error: () => this.$funds.set([]) });
      });
    this.#api.categories().subscribe({ next: (list) => this.$categories.set([...list].sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name, 'es'))), error: () => undefined });
    combineLatest([
      toObservable(this.$treasury),
      toObservable(this.$month),
      toObservable(this.$accountId),
      toObservable(this.$categoryId),
      toObservable(this.$withoutFileOnly),
      toObservable(this.$includeVoided),
      toObservable(this.$refresh),
      toObservable(this.#reload),
    ])
      .pipe(
        switchMap(([treasury, month, accountId, categoryId, withoutFile, includeVoided]) =>
          this.#api.movements(treasury.id, { month, accountId, categoryId, withoutFile, includeVoided }).pipe(
            tap((list) => {
              this.$error.set(null);
              this.$movements.set([...list].sort((a, b) => b.occurredOn.localeCompare(a.occurredOn) || b.createdAt.localeCompare(a.createdAt)));
            }),
            catchError((error) => {
              this.#fail(error);
              return EMPTY;
            }),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe();
  }

  protected openIncident(m: Movement) {
    this.$linkIncidentId.set(m.incident?.id ?? '');
    this.$linking.set(m);
  }

  protected saveIncident() {
    const m = this.$linking();
    if (!m || this.$saving()) return;
    this.$saving.set(true);
    this.#operations
      .invoke(updateTreasuryMovementIncident, { id: m.id, body: { incidentId: this.$linkIncidentId() || null } })
      .pipe(finalize(() => this.$saving.set(false)))
      .subscribe({
        next: () => {
          this.$linking.set(null);
          this.#toast.show(this.$linkIncidentId() ? 'Gasto unido al incendio.' : 'Gasto separado del incendio.', 'success');
          this.#reload.update((n) => n + 1);
        },
        error: (error: unknown) => this.#toast.show(afterFireErrorText(error), 'error'),
      });
  }

  protected open(kind: Kind) {
    this.$sheetError.set(null);
    this.$file.set(null);
    const accounts = this.$accounts();
    const cash = accounts.find((a) => a.kind === 'CASH');
    this.$form.set({
      kind,
      accountId: (kind === 'OUT' ? cash?.id : null) ?? accounts.find((a) => a.kind === 'BANK')?.id ?? accounts[0]?.id ?? '',
      toAccountId: '',
      amount: '',
      occurredOn: todayIso(),
      categoryId: '',
      description: '',
      counterparty: '',
      documentKind: kind === 'OUT' ? 'RECEIPT' : '',
      documentNumber: '',
      fundId: '',
      incidentId: '',
    });
    this.#loadTargets();
    setTimeout(() => document.getElementById('mv-amount')?.focus(), 50);
  }

  protected setKind(kind: Kind) {
    this.$form.update((form) => (form ? { ...form, kind, categoryId: '', documentKind: kind === 'OUT' ? 'RECEIPT' : form.documentKind } : form));
  }

  protected patch(change: Partial<Form>) {
    this.$form.update((form) => (form ? { ...form, ...change } : form));
  }

  protected pick(input: HTMLInputElement) {
    const file = input.files?.[0] ?? null;
    input.value = '';
    if (!file) return;
    if (!TREASURY_FILE_TYPES.includes(file.type)) return this.$sheetError.set('Solo PDF, JPEG, PNG o WEBP.');
    if (file.size > TREASURY_FILE_MAX) return this.$sheetError.set('El archivo pesa más de 10 MB.');
    this.$sheetError.set(null);
    this.$file.set(file);
  }

  protected async save() {
    const form = this.$form();
    if (!form || this.$saving()) return;
    const amount = parseMoney(form.amount);
    const description = form.description.trim();
    if (!amount) return this.$sheetError.set('Escribe el monto.');
    if (!form.accountId) return this.$sheetError.set('Elige la cuenta.');
    if (form.kind === 'TRANSFER' && !form.toAccountId) return this.$sheetError.set('Elige la cuenta de destino.');
    if (form.kind !== 'TRANSFER' && !form.categoryId) return this.$sheetError.set('Elige la categoría.');
    if (form.kind !== 'TRANSFER' && !description) return this.$sheetError.set('Escribe la descripción.');
    if (form.fundId && !this.$file()) return this.$sheetError.set('Un gasto que se rinde necesita su comprobante.');
    this.$saving.set(true);
    this.$sheetError.set(null);
    try {
      const treasuryId = this.$treasury().id;
      if (form.kind === 'TRANSFER') {
        const result = await new Promise<{ warnings: string[] }>((resolve, reject) =>
          this.#api.transfer(treasuryId, { fromAccountId: form.accountId, toAccountId: form.toAccountId, amount, occurredOn: form.occurredOn, description: description || null }).subscribe({ next: resolve, error: reject }),
        );
        this.#done(`Traspasaste ${money(amount)}.`, result.warnings);
      } else {
        const file = this.$file();
        const fileId = file ? await this.#api.upload(file) : null;
        const result = await new Promise<{ warnings: string[] }>((resolve, reject) =>
          this.#api
            .createMovement(treasuryId, {
              accountId: form.accountId,
              direction: form.kind as 'IN' | 'OUT',
              amount,
              occurredOn: form.occurredOn,
              categoryId: form.categoryId,
              description,
              counterparty: form.counterparty.trim() || null,
              documentKind: form.documentKind || null,
              documentNumber: form.documentNumber.trim() || null,
              fileId,
              fundId: form.fundId || null,
              incidentId: form.incidentId || null,
            })
            .subscribe({ next: resolve, error: reject }),
        );
        this.#done(form.kind === 'IN' ? `Registraste un ingreso de ${money(amount)}.` : `Registraste un egreso de ${money(amount)}.`, result.warnings);
      }
    } catch (error) {
      const { code, status, details } = readApiError(error);
      this.$sheetError.set(treasuryErrorText(code, status, details));
    } finally {
      this.$saving.set(false);
    }
  }

  #done(text: string, warnings: readonly string[]) {
    const negative = warnings.includes('NEGATIVE_BALANCE');
    this.#toast.show(negative ? `${text} Ojo: la cuenta del banco quedó en negativo.` : text, negative ? 'warning' : 'success');
    this.$form.set(null);
    this.#reload.update((n) => n + 1);
    this.#api.accounts(this.$treasury().id).subscribe({ next: (list) => this.$accounts.set(list.filter((a) => !a.archived)) });
  }

  protected openReceipt(m: Movement) {
    this.$sheetError.set(null);
    this.$file.set(null);
    this.$receiptKind.set(m.documentKind ?? '');
    this.$receiptNumber.set(m.documentNumber ?? '');
    this.$receiptFor.set(m);
  }

  protected async saveReceipt() {
    const m = this.$receiptFor();
    if (!m || this.$saving()) return;
    this.$saving.set(true);
    this.$sheetError.set(null);
    try {
      const file = this.$file();
      const fileId = file ? await this.#api.upload(file) : (m.file?.fileId ?? null);
      await new Promise((resolve, reject) =>
        this.#api.completeReceipt(m.id, { documentKind: this.$receiptKind() || null, documentNumber: this.$receiptNumber().trim() || null, fileId }).subscribe({ next: resolve, error: reject }),
      );
      this.#toast.show('Comprobante guardado.', 'success');
      this.$receiptFor.set(null);
      this.#reload.update((n) => n + 1);
    } catch (error) {
      const { code, status, details } = readApiError(error);
      this.$sheetError.set(treasuryErrorText(code, status, details));
    } finally {
      this.$saving.set(false);
    }
  }

  protected voidMovement(reason: string | null) {
    const m = this.$voiding();
    if (!m || !reason) return;
    this.$saving.set(true);
    this.#api
      .voidMovement(m.id, reason)
      .pipe(finalize(() => this.$saving.set(false)))
      .subscribe({
        next: () => {
          this.#toast.show('Movimiento anulado.', 'success');
          this.$voiding.set(null);
          this.#reload.update((n) => n + 1);
        },
        error: (error) => this.#fail(error, true),
      });
  }

  protected async openFile(m: Movement) {
    const url = await this.#api.fileUrl(m.file).catch(() => null);
    if (url) window.open(url, '_blank', 'noopener');
    else this.#toast.show('No pudimos abrir el comprobante.', 'error');
  }

  protected export() {
    const month = this.$month();
    const [y, m] = month.split('-').map(Number);
    const last = new Date(y, m, 0).getDate();
    this.$exporting.set(true);
    this.#api
      .exportLedger(this.$treasury().id, `${month}-01`, `${month}-${String(last).padStart(2, '0')}`, `tesoreria-${month}.csv`)
      .pipe(finalize(() => this.$exporting.set(false)))
      .subscribe({ next: (file) => saveFile(file), error: (error) => this.#fail(error, true) });
  }

  protected print() {
    printSheet(this.sheet()?.nativeElement.firstElementChild, `Libro ${this.$treasury().name} ${this.$month()}`, { footer: true });
  }

  /** Las cuentas propias y las de las otras tesorerías que veo, para los aportes. */
  #loadTargets() {
    const own = this.$treasury();
    const ownTargets = this.$accounts().map((a) => ({ id: a.id, label: a.name }));
    this.$targets.set(ownTargets);
    this.#api.treasuries().subscribe({
      next: (list) => {
        for (const t of list.filter((t) => t.id !== own.id))
          this.#api.accounts(t.id).subscribe({ next: (accounts) => this.$targets.update((old) => [...old, ...accounts.filter((a) => !a.archived).map((a) => ({ id: a.id, label: `${t.name} · ${a.name}` }))]), error: () => undefined });
      },
      error: () => undefined,
    });
  }

  #fail(error: unknown, toast = false) {
    const { code, status, details } = readApiError(error);
    const text = treasuryErrorText(code, status, details);
    if (toast) this.#toast.show(text, 'error');
    else this.$error.set(text);
  }

  protected money = money;
  protected day = dayText;
  protected long = monthLong;
  protected doc = documentText;
}
