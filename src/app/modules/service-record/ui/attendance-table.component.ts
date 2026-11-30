import { ChangeDetectionStrategy, Component, computed, ElementRef, inject, input, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { catchError, combineLatest, EMPTY, finalize, switchMap, tap } from 'rxjs';
import { MembershipType } from 'src/app/core/api/operations/models';
import { WhoamiService } from 'src/app/core/services/whoami';
import { readApiError } from 'src/app/core/utils';
import { saveFile } from 'src/app/modules/dispatch/data-access/fleet.api';
import {
  actsText,
  AttendanceFilters,
  CompanyAttendanceRow,
  isoDay,
  MEMBERSHIP_LABEL,
  MONTH_NAMES,
  printSheet,
  rangeText,
  rateText,
  ServiceActKind,
  ServiceRecordApi,
  serviceRecordErrorText,
} from 'src/app/shared/service-record';
import {
  ButtonComponent,
  ChipComponent,
  CrestComponent,
  EmptyStateComponent,
  FieldComponent,
  IconButtonComponent,
  IconComponent,
  InputComponent,
  ListSkeletonComponent,
  NoticeComponent,
  SegmentedComponent,
  SegmentedOption,
  SelectComponent,
  TableCardComponent,
  TableComponent,
  TdComponent,
  ThComponent,
  ToastService,
  ToggleComponent,
  TrComponent,
} from 'src/ui';
import { AttendanceCompany } from '../data-access';

type PeriodMode = 'month' | 'year' | 'range';
const PERIOD_OPTIONS: SegmentedOption<PeriodMode>[] = [
  { value: 'month', label: 'Mes' },
  { value: 'year', label: 'Año' },
  { value: 'range', label: 'Rango' },
];
const KIND_COLUMNS: readonly { kind: ServiceActKind; label: string }[] = [
  { kind: 'EMERGENCY', label: 'Emergencias' },
  { kind: 'ACADEMY', label: 'Academias' },
  { kind: 'NIGHT_GUARD', label: 'Guardias' },
  { kind: 'MEETING', label: 'Citaciones' },
];

/**
 * La tabla de asistencia de la compañía (contrato 44): una fila por voluntario con el porcentaje del período, cada tipo
 * de acto, las licencias y los extra. Filtra por calidad y «bajo el mínimo», exporta a CSV e imprime con la identidad
 * del cuerpo. Tocar una fila abre su hoja de servicios.
 */
@Component({
  selector: 'app-attendance-table',
  imports: [
    ButtonComponent,
    ChipComponent,
    CrestComponent,
    EmptyStateComponent,
    FieldComponent,
    IconButtonComponent,
    IconComponent,
    InputComponent,
    ListSkeletonComponent,
    NoticeComponent,
    SegmentedComponent,
    SelectComponent,
    TableCardComponent,
    TableComponent,
    TdComponent,
    ThComponent,
    ToggleComponent,
    TrComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-3.5' },
  template: `
    <div class="flex flex-wrap items-end gap-3">
      <app-segmented class="w-full @2xl:w-72" label="Período" [options]="periodOptions" [(value)]="$mode" />
      @if ($mode() === 'range') {
        <app-field label="Desde" for="att-from">
          <input app-input id="att-from" type="date" [value]="$from()" (change)="$from.set($any($event.target).value)" />
        </app-field>
        <app-field label="Hasta" for="att-to">
          <input app-input id="att-to" type="date" [min]="$from()" [value]="$to()" (change)="$to.set($any($event.target).value)" />
        </app-field>
      } @else {
        <nav class="flex items-center gap-2" aria-label="Período">
          <button app-icon-button type="button" icon="chevron-left" [label]="$mode() === 'month' ? 'Mes anterior' : 'Año anterior'" [attr.aria-label]="$mode() === 'month' ? 'Mes anterior' : 'Año anterior'" (click)="move(-1)"></button>
          <span class="text-body-lg min-w-36 text-center font-bold capitalize" aria-live="polite">{{ $periodLabel() }}</span>
          <button app-icon-button type="button" icon="chevron-right" [label]="$mode() === 'month' ? 'Mes siguiente' : 'Año siguiente'" [attr.aria-label]="$mode() === 'month' ? 'Mes siguiente' : 'Año siguiente'" (click)="move(1)"></button>
        </nav>
      }
    </div>

    <div class="flex flex-wrap items-end gap-3">
      <app-field label="Calidad" for="att-membership">
        <select app-select id="att-membership" [value]="$membership()" (change)="$membership.set($any($event.target).value)">
          <option value="">Todos</option>
          <option value="ACTIVE">Activos</option>
          <option value="HONORARY">Honorarios</option>
        </select>
      </app-field>
      <div class="min-h-touch text-body flex items-center gap-2">
        <app-toggle ariaLabel="Solo bajo el mínimo" [checked]="$belowTarget()" (changed)="$belowTarget.set($event)" />
        Solo bajo el mínimo
      </div>
      <span class="grow"></span>
      <button app-button type="button" variant="tonal" [loading]="$exporting()" [disabled]="!$rows()?.length" (click)="export()">
        <app-icon name="download" [size]="20" />
        Exportar a planilla
      </button>
      <button app-button type="button" variant="tonal" [disabled]="!$rows()?.length" (click)="print()">
        <app-icon name="printer" [size]="20" />
        Imprimir
      </button>
    </div>

    @if ($error(); as error) {
      <app-notice variant="warning">{{ error }}</app-notice>
    }

    @if ($rows(); as rows) {
      @if (rows.length) {
        <div app-table-card>
          <table app-table>
            <thead>
              <tr>
                <th app-th>Voluntario</th>
                <th app-th class="text-right">Asistencia</th>
                @for (column of kinds; track column.kind) {
                  <th app-th class="hidden text-right @3xl:table-cell">{{ column.label }}</th>
                }
                <th app-th class="hidden text-right @2xl:table-cell">Licencia</th>
                <th app-th class="hidden text-right @2xl:table-cell">Extra</th>
              </tr>
            </thead>
            <tbody>
              @for (row of rows; track row.firefighterId) {
                <tr app-tr selectable (click)="open(row)">
                  <td app-td>
                    <span class="flex flex-col">
                      <b>{{ row.name }}</b>
                      <span class="text-caption text-muted-foreground">
                        @if (row.registryNumber) {
                          <span class="font-mono">{{ row.registryNumber }}</span> ·
                        }
                        {{ membership(row.membershipType) }}
                      </span>
                    </span>
                  </td>
                  <td app-td class="text-right">
                    <span class="flex flex-col items-end gap-1">
                      <b class="font-mono">{{ rate(row.rate) }}</b>
                      <span class="text-caption text-muted-foreground whitespace-nowrap">{{ acts(row.attended, row.required) }}</span>
                      @if (row.belowTarget) {
                        <app-chip variant="warning"><app-icon name="flag" [size]="14" />Bajo el mínimo</app-chip>
                      }
                    </span>
                  </td>
                  @for (column of kinds; track column.kind) {
                    <td app-td class="hidden text-right font-mono @3xl:table-cell">{{ kindCell(row, column.kind) }}</td>
                  }
                  <td app-td class="hidden text-right font-mono @2xl:table-cell">{{ row.excused }}</td>
                  <td app-td class="hidden text-right font-mono @2xl:table-cell">{{ row.extra }}</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      } @else {
        <app-empty-state icon="clipboard-list" title="Sin voluntarios en este filtro" [description]="$belowTarget() ? 'Nadie está bajo el mínimo en este período.' : 'La compañía no tiene voluntarios con estos filtros.'" />
      }
    } @else if (!$error()) {
      <app-list-skeleton rows="6" label="Cargando la asistencia…" />
    }

    <!-- Hoja para imprimir: no se ve en pantalla; print() la copia a un iframe. -->
    <div #sheet class="hidden">
      <div class="bg-qr-paper text-qr-ink flex flex-col gap-4 p-8">
        <div class="flex items-center gap-3">
          <app-crest [src]="$crestUrl()" [name]="$tenantName()" [size]="48" />
          <div class="flex flex-col">
            <span class="font-display text-card-title font-bold uppercase">{{ $tenantName() }}</span>
            <span class="text-body">Asistencia · {{ $company()?.number }}ª Compañía {{ $company()?.name }} · {{ $printPeriod() }}</span>
          </div>
        </div>
        <table class="text-caption w-full border-collapse text-left">
          <thead>
            <tr class="border-qr-ink border-b">
              <th class="py-1 pr-2">N° reg.</th>
              <th class="py-1 pr-2">Voluntario</th>
              <th class="py-1 pr-2">Calidad</th>
              <th class="py-1 pr-2 text-right">%</th>
              <th class="py-1 pr-2 text-right">Asistió / oblig.</th>
              @for (column of kinds; track column.kind) {
                <th class="py-1 pr-2 text-right">{{ column.label }}</th>
              }
              <th class="py-1 pr-2 text-right">Licencia</th>
              <th class="py-1 text-right">Extra</th>
            </tr>
          </thead>
          <tbody>
            @for (row of $rows() ?? []; track row.firefighterId) {
              <tr class="border-qr-ink border-b">
                <td class="py-1 pr-2 font-mono">{{ row.registryNumber ?? '' }}</td>
                <td class="py-1 pr-2">{{ row.name }}{{ row.belowTarget ? ' · bajo el mínimo' : '' }}</td>
                <td class="py-1 pr-2">{{ membership(row.membershipType) }}</td>
                <td class="py-1 pr-2 text-right font-mono">{{ rate(row.rate) }}</td>
                <td class="py-1 pr-2 text-right font-mono">{{ row.attended }}/{{ row.required }}</td>
                @for (column of kinds; track column.kind) {
                  <td class="py-1 pr-2 text-right font-mono">{{ kindCell(row, column.kind) }}</td>
                }
                <td class="py-1 pr-2 text-right font-mono">{{ row.excused }}</td>
                <td class="py-1 text-right font-mono">{{ row.extra }}</td>
              </tr>
            }
          </tbody>
        </table>
        <span class="text-caption">Impreso el {{ $today() }} · Generado con GERAB</span>
      </div>
    </div>
  `,
})
export class AttendanceTableComponent {
  readonly #api = inject(ServiceRecordApi);
  readonly #toast = inject(ToastService);
  readonly #router = inject(Router);
  readonly #whoami = inject(WhoamiService);

  readonly $company = input.required<AttendanceCompany | null>({ alias: 'company' });
  /** Sube con cada aviso en vivo o al deslizar: vuelve a pedir. */
  readonly $refresh = input(0, { alias: 'refresh' });

  protected readonly periodOptions = PERIOD_OPTIONS;
  protected readonly kinds = KIND_COLUMNS;
  protected readonly $mode = signal<PeriodMode>('year');
  protected readonly $anchor = signal(new Date());
  protected readonly $from = signal(isoDay(new Date(new Date().getFullYear(), 0, 1)));
  protected readonly $to = signal(isoDay());
  protected readonly $membership = signal<MembershipType | ''>('');
  protected readonly $belowTarget = signal(false);
  protected readonly $rows = signal<readonly CompanyAttendanceRow[] | null>(null);
  protected readonly $error = signal<string | null>(null);
  protected readonly $exporting = signal(false);
  protected readonly $tenantName = computed(() => this.#whoami.$whoami()?.user.tenantName ?? '');
  protected readonly $crestUrl = computed(() => this.#whoami.$whoami()?.user.tenantLogoUrl ?? null);
  protected readonly $today = computed(() => new Date().toLocaleDateString('es-CL', { day: 'numeric', month: 'long', year: 'numeric' }));
  private readonly sheet = viewChild<ElementRef<HTMLElement>>('sheet');

  readonly #range = computed(() => {
    const anchor = this.$anchor();
    if (this.$mode() === 'month') return { from: isoDay(new Date(anchor.getFullYear(), anchor.getMonth(), 1)), to: isoDay(new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0)) };
    if (this.$mode() === 'year') return { from: `${anchor.getFullYear()}-01-01`, to: `${anchor.getFullYear()}-12-31` };
    return { from: this.$from(), to: this.$to() };
  });
  readonly #filters = computed<AttendanceFilters>(() => ({ ...this.#range(), membership: this.$membership() || null, belowTarget: this.$belowTarget() }));
  protected readonly $periodLabel = computed(() => {
    const anchor = this.$anchor();
    return this.$mode() === 'month' ? `${MONTH_NAMES[anchor.getMonth()]} ${anchor.getFullYear()}` : String(anchor.getFullYear());
  });
  protected readonly $printPeriod = computed(() => (this.$mode() === 'range' ? rangeText(this.$from(), this.$to()) : this.$periodLabel()));

  constructor() {
    combineLatest([toObservable(this.$company), toObservable(this.#filters), toObservable(this.$refresh)])
      .pipe(
        switchMap(([company, filters]) => {
          if (!company || !filters.from || !filters.to || filters.to < filters.from) return EMPTY;
          return this.#api.company(company.id, filters).pipe(
            tap((rows) => {
              this.$error.set(null);
              this.$rows.set(rows);
            }),
            catchError((error) => {
              const { code, status, details } = readApiError(error);
              this.$error.set(serviceRecordErrorText(code, status, details));
              this.$rows.set(null);
              return EMPTY;
            }),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe();
  }

  protected move(delta: number) {
    const anchor = this.$anchor();
    this.$rows.set(null);
    this.$anchor.set(this.$mode() === 'month' ? new Date(anchor.getFullYear(), anchor.getMonth() + delta, 1) : new Date(anchor.getFullYear() + delta, 0, 1));
  }

  protected open(row: CompanyAttendanceRow) {
    const year = Number(this.#range().to.slice(0, 4));
    void this.#router.navigate(['/attendance/firefighters', row.firefighterId], { queryParams: { year } });
  }

  protected export() {
    const company = this.$company();
    if (!company) return;
    const filters = this.#filters();
    this.$exporting.set(true);
    this.#api
      .exportCompany(company.id, filters, `asistencia-${company.number}-${filters.from}_${filters.to}.csv`)
      .pipe(finalize(() => this.$exporting.set(false)))
      .subscribe({
        next: (file) => saveFile(file),
        error: (error) => {
          const { code, status, details } = readApiError(error);
          this.#toast.show(serviceRecordErrorText(code, status, details), 'error');
        },
      });
  }

  protected print() {
    printSheet(this.sheet()?.nativeElement.firstElementChild, `Asistencia ${this.$company()?.number ?? ''}ª Compañía · ${this.$printPeriod()}`);
  }

  protected rate = rateText;
  protected acts = actsText;
  protected membership = (type: string) => MEMBERSHIP_LABEL[type] ?? type;
  protected kindCell(row: CompanyAttendanceRow, kind: ServiceActKind): string {
    const summary = row.byKind.find((k) => k.kind === kind);
    return summary ? `${summary.attended}/${summary.required}` : '—';
  }
}
