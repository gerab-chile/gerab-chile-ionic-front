import { ChangeDetectionStrategy, Component, computed, DestroyRef, ElementRef, inject, input, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, combineLatest, EMPTY, finalize, Observable, switchMap, tap } from 'rxjs';
import { readApiError } from 'src/app/core/utils';
import { saveFile } from 'src/app/modules/dispatch/data-access/fleet.api';
import { NoteSheetComponent, NoteSheetRequest, printSheet } from 'src/app/shared/service-record';
import { dateTimeText, dayText, DOCUMENT_KIND_LABEL, FUND_SOURCE_LABEL, FundReport, money, REPORT_STATUS_TAG, todayIso, TreasuryApi, treasuryErrorText } from 'src/app/shared/treasury';
import {
  ButtonComponent,
  ChipComponent,
  FieldComponent,
  FormSheetComponent,
  HeadingComponent,
  IconComponent,
  InputComponent,
  ListSkeletonComponent,
  NoticeComponent,
  PrintFieldComponent,
  PrintSignaturesComponent,
  PrintTableComponent,
  PrintTdComponent,
  PrintThComponent,
  PrintTrComponent,
  SectionLabelComponent,
  StatComponent,
  TableCardComponent,
  TableComponent,
  TdComponent,
  ThComponent,
  ToastService,
  TplPrintDocumentComponent,
  TrComponent,
} from 'src/ui';

type Asking = 'submit' | 'approve' | 'observe' | 'reopen' | 'void' | null;
const EVENT_LABEL: Record<string, string> = { CREATED: 'Generada', REFRESHED: 'Actualizada', SUBMITTED: 'Presentada', APPROVED: 'Aprobada', OBSERVED: 'Observada', REOPENED: 'Reabierta', VOIDED: 'Anulada' };

/**
 * La rendición de un fondo (contrato 51): portada con lo recibido, lo de esta rendición, lo rendido antes y el saldo; el
 * detalle de cada gasto con su comprobante; «Imprimir» con la plantilla del cuerpo y las firmas; la planilla y el ZIP de
 * comprobantes. Borrador → presentada → aprobada u observada (y de observada se reabre), con su historial.
 */
