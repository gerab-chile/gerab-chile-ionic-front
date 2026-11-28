import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { catchError, of } from 'rxjs';
import { WhoamiService } from 'src/app/core/services/whoami';
import { readApiError } from 'src/app/core/utils';
import { AuthService } from 'src/app/modules/auth/pages/data-access';
import { ButtonComponent, CentralHeaderComponent, DATA_TABLE, DrillBannerComponent, EmptyStateComponent, FieldComponent, HeadingComponent, IconComponent, InputComponent, NoticeComponent, PaginationTableComponent, SectionLabelComponent, SelectComponent, SKELETONS, ToastService, ToggleComponent, TplStationScreenComponent } from 'src/ui';
import { centralNavFor, segmentDuration, INCIDENT_STATUS_LABELS, NewCallApi, ReportFilters, ReportsApi, ResponseTimeTargets, saveFile, SEGMENTS } from '../../data-access';
import { ResponseTimesComponent } from './ui/response-times.component';
import { TargetsSheetComponent } from './ui/targets-sheet.component';
import { TrendChartsComponent } from './ui/trend-charts.component';
import { ReportsNavComponent } from './ui/reports-nav.component';

const PER_PAGE = 25;

/**
 * Informes (contrato 12, M8): a la izquierda los filtros y los tiempos clave contra la meta del cuerpo; a la derecha el
 * listado de emergencias con sus cuatro tiempos, el que pasó la meta marcado, y «Exportar a planilla» con los mismos
 * filtros. Por defecto, el mes en curso. Pide `reports:see`; con alcance de compañía, el backend filtra.
 */