@Component({
  selector: 'app-fund-report',
  imports: [
    ButtonComponent,
    ChipComponent,
    FieldComponent,
    FormSheetComponent,
    HeadingComponent,
    IconComponent,
    InputComponent,
    ListSkeletonComponent,
    NoteSheetComponent,
    NoticeComponent,
    PrintFieldComponent,
    PrintSignaturesComponent,
    PrintTableComponent,
    PrintTdComponent,
    PrintThComponent,
    PrintTrComponent,
    RouterLink,
    SectionLabelComponent,
    StatComponent,
    TableCardComponent,
    TableComponent,
    TdComponent,
    ThComponent,
    TplPrintDocumentComponent,
    TrComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-3.5' },
  template: `
    @if ($report(); as r) {
      <a app-button variant="text" class="self-start" [routerLink]="['/treasury/funds', r.fund.id]" [queryParams]="{ treasury: $treasuryId() || null }">
        <app-icon name="arrow-left" [size]="20" />
        {{ r.fund.name }}
      </a>
      <div class="flex flex-wrap items-start gap-3">
        <div class="flex grow flex-col gap-0.5">
          <h1 app-heading>Rendición N° {{ r.number }}</h1>
          <p class="text-body text-muted-foreground">{{ r.treasury.name }} · {{ r.periodFrom ? day(r.periodFrom) + ' al ' + day(r.periodTo) : 'Todo el período' }}{{ r.submittedOn ? ' · presentada el ' + day(r.submittedOn) : '' }}</p>
        </div>
        <app-chip [variant]="status(r).tone"><app-icon [name]="status(r).icon" [size]="14" />{{ status(r).label }}</app-chip>
      </div>
      @if (r.status === 'OBSERVED' && r.observation) {
        <app-notice variant="warning" title="Observaciones">{{ r.observation }}</app-notice>
      }
      @if ($error(); as error) {
        <app-notice variant="warning">{{ error }}</app-notice>
      }
      <div class="grid grid-cols-2 gap-3 @2xl:grid-cols-4">
        <app-stat label="Recibido" [value]="money(r.totals.received)" />
        <app-stat label="Rendido antes" [value]="money(r.totals.reportedBefore)" />
        <app-stat label="Esta rendición" [value]="money(r.totals.thisReport)" tone="success" />
        <app-stat label="Saldo por rendir" [value]="money(r.totals.balance)" [tone]="r.totals.balance ? 'warning' : 'default'" />
      </div>

      <div class="flex flex-wrap gap-2">
        <button app-button type="button" (click)="print()">
          <app-icon name="printer" [size]="20" />
          Imprimir
        </button>
        <button app-button type="button" variant="tonal" [loading]="$busy() === 'csv'" (click)="exportCsv(r)">
          <app-icon name="download" [size]="20" />
          Planilla
        </button>
        <button app-button type="button" variant="tonal" [loading]="$busy() === 'zip' || r.zip.status === 'GENERATING'" (click)="zip(r)">
          <app-icon name="paperclip" [size]="20" />
          {{ r.zip.status === 'GENERATING' ? 'Preparando comprobantes…' : 'Descargar comprobantes' }}
        </button>
        @if ($canManage()) {
          @switch (r.status) {
            @case ('DRAFT') {
              <button app-button type="button" variant="tonal" [loading]="$busy() === 'refresh'" (click)="refresh(r)">
                <app-icon name="rotate-ccw" [size]="20" />
                Actualizar gastos
              </button>
              <button app-button type="button" variant="success" (click)="ask('submit')">
                <app-icon name="send" [size]="20" />
                Marcar presentada
              </button>
              <button app-button type="button" variant="text" (click)="ask('void')">Anular</button>
            }
            @case ('SUBMITTED') {
              <button app-button type="button" variant="success" (click)="ask('approve')">
                <app-icon name="circle-check" [size]="20" />
                Aprobada
              </button>
              <button app-button type="button" variant="outline" (click)="ask('observe')">Observada</button>
            }
            @case ('OBSERVED') {
              <button app-button type="button" (click)="ask('reopen')">Reabrir para corregir</button>
              <button app-button type="button" variant="text" (click)="ask('void')">Anular</button>
            }
          }
        }
      </div>
      @if (r.zip.status === 'FAILED') {
        <app-notice variant="warning">No se pudo preparar el ZIP de comprobantes. Vuelve a intentarlo.</app-notice>
      }

      <app-section-label>Gastos · {{ r.lines.length }}</app-section-label>
      <div app-table-card>
        <table app-table>
          <thead>
            <tr>
              <th app-th class="text-right">N°</th>
              <th app-th>Fecha</th>
              <th app-th>Proveedor</th>
              <th app-th>Documento</th>
              <th app-th>Detalle</th>
              <th app-th class="text-right">Monto</th>
              <th app-th><span class="sr-only">Comprobante</span></th>
            </tr>
          </thead>
          <tbody>
            @for (l of r.lines; track l.movementId) {
              <tr app-tr>
                <td app-td class="text-right font-mono">{{ l.lineNo }}</td>
                <td app-td class="font-mono whitespace-nowrap">{{ day(l.occurredOn) }}</td>
                <td app-td>{{ l.counterparty ?? '—' }}</td>
                <td app-td>{{ docKind(l.documentKind) }} {{ l.documentNumber ?? '' }}</td>
                <td app-td><span class="flex flex-col"><span>{{ l.description }}</span><span class="text-caption text-muted-foreground">{{ l.category }}</span></span></td>
                <td app-td class="text-right font-mono">{{ money(l.amount) }}</td>
                <td app-td>
                  @if (l.file) {
                    <button app-button type="button" variant="text" (click)="openFile(l.file)">Ver</button>
                  }
                </td>
              </tr>
            }
          </tbody>
        </table>
      </div>

      <app-section-label>Historial</app-section-label>
      <ul class="bg-card border-border rounded-card material:border-0 material:shadow-xs flex flex-col border">
        @for (h of r.history; track $index; let first = $first) {
          <li class="flex flex-col px-4 py-2" [class.border-t]="!first" [class.border-border]="!first">
            <span class="text-body"><b>{{ event(h.kind) }}</b>{{ h.onDate ? ' el ' + day(h.onDate) : '' }}</span>
            <span class="text-caption text-muted-foreground">{{ when(h.at) }}{{ h.by ? ' · ' + h.by : '' }}{{ h.note ? ' · ' + h.note : '' }}</span>
          </li>
        }
      </ul>

      <!-- Fecha (presentar, aprobar u observar) -->
      <app-form-sheet [open]="$asking() === 'submit' || $asking() === 'approve' || $asking() === 'observe'" [title]="askTitle()" [description]="r.fund.name" (dismiss)="$asking.set(null)">
        <form id="report-date-form" class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); confirmAsk(r)">
          <app-field [label]="$asking() === 'submit' ? 'Presentada el' : 'Respondieron el'" for="report-date">
            <input app-input id="report-date" type="date" [max]="today" [value]="$date()" (input)="$date.set($any($event.target).value)" />
          </app-field>
          @if ($asking() === 'observe') {
            <app-field label="Qué observaron" for="report-observation">
              <textarea app-input id="report-observation" rows="3" maxlength="1000" [value]="$text()" (input)="$text.set($any($event.target).value)"></textarea>
            </app-field>
          }
          @if ($asking() === 'submit') {
            <p class="text-caption text-muted-foreground">Sus gastos quedan congelados: ya no se quitan del fondo ni se anulan.</p>
          }
          @if ($sheetError(); as error) {
            <app-notice variant="warning">{{ error }}</app-notice>
          }
        </form>
        <ng-container sheetActions>
          <button app-button type="button" variant="outline" (click)="$asking.set(null)">Volver</button>
          <button app-button type="submit" form="report-date-form" [loading]="!!$busy()">Guardar</button>
        </ng-container>
      </app-form-sheet>
      <app-note-sheet [request]="$noteRequest()" [busy]="!!$busy()" (send)="confirmNote(r, $event)" (dismiss)="$asking.set(null)" />

      <!-- Para imprimir -->
      <div #sheet class="hidden">
        <app-tpl-print-document
          [tenantName]="r.tenantName"
          [crestUrl]="r.logoUrl"
          [unit]="r.treasury.name"
          docType="Rendición de fondos"
          [code]="'N° ' + r.number"
          [title]="r.fund.name"
          [subtitle]="(r.fund.sourceName || source(r)) + (r.periodFrom ? ' · ' + day(r.periodFrom) + ' al ' + day(r.periodTo) : '')">
          <div printMeta class="grid grid-cols-4 gap-2">
            <app-print-field label="Recibido" mono>{{ money(r.totals.received) }}</app-print-field>
            <app-print-field label="Rendido antes" mono>{{ money(r.totals.reportedBefore) }}</app-print-field>
            <app-print-field label="Esta rendición" mono>{{ money(r.totals.thisReport) }}</app-print-field>
            <app-print-field label="Saldo" mono>{{ money(r.totals.balance) }}</app-print-field>
          </div>
          @if (r.fund.purpose) {
            <p class="text-caption">Objetivo: {{ r.fund.purpose }}</p>
          }
          <table app-print-table>
            <thead>
              <tr>
                <th app-print-th class="text-right">N°</th>
                <th app-print-th>Fecha</th>
                <th app-print-th>Proveedor</th>
                <th app-print-th>Documento</th>
                <th app-print-th>Detalle</th>
                <th app-print-th class="text-right">Monto</th>
              </tr>
            </thead>
            <tbody>
              @for (l of r.lines; track l.movementId) {
                <tr app-print-tr>
                  <td app-print-td class="text-right font-mono">{{ l.lineNo }}</td>
                  <td app-print-td class="font-mono whitespace-nowrap">{{ day(l.occurredOn) }}</td>
                  <td app-print-td>{{ l.counterparty ?? '—' }}</td>
                  <td app-print-td>{{ docKind(l.documentKind) }} {{ l.documentNumber ?? '' }}</td>
                  <td app-print-td>{{ l.description }} ({{ l.category }})</td>
                  <td app-print-td class="text-right font-mono">{{ money(l.amount) }}</td>
                </tr>
              }
              <tr app-print-tr>
                <td app-print-td colspan="5" class="text-right font-bold">Total</td>
                <td app-print-td class="text-right font-mono font-bold">{{ money(r.totals.thisReport) }}</td>
              </tr>
            </tbody>
          </table>
          <p class="text-caption">Los comprobantes van adjuntos, numerados por línea.</p>
          <app-print-signatures [signers]="$signers()" />
        </app-tpl-print-document>
      </div>
    } @else if ($error(); as error) {
      <app-notice variant="warning">{{ error }}</app-notice>
    } @else {
      <app-list-skeleton rows="5" label="Cargando la rendición…" />
    }
  `,
})
export class FundReportComponent {
  readonly #api = inject(TreasuryApi);
  readonly #toast = inject(ToastService);
  readonly #destroy = inject(DestroyRef);

  readonly $id = input.required<string>({ alias: 'id' });
  readonly $treasuryId = input<string>('', { alias: 'treasury' });
  readonly $manage = input<string>('', { alias: 'manage' });
  protected readonly today = todayIso();
  protected readonly $canManage = computed(() => this.$manage() === 'true');
  protected readonly $report = signal<FundReport | null>(null);
  protected readonly $error = signal<string | null>(null);
  protected readonly $busy = signal<string | null>(null);
  protected readonly $asking = signal<Asking>(null);
  protected readonly $date = signal(todayIso());
  protected readonly $text = signal('');
  protected readonly $sheetError = signal<string | null>(null);
  protected readonly $signers = computed(() => (this.$report()?.signers ?? []).map((s) => ({ name: s.name ?? '', role: s.role })));
  protected readonly $noteRequest = computed<NoteSheetRequest | null>(() => {
    const asking = this.$asking();
    if (asking === 'reopen') return { title: 'Reabrir para corregir', description: 'Vuelve a borrador para actualizar sus gastos.', label: 'Nota (opcional)', confirm: 'Reabrir' };
    if (asking === 'void') return { title: 'Anular la rendición', description: 'Sus gastos quedan libres para otra rendición.', label: 'Motivo', required: true, confirm: 'Anular', variant: 'destructive' };
    return null;
  });
  private readonly sheet = viewChild<ElementRef<HTMLElement>>('sheet');
  readonly #reload = signal(0);
  #poll: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    combineLatest([toObservable(this.$id), toObservable(this.#reload)])
      .pipe(
        switchMap(([id]) =>
          this.#api.report(id).pipe(
            tap((report) => {
              this.$error.set(null);
              this.$report.set(report);
              this.#watchZip(report);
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
    this.#destroy.onDestroy(() => this.#poll && clearTimeout(this.#poll));
  }

  protected ask(kind: Asking) {
    this.$sheetError.set(null);
    this.$date.set(todayIso());
    this.$text.set('');
    this.$asking.set(kind);
  }

  protected askTitle(): string {
    return this.$asking() === 'submit' ? 'Marcar presentada' : this.$asking() === 'approve' ? 'Marcar aprobada' : 'Marcar observada';
  }

  protected confirmAsk(r: FundReport) {
    const asking = this.$asking();
    if (!this.$date()) return this.$sheetError.set('Elige la fecha.');
    if (asking === 'submit') this.#run('status', this.#api.submitReport(r.id, r.version, this.$date()), 'Rendición presentada. Sus gastos quedaron congelados.');
    else if (asking === 'approve') this.#run('status', this.#api.decideReport(r.id, r.version, 'APPROVED', this.$date(), null), 'Rendición aprobada.');
    else if (asking === 'observe') {
      if (!this.$text().trim()) return this.$sheetError.set('Escribe qué observaron.');
      this.#run('status', this.#api.decideReport(r.id, r.version, 'OBSERVED', this.$date(), this.$text().trim()), 'Rendición observada. Reábrela para corregir.');
    }
  }

  protected confirmNote(r: FundReport, note: string | null) {
    if (this.$asking() === 'reopen') this.#run('status', this.#api.reopenReport(r.id, r.version, note), 'La rendición volvió a borrador.');
    else if (this.$asking() === 'void' && note) this.#run('status', this.#api.voidReport(r.id, r.version, note), 'Rendición anulada.');
  }

  protected refresh(r: FundReport) {
    this.#run('refresh', this.#api.refreshReport(r.id, r.version), 'Gastos actualizados.');
  }

  protected exportCsv(r: FundReport) {
    this.$busy.set('csv');
    this.#api
      .exportReport(r.id, `rendicion-${r.number}.csv`)
      .pipe(finalize(() => this.$busy.set(null)))
      .subscribe({ next: (file) => saveFile(file), error: (error) => this.#toastError(error) });
  }

  /** Listo: se abre. Si no, se pide y se consulta cada 3 segundos hasta que esté. */
  protected async zip(r: FundReport) {
    if (r.zip.status === 'READY' && r.zip.file) {
      const url = await this.#api.fileUrl(r.zip.file).catch(() => null);
      if (url) return void window.open(url, '_blank', 'noopener');
    }
    this.$busy.set('zip');
    this.#api
      .attachments(r.id)
      .pipe(finalize(() => this.$busy.set(null)))
      .subscribe({
        next: (report) => {
          this.$report.set(report);
          this.#watchZip(report, true);
        },
        error: (error) => this.#toastError(error),
      });
  }

  #watchZip(report: FundReport, openWhenReady = false) {
    if (this.#poll) clearTimeout(this.#poll);
    if (report.zip.status === 'READY' && openWhenReady && report.zip.file) {
      void this.#api.fileUrl(report.zip.file).then((url) => url && window.open(url, '_blank', 'noopener'));
      return;
    }
    if (report.zip.status !== 'GENERATING') return;
    this.#poll = setTimeout(
      () =>
        this.#api.report(report.id).subscribe({
          next: (next) => {
            this.$report.set(next);
            if (next.zip.status === 'READY') this.#toast.show('Los comprobantes están listos.', 'success');
            this.#watchZip(next, openWhenReady);
          },
        }),
      3000,
    );
  }

  protected print() {
    const r = this.$report();
    if (r) printSheet(this.sheet()?.nativeElement.firstElementChild, `Rendición ${r.number} ${r.fund.name}`, { footer: true });
  }

  protected async openFile(file: { fileId: string; url: string | null; urlExpiresAt: string | null }) {
    const url = await this.#api.fileUrl(file).catch(() => null);
    if (url) window.open(url, '_blank', 'noopener');
    else this.#toast.show('No pudimos abrir el comprobante.', 'error');
  }

  #run(key: string, request: Observable<FundReport>, success: string) {
    if (this.$busy()) return;
    this.$busy.set(key);
    this.$sheetError.set(null);
    request.pipe(finalize(() => this.$busy.set(null))).subscribe({
      next: (report) => {
        this.$report.set(report);
        this.$asking.set(null);
        this.#toast.show(success, 'success');
      },
      error: (error) => {
        const { code, status, details } = readApiError(error);
        const text = treasuryErrorText(code, status, details);
        if (this.$asking()) this.$sheetError.set(text);
        else this.#toast.show(text, 'error');
        if (code === 'FUND_REPORT_STATUS' || code === 'STALE_UPDATE') this.#reload.update((n) => n + 1);
      },
    });
  }

  #toastError(error: unknown) {
    const { code, status, details } = readApiError(error);
    this.#toast.show(treasuryErrorText(code, status, details), 'error');
  }

  protected money = money;
  protected day = dayText;
  protected when = dateTimeText;
  protected status = (r: FundReport) => REPORT_STATUS_TAG[r.status];
  protected source = (r: FundReport) => FUND_SOURCE_LABEL[r.fund.source];
  protected docKind = (kind: keyof typeof DOCUMENT_KIND_LABEL | null) => (kind ? DOCUMENT_KIND_LABEL[kind] : '');
  protected event = (kind: string) => EVENT_LABEL[kind] ?? kind;
}