@Component({
  selector: 'app-reports',
  imports: [ToggleComponent, DrillBannerComponent, ...SKELETONS, 
    TplStationScreenComponent,
    CentralHeaderComponent,
    ...DATA_TABLE,
    ButtonComponent,
    EmptyStateComponent,
    FieldComponent,
    HeadingComponent,
    IconComponent,
    InputComponent,
    NoticeComponent,
    PaginationTableComponent,
    SectionLabelComponent,
    SelectComponent,
    ResponseTimesComponent,
    TrendChartsComponent,
    TargetsSheetComponent,
    ReportsNavComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-tpl-station-screen>
      <app-central-header tplHeader [tenantName]="$tenantName()" [crestUrl]="$crestUrl()" subtitle="Informes · tiempos clave y emergencias" [nav]="$central().nav" [homeLink]="$central().homeLink" />

      <ng-container tplAside>
        <app-reports-nav />
        <section class="bg-card border-border rounded-card flex flex-col gap-3 border p-4" aria-labelledby="filters-title">
          <h2 id="filters-title"><app-section-label>Período y filtros</app-section-label></h2>
          <div class="grid grid-cols-2 gap-3">
            <app-field label="Desde" for="report-from">
              <input app-input id="report-from" type="date" [value]="$from()" (change)="setFilter('from', $any($event.target).value)" />
            </app-field>
            <app-field label="Hasta" for="report-to">
              <input app-input id="report-to" type="date" [value]="$to()" (change)="setFilter('to', $any($event.target).value)" />
            </app-field>
          </div>
          <div class="flex flex-wrap gap-2">
            <button app-button variant="text" size="md" type="button" (click)="setPeriod('month')">Este mes</button>
            <button app-button variant="text" size="md" type="button" (click)="setPeriod('last-month')">Mes anterior</button>
            <button app-button variant="text" size="md" type="button" (click)="setPeriod('year')">Este año</button>
          </div>
          <app-field label="Clave" for="report-type" hint="Incluye sus subclaves.">
            <select app-select id="report-type" (change)="setFilter('incidentTypeId', $any($event.target).value)">
              <option value="">Todas</option>
              @for (type of $types(); track type.id) {
                <option [value]="type.id" [selected]="type.id === $typeId()">{{ indent(type.depth) }}{{ type.code }} · {{ type.name }}</option>
              }
            </select>
          </app-field>
          @if ($companies().length > 1) {
            <app-field label="Compañía" for="report-company" hint="Las emergencias a las que fue un carro de esa compañía.">
              <select app-select id="report-company" (change)="setFilter('companyId', $any($event.target).value)">
                <option value="">Todas</option>
                @for (company of $companies(); track company.id) {
                  <option [value]="company.id" [selected]="company.id === $companyId()">{{ company.number }}ª Compañía</option>
                }
              </select>
            </app-field>
          }
          <div class="flex items-center gap-3">
            <span class="flex grow flex-col">
              <span class="text-body font-bold">Incluir simulacros</span>
              <span class="text-caption text-muted-foreground">Apagado, los simulacros no cuentan en los tiempos ni en el listado.</span>
            </span>
            <app-toggle ariaLabel="Incluir simulacros" [checked]="$includeDrills()" (changed)="setDrills($event)" />
          </div>
        </section>

        <section class="bg-card border-border rounded-card flex flex-col gap-3 border p-4" aria-labelledby="times-title">
          <div class="flex items-center justify-between gap-2">
            <h2 id="times-title"><app-section-label>Tiempos clave contra la meta</app-section-label></h2>
            @if ($canEditTargets()) {
              <button app-button variant="text" size="md" type="button" (click)="openTargets()">Editar metas</button>
            }
          </div>
          @if (timesResource.value(); as times) {
            <app-response-times [segments]="times.segments" />
          } @else if (timesResource.error()) {
            <app-notice variant="critical">{{ errorText(timesResource.error()) }}</app-notice>
          } @else {
            <app-list-skeleton [rows]="4" label="Cargando los tiempos clave…" />
          }
        </section>
      </ng-container>

      <h1 app-heading>Tendencia · últimos 6 meses</h1>
      @if (trendResource.value(); as trend) {
        <app-trend-charts [trend]="trend" />
      } @else if (trendResource.error()) {
        <app-notice variant="warning">No pudimos cargar la tendencia. {{ errorText(trendResource.error()) }}</app-notice>
      } @else {
        <div class="grid gap-4 xl:grid-cols-[2fr_3fr]">
          <div class="bg-card border-border rounded-card flex flex-col gap-3 border p-4">
            <app-chart-skeleton [height]="11" label="Cargando la tendencia…" />
          </div>
          <div class="bg-card border-border rounded-card grid gap-x-5 gap-y-4 border p-4 sm:grid-cols-2">
            @for (chart of [1, 2, 3, 4]; track chart) {
              <app-chart-skeleton kind="line" [height]="5" />
            }
          </div>
        </div>
      }

      <div class="flex flex-wrap items-center justify-between gap-3">
        <h2 app-heading>Emergencias{{ $total() !== null ? ' · ' + $total() : '' }}</h2>
        <button app-button variant="tonal" type="button" [loading]="$exporting()" [disabled]="!$total()" (click)="export()">
          <app-icon name="download" [size]="20" />
          Exportar a planilla
        </button>
      </div>
      <p class="text-body text-muted-foreground">{{ $periodLine() }} Tiempos: llamado → alarma, alarma → salida, salida → 6-3 y 6-3 → 6-7.</p>

      @if (incidentsResource.value(); as page) {
        @if (page.data.length) {
          <div app-table-card>
            <table app-table>
              <thead>
                <tr>
                  <th app-th>Emergencia</th>
                  <th app-th>Clave</th>
                  <th app-th>Carros</th>
                  @for (segment of segments; track segment.key) {
                    <th app-th class="text-right" [attr.title]="segment.label">{{ shortSegment[segment.key] }}</th>
                  }
                </tr>
              </thead>
              <tbody>
                @for (row of page.data; track row.incidentId) {
                  <tr app-tr>
                    <td app-td>
                      <span class="flex max-w-44 flex-col">
                        <span class="whitespace-nowrap"><b class="font-mono">{{ row.isDrill ? 'S-' : 'N° ' }}{{ row.number }}</b>@if (row.isDrill) {<app-drill-banner compact class="ml-2" />}<span class="text-caption ml-2 text-muted-foreground font-mono">{{ when(row.receivedAt) }}</span></span>
                        <span class="text-caption text-muted-foreground truncate" [attr.title]="row.address">{{ row.address ?? 'Punto marcado en el mapa' }}</span>
                      </span>
                    </td>
                    <td app-td>
                      <span class="flex max-w-32 flex-col">
                        <span class="whitespace-nowrap">
                          @if (row.type; as type) {
                            <span class="font-mono font-bold" [attr.title]="type.name">{{ type.code }}</span>
                          } @else {
                            <span class="text-muted-foreground">Sin clave</span>
                          }
                          @if (row.falseAlarm) {
                            <span class="text-caption font-bold"> · 6-16</span>
                          }
                        </span>
                        <span class="text-caption" [class]="row.status === 'ACTIVE' ? 'text-destructive font-bold' : 'text-muted-foreground'">
                          {{ row.type && !row.type.confirmed ? 'preliminar · ' : '' }}{{ row.report ? 'parte firmado' : (statusLabels[row.status] ?? row.status).toLowerCase() }}
                        </span>
                      </span>
                    </td>
                    <td app-td class="font-mono whitespace-nowrap">{{ row.vehicles.join(' ') || '—' }}</td>
                    @for (segment of segments; track segment.key) {
                      @let over = row.overTarget.includes(segment.segment);
                      <td app-td class="text-right font-mono whitespace-nowrap" [class]="over ? 'text-destructive font-bold' : ''" [attr.title]="over ? segment.label + ': sobre la meta' : segment.label">
                        @if (over) {
                          <app-icon name="triangle-alert" [size]="14" class="mr-1 inline-block align-[-2px]" />
                        }
                        {{ segmentDuration(row.times[segment.key]) }}
                      </td>
                    }
                  </tr>
                }
              </tbody>
            </table>
          </div>
          @if (page.pagination && page.pagination.totalPages > 1) {
            <app-pagination-table [pagination]="page.pagination" (pageChange)="$page.set($event)" />
          }
        } @else {
          <app-empty-state icon="file-text" title="Sin emergencias en este período" description="Cambia las fechas, la clave o la compañía." />
        }
      } @else if (incidentsResource.error()) {
        <app-notice variant="critical">{{ errorText(incidentsResource.error()) }}</app-notice>
      } @else {
        <app-table-skeleton [rows]="8" [columns]="7" label="Cargando las emergencias…" />
      }
    </app-tpl-station-screen>

    <app-targets-sheet [open]="$targetsOpen()" [targets]="$targets()" [saving]="$targetsSaving()" [error]="$targetsError()" (saved)="saveTargets($event)" (dismiss)="$targetsOpen.set(false)" />
  `,
})
export class ReportsComponent {
  readonly #api = inject(ReportsApi);
  readonly #calls = inject(NewCallApi);
  readonly #toast = inject(ToastService);
  readonly #whoami = inject(WhoamiService);
  readonly #auth = inject(AuthService);
  readonly #router = inject(Router);
  readonly #route = inject(ActivatedRoute);

  protected readonly segments = SEGMENTS;
  protected readonly shortSegment: Record<string, string> = { callToAlarm: 'Llamado', alarmToDeparture: 'Salida', departureToOnScene: '6-3', onSceneToControlled: '6-7' };
  protected readonly statusLabels = INCIDENT_STATUS_LABELS;
  protected readonly segmentDuration = segmentDuration;
  readonly $tenantName = computed(() => this.#whoami.$whoami()?.user.tenantName ?? this.#auth.$user()?.tenantName ?? '');
  readonly $crestUrl = computed(() => this.#whoami.$whoami()?.user.tenantLogoUrl ?? null);
  readonly $central = computed(() => centralNavFor(this.#whoami.$permissions()));

  // Los filtros van en la URL: `?from=…&to=…&type=…&company=…`.
  readonly #query = this.#route.snapshot.queryParamMap;
  protected readonly $from = signal(this.#query.get('from') ?? monthStart(0));
  protected readonly $to = signal(this.#query.get('to') ?? monthEnd(0));
  protected readonly $typeId = signal(this.#query.get('type') ?? '');
  protected readonly $companyId = signal(this.#query.get('company') ?? '');
  protected readonly $includeDrills = signal(this.#query.get('drills') === '1');
  protected readonly $page = signal(1);
  protected readonly $exporting = signal(false);

  protected readonly $filters = computed<ReportFilters>(() => ({
    from: this.$from(),
    to: this.$to(),
    ...(this.$typeId() ? { incidentTypeId: this.$typeId() } : {}),
    ...(this.$companyId() ? { companyId: this.$companyId() } : {}),
    ...(this.$includeDrills() ? { includeDrills: true } : {}),
  }));
  protected readonly timesResource = rxResource({ params: () => this.$filters(), stream: ({ params }) => this.#api.responseTimes(params) });
  protected readonly incidentsResource = rxResource({ params: () => ({ filters: this.$filters(), page: this.$page() }), stream: ({ params }) => this.#api.incidents(params.filters, params.page, PER_PAGE) });
  /** La tendencia sigue la clave y la compañía, no el período. */
  protected readonly trendResource = rxResource({
    params: () => ({ ...(this.$typeId() ? { incidentTypeId: this.$typeId() } : {}), ...(this.$companyId() ? { companyId: this.$companyId() } : {}) }),
    stream: ({ params }) => this.#api.trend(params),
  });
  protected readonly $total = computed(() => (this.incidentsResource.hasValue() ? (this.incidentsResource.value().pagination?.totalItems ?? this.incidentsResource.value().data.length) : null));

  protected readonly typesResource = rxResource({ stream: () => this.#calls.incidentTypes().pipe(catchError(() => of([]))) });
  protected readonly $types = computed(() => (this.typesResource.hasValue() ? this.typesResource.value() : []));
  protected readonly companiesResource = rxResource({ stream: () => this.#calls.companies().pipe(catchError(() => of([]))) });
  protected readonly $companies = computed(() => (this.companiesResource.hasValue() ? [...this.companiesResource.value()].sort((a, b) => a.number - b.number) : []));

  protected readonly $periodLine = computed(() => {
    const type = this.$types().find((candidate) => candidate.id === this.$typeId());
    const company = this.$companies().find((candidate) => candidate.id === this.$companyId());
    const parts = [`Del ${dayMonth(this.$from())} al ${dayMonth(this.$to())}`, type ? `clave ${type.code}` : null, company ? `${company.number}ª Compañía` : null];
    return `${parts.filter(Boolean).join(' · ')}. La más nueva primero.`;
  });

  // ---------- Metas (tenant-settings:manage) ----------

  protected readonly $canEditTargets = computed(() => this.#whoami.$permissions().has('tenant-settings:manage'));
  protected readonly $targetsOpen = signal(false);
  protected readonly $targets = signal<ResponseTimeTargets | null>(null);
  protected readonly $targetsSaving = signal(false);
  protected readonly $targetsError = signal<string | null>(null);

  openTargets() {
    this.$targetsError.set(null);
    this.#api.targets().subscribe({
      next: (targets) => {
        this.$targets.set(targets);
        this.$targetsOpen.set(true);
      },
      error: () => this.#toast.show('No pudimos leer las metas. Vuelve a intentarlo.', 'error'),
    });
  }

  saveTargets(targets: ResponseTimeTargets) {
    this.$targetsSaving.set(true);
    this.$targetsError.set(null);
    this.#api.updateTargets(targets).subscribe({
      next: () => {
        this.$targetsSaving.set(false);
        this.$targetsOpen.set(false);
        this.#toast.show('Metas guardadas.', 'success');
        this.timesResource.reload();
        this.trendResource.reload();
        this.incidentsResource.reload();
      },
      error: (error) => {
        this.$targetsSaving.set(false);
        this.$targetsError.set(readApiError(error).status === 403 ? 'Tu cuenta no puede cambiar los ajustes del cuerpo.' : 'No se pudieron guardar las metas.');
      },
    });
  }

  setFilter(key: 'from' | 'to' | 'incidentTypeId' | 'companyId', value: string) {
    if (key === 'from') this.$from.set(value || monthStart(0));
    else if (key === 'to') this.$to.set(value || monthEnd(0));
    else if (key === 'incidentTypeId') this.$typeId.set(value);
    else this.$companyId.set(value);
    this.#afterFilter();
  }

  setDrills(include: boolean) {
    this.$includeDrills.set(include);
    this.#afterFilter();
  }

  setPeriod(period: 'month' | 'last-month' | 'year') {
    const now = new Date();
    if (period === 'year') {
      this.$from.set(`${now.getFullYear()}-01-01`);
      this.$to.set(monthEnd(0));
    } else {
      const offset = period === 'month' ? 0 : -1;
      this.$from.set(monthStart(offset));
      this.$to.set(monthEnd(offset));
    }
    this.#afterFilter();
  }

  #afterFilter() {
    this.$page.set(1);
    void this.#router.navigate([], { queryParams: { from: this.$from(), to: this.$to(), type: this.$typeId() || null, company: this.$companyId() || null, drills: this.$includeDrills() ? '1' : null }, replaceUrl: true });
  }

  export() {
    this.$exporting.set(true);
    this.#api.exportIncidents(this.$filters()).subscribe({
      next: (file) => {
        this.$exporting.set(false);
        saveFile(file);
      },
      error: (error) => {
        this.$exporting.set(false);
        this.#toast.show(this.errorText(error), 'error');
      },
    });
  }

  protected errorText(error: unknown): string {
    const { code, details, status } = readApiError((error as { cause?: unknown })?.cause ?? error);
    if (code === 'DATE_RANGE_TOO_LONG') return `El período puede ser de hasta ${details['maxDays'] ?? 366} días. Acórtalo.`;
    if (code === 'EXPORT_TOO_LARGE') return `Son ${details['rows']} emergencias; la planilla admite hasta ${details['limit']}. Acorta el período.`;
    if (status === 403) return 'Tu cuenta no tiene permiso para ver los informes de esa compañía.';
    if (status === 400) return 'Revisa las fechas: «desde» debe ser antes que «hasta».';
    return status === 0 ? 'No hay conexión. Vuelve a intentarlo.' : 'No pudimos cargar el informe. Vuelve a intentarlo.';
  }

  protected indent(depth: number): string {
    return '  '.repeat(depth);
  }

  protected when(iso: string): string {
    const date = new Date(iso);
    return `${date.toLocaleDateString('es-CL', { day: '2-digit', month: '2-digit' })} ${date.toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', hour12: false })}`;
  }
}

/** Primer día del mes (0 = este, -1 = el anterior), `YYYY-MM-DD` en la hora del equipo. */
function monthStart(offset: number): string {
  const now = new Date();
  return isoDate(new Date(now.getFullYear(), now.getMonth() + offset, 1));
}

function monthEnd(offset: number): string {
  const now = new Date();
  return isoDate(new Date(now.getFullYear(), now.getMonth() + offset + 1, 0));
}

function isoDate(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function dayMonth(isoDay: string): string {
  const [year, month, day] = isoDay.split('-');
  return `${day}/${month}/${year}`;
}
