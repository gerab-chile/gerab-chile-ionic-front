import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { rxResource, takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { catchError, map, Observable, of, switchMap } from 'rxjs';
import { RealtimeService } from 'src/app/core/services/realtime';
import { WhoamiService } from 'src/app/core/services/whoami';
import { readApiError } from 'src/app/core/utils';
import { AuthService } from 'src/app/modules/auth/pages/data-access';
import { VEHICLE_TYPE_LABELS } from 'src/app/modules/tenant-setup/data-access/operations-labels';
import { thousands } from 'src/app/modules/unit/data-access/vehicle-tablet.labels';
import {
  CentralHeaderComponent,
  ChipComponent,
  ConfirmService,
  DATA_TABLE,
  EmptyStateComponent,
  FieldComponent,
  FormSheetComponent,
  HeadingComponent,
  InputComponent,
  NoticeComponent,
  SectionLabelComponent,
  SegmentedComponent,
  SegmentedOption,
  SelectComponent,
  StatusDotComponent,
  StatusDotState,
  ToastService,
  TplStationScreenComponent,
  SKELETONS,
} from 'src/ui';
import {
  centralNavFor,
  documentLabel,
  Fleet,
  FleetApi,
  FleetFilter,
  FleetRow,
  HistoryLog,
  MaintenanceOrder,
  MaintenanceOrderInput,
  MaintenanceOrderResult,
  MaintenanceStatusInput,
  ORDER_WARNING_LABELS,
  saveFile,
  shortDate,
  VehicleDocument,
  VehicleDocumentInput,
  VehicleHistory,
  VehicleLogsApi,
} from '../../data-access';
import { MaterialNavComponent } from '../shared/material-nav.component';
import { VehicleLogDetailComponent } from '../vehicle-logs/ui/vehicle-log-detail.component';
import { MaintenanceOrderSheetComponent, OrderSheet } from './ui/maintenance-order-sheet.component';
import { DocumentSheet, VehicleDocumentSheetComponent } from './ui/vehicle-document-sheet.component';
import { VehicleHistoryComponent } from './ui/vehicle-history.component';
import { VehicleQrCardComponent } from 'src/app/modules/attendance/ui/vehicle-qr-card.component';

const REFRESH_MS = 30_000;
const LOGS_PER_PAGE = 20;

/**
 * Material mayor › Flota (`docs/diseno/pantallas/escritorio/escritorio-04-material-mayor.jpg`, contrato 12): el resumen
 * de la flota, filtros, la tabla de carros (estado, km, horas de bomba, documento más próximo a vencer y la alerta
 * principal) y, al elegir uno, su hoja de vida. Con `fleet:manage` se crean y mueven órdenes de mantención y documentos.
 */
@Component({
  selector: 'app-fleet',
  imports: [...SKELETONS, 
    VehicleQrCardComponent,
    TplStationScreenComponent,
    CentralHeaderComponent,
    ...DATA_TABLE,
    ChipComponent,
    EmptyStateComponent,
    FieldComponent,
    FormSheetComponent,
    HeadingComponent,
    InputComponent,
    NoticeComponent,
    SectionLabelComponent,
    SegmentedComponent,
    SelectComponent,
    StatusDotComponent,
    MaterialNavComponent,
    MaintenanceOrderSheetComponent,
    VehicleDocumentSheetComponent,
    VehicleHistoryComponent,
    VehicleLogDetailComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-tpl-station-screen asideAt="end">
      <app-central-header tplHeader [tenantName]="$tenantName()" [crestUrl]="$crestUrl()" subtitle="Material mayor · flota y hoja de vida" [nav]="$central().nav" [homeLink]="$central().homeLink" />

      <app-material-nav active="fleet" />

      @if ($fleet(); as fleet) {
        <div class="flex flex-wrap items-center justify-between gap-3">
          <h1 app-heading>Flota · {{ fleet.summary.total }} {{ fleet.summary.total === 1 ? 'carro' : 'carros' }}</h1>
          <div class="flex flex-wrap gap-2">
            <app-chip variant="success">{{ fleet.summary.available }} disponibles</app-chip>
            @if (fleet.summary.onIncident) {
              <app-chip variant="critical">{{ fleet.summary.onIncident }} en emergencia</app-chip>
            }
            @if (fleet.summary.outOfService) {
              <app-chip>{{ fleet.summary.outOfService }} fuera de servicio</app-chip>
            }
            @if (fleet.summary.maintenanceDue) {
              <app-chip variant="info">{{ fleet.summary.maintenanceDue }} con mantención</app-chip>
            }
            @if (fleet.summary.documentsDue) {
              <app-chip variant="warning">{{ fleet.summary.documentsDue }} {{ fleet.summary.documentsDue === 1 ? 'documento por vencer' : 'documentos por vencer' }}</app-chip>
            }
          </div>
        </div>
        @if ($loadError()) {
          <app-notice variant="warning">No pudimos actualizar. Se muestra lo último que llegó.</app-notice>
        }

        <app-segmented class="w-full" label="Estado" [options]="filters" [value]="$filter()" (valueChange)="$filter.set($event)" />
        <div class="flex flex-wrap items-end gap-3">
          @if ($companies().length > 1) {
            <app-field class="w-40" label="Compañía" for="fleet-company">
              <select app-select id="fleet-company" (change)="$companyNumber.set($any($event.target).value || null)">
                <option value="">Todas</option>
                @for (company of $companies(); track company) {
                  <option [value]="company">{{ company }}ª Cía</option>
                }
              </select>
            </app-field>
          }
          <app-field class="w-56" label="Buscar" for="fleet-search">
            <input app-input id="fleet-search" placeholder="Carro o patente" autocomplete="off" [value]="$query()" (input)="$query.set($any($event.target).value)" />
          </app-field>
        </div>

        @if ($rows().length) {
          <div app-table-card>
            <table app-table>
              <thead>
                <tr>
                  <th app-th>Carro</th>
                  <th app-th>Tipo</th>
                  <th app-th>Cía</th>
                  <th app-th>Estado</th>
                  <th app-th class="text-right">Km</th>
                  <th app-th class="text-right">Bomba</th>
                  <th app-th>Documentos</th>
                  <th app-th>Alerta</th>
                </tr>
              </thead>
              <tbody>
                @for (row of $rows(); track row.vehicleId) {
                  <tr app-tr selectable [selected]="row.vehicleId === $selectedId()" (click)="select(row.vehicleId)">
                    <td app-td class="font-mono font-bold whitespace-nowrap">{{ row.code }}</td>
                    <td app-td>
                      <span class="flex flex-col">
                        {{ typeLabels[row.type] }}
                        <!-- Contrato 16: la principal primero. -->
                        @if (row.specialties.length) {
                          <span class="text-caption text-muted-foreground">{{ specialtyNames(row.specialties) }}</span>
                        }
                      </span>
                    </td>
                    <td app-td>{{ row.companyNumber ? row.companyNumber + 'ª' : 'Cuerpo' }}</td>
                    <td app-td>
                      <span class="flex items-center gap-2 whitespace-nowrap" [attr.title]="row.outOfServiceReason">
                        <app-status-dot [state]="dot[row.status]" />
                        {{ statusLabel(row) }}
                      </span>
                    </td>
                    <td app-td class="text-right font-mono">{{ thousands(row.odometerKm) }}</td>
                    <td app-td class="text-right font-mono whitespace-nowrap">{{ row.pumpHours ? thousands(row.pumpHours, 0) + ' h' : '—' }}</td>
                    <td app-td>
                      @if (row.nextDocument && row.nextDocument.state !== 'OK') {
                        <span class="text-warning font-bold">{{ documentLabel(row.nextDocument) }} {{ row.nextDocument.state === 'EXPIRED' ? 'vencido' : shortDate(row.nextDocument.expiresOn) }}</span>
                      } @else {
                        <span class="text-muted-foreground">Al día</span>
                      }
                    </td>
                    <td app-td>
                      @let alerts = tableAlerts(row);
                      @if (alerts[0]; as alert) {
                        <app-chip [variant]="alert.kind === 'MAINTENANCE_OPEN' ? 'critical' : 'warning'" [attr.title]="alertsTitle(row)">
                          {{ shorten(alert.text) }}{{ alerts.length > 1 ? ' +' + (alerts.length - 1) : '' }}
                        </app-chip>
                      }
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        } @else {
          <app-empty-state icon="truck" title="Ningún carro con ese filtro" description="Cambia el estado, la compañía o la búsqueda." />
        }
      } @else if ($loadError()) {
        <app-notice variant="critical">{{ $forbidden() ? 'Tu cuenta no tiene permiso para ver la flota.' : 'No pudimos cargar la flota. Vuelve a intentarlo.' }}</app-notice>
      } @else {
        <app-skeleton size="sm" class="w-60" />
        <app-table-skeleton [rows]="8" [columns]="8" label="Cargando la flota…" />
      }

      <ng-container tplAside>
        @if ($selectedId()) {
          <section class="bg-card border-border rounded-card flex flex-col gap-4 border p-4" aria-label="Hoja de vida">
            @if ($history(); as history) {
              <app-vehicle-history
                [history]="history"
                [onIncident]="$selectedRow()?.status === 'ON_INCIDENT'"
                [logs]="$logs()"
                [hasMoreLogs]="$hasMoreLogs()"
                [closedOrders]="$closedOrders()"
                [canManage]="$canManage()"
                [exporting]="$exporting()"
                (hide)="select(null)"
                (export)="exportHistory(history)"
                (openLog)="$logDispatchId.set($event)"
                (moreLogs)="loadLogs(true)"
                (newOrder)="openOrder()"
                (orderStatus)="changeOrder($event.order, $event.input)"
                (closeOrder)="openClose($event)"
                (editDocument)="openDocument(history.vehicle.code, $event)"
                (deleteDocument)="deleteDocument($event)" />
              @if ($canManageQr()) {
                <app-vehicle-qr-card class="border-border border-t pt-4" [vehicleId]="history.vehicle.id" [vehicleCode]="history.vehicle.code" />
              }
            } @else if (historyResource.error()) {
              <app-notice variant="critical">No pudimos cargar la hoja de vida.</app-notice>
            } @else {
              <app-skeleton size="sm" class="w-2/3" />
              <app-stats-skeleton [count]="5" />
              <app-chart-skeleton label="Cargando la hoja de vida…" />
              <app-list-skeleton [rows]="2" />
            }
          </section>
        } @else {
          <section class="bg-card border-border rounded-card flex flex-col gap-2 border p-4">
            <app-section-label>Hoja de vida</app-section-label>
            <p class="text-body text-muted-foreground">Elige un carro para ver sus cifras, bitácoras, órdenes de mantención y documentos.</p>
          </section>
        }
      </ng-container>
    </app-tpl-station-screen>

    <app-maintenance-order-sheet [sheet]="$orderSheet()" [saving]="$saving()" [error]="$sheetError()" (created)="createOrder($event)" (closed)="closeOrder($event)" (dismiss)="$orderSheet.set(null)" />
    <app-vehicle-document-sheet [sheet]="$documentSheet()" [saving]="$saving()" [error]="$sheetError()" (saved)="saveDocument($event)" (dismiss)="$documentSheet.set(null)" />

    <app-form-sheet [open]="!!$logDispatchId()" [title]="$logTitle()" (dismiss)="$logDispatchId.set(null)">
      @if (logResource.value(); as draft) {
        @if (draft.vehicleLog; as log) {
          <app-vehicle-log-detail [draft]="draft" [log]="log" />
        } @else {
          <p class="text-body text-muted-foreground">Esta bitácora todavía no se cierra.</p>
        }
      } @else if (logResource.error()) {
        <app-notice variant="critical">No pudimos cargar la bitácora.</app-notice>
      } @else {
        <app-list-skeleton [rows]="6" label="Cargando la bitácora…" />
      }
    </app-form-sheet>
  `,
})
export class FleetComponent {
  protected specialtyNames(specialties: readonly { name: string }[]): string {
    return specialties.map((specialty) => specialty.name).join(' · ');
  }

  readonly #api = inject(FleetApi);
  readonly #logsApi = inject(VehicleLogsApi);
  readonly #toast = inject(ToastService);
  readonly #confirm = inject(ConfirmService);
  readonly #whoami = inject(WhoamiService);
  readonly #auth = inject(AuthService);
  readonly #router = inject(Router);
  readonly #route = inject(ActivatedRoute);

  /** El encabezado de la central, o solo Material mayor para quien no opera la central. */
  readonly $central = computed(() => centralNavFor(this.#whoami.$permissions()));
  protected readonly typeLabels = VEHICLE_TYPE_LABELS;
  protected readonly thousands = thousands;
  protected readonly shortDate = shortDate;
  protected readonly documentLabel = documentLabel;
  protected readonly dot: Record<FleetRow['status'], StatusDotState> = { AVAILABLE: 'available', ON_INCIDENT: 'on-scene', OUT_OF_SERVICE: 'inactive' };
  protected readonly filters: SegmentedOption<FleetFilter>[] = [
    { value: 'ALL', label: 'Todos' },
    { value: 'AVAILABLE', label: 'Disponibles' },
    { value: 'ON_INCIDENT', label: 'En emergencia' },
    { value: 'OUT_OF_SERVICE', label: 'Fuera de servicio' },
    { value: 'ALERTS', label: 'Con alertas' },
  ];
  readonly $tenantName = computed(() => this.#whoami.$whoami()?.user.tenantName ?? this.#auth.$user()?.tenantName ?? '');
  readonly $crestUrl = computed(() => this.#whoami.$whoami()?.user.tenantLogoUrl ?? null);
  /** Crear y mover órdenes y documentos (el alcance de compañía lo revisa el backend). */
  protected readonly $canManage = computed(() => this.#whoami.$permissions().has('fleet:manage'));
  /** El QR del carro (contrato 15): quien administra la flota o el cuerpo. */
  protected readonly $canManageQr = computed(() => this.$canManage() || this.#whoami.$permissions().has('tenant-settings:manage'));

  protected readonly $fleet = signal<Fleet | null>(null);
  protected readonly $loadError = signal(false);
  protected readonly $forbidden = signal(false);
  protected readonly $filter = signal<FleetFilter>('ALL');
  protected readonly $companyNumber = signal<string | null>(null);
  protected readonly $query = signal('');
  /** El carro elegido va en la URL: `?vehicle=…`. */
  protected readonly $selectedId = signal<string | null>(this.#route.snapshot.queryParamMap.get('vehicle'));
  readonly #historyVersion = signal(0);

  protected readonly $companies = computed(() =>
    [...new Set((this.$fleet()?.vehicles ?? []).map((row) => row.companyNumber).filter((number): number is number => number !== null))].sort((a, b) => a - b),
  );
  protected readonly $selectedRow = computed(() => this.$fleet()?.vehicles.find((row) => row.vehicleId === this.$selectedId()) ?? null);
  protected readonly $rows = computed(() => {
    const fleet = this.$fleet();
    if (!fleet) return [];
    const query = normalize(this.$query());
    const company = this.$companyNumber();
    return fleet.vehicles.filter((row) => {
      if (company && String(row.companyNumber) !== company) return false;
      if (query && !normalize(row.code).includes(query) && !normalize(row.plate ?? '').includes(query)) return false;
      const filter = this.$filter();
      if (filter === 'ALERTS') return row.alerts.length > 0;
      return filter === 'ALL' || row.status === filter;
    });
  });

  protected readonly historyResource = rxResource({
    params: () => {
      const id = this.$selectedId();
      return id ? { id, version: this.#historyVersion() } : undefined;
    },
    stream: ({ params }) => this.#api.history(params.id),
  });
  /** Lo último cargado del carro elegido: al guardar se recarga sin volver a «Cargando…». */
  protected readonly $history = signal<VehicleHistory | null>(null);
  protected readonly $logs = signal<readonly HistoryLog[]>([]);
  protected readonly $hasMoreLogs = signal(false);
  #logsPage = 1;
  protected readonly $closedOrders = signal<readonly MaintenanceOrder[]>([]);
  protected readonly $exporting = signal(false);

  protected readonly $logDispatchId = signal<string | null>(null);
  protected readonly logResource = rxResource({ params: () => this.$logDispatchId() ?? undefined, stream: ({ params }) => this.#logsApi.draft(params) });
  protected readonly $logTitle = computed(() => {
    const draft = this.logResource.value();
    return draft ? `${draft.vehicleCode} · Emergencia N° ${draft.incidentNumber}` : 'Bitácora';
  });

  protected readonly $orderSheet = signal<OrderSheet | null>(null);
  protected readonly $documentSheet = signal<DocumentSheet | null>(null);
  protected readonly $saving = signal(false);
  protected readonly $sheetError = signal<string | null>(null);
  #writeId = crypto.randomUUID();

  constructor() {
    effect(() => {
      const id = this.$selectedId();
      const loaded = this.historyResource.hasValue() ? this.historyResource.value() : null;
      if (loaded && loaded.vehicle.id === id) this.$history.set(loaded);
      else if (untracked(this.$history)?.vehicle.id !== id) this.$history.set(null);
    });
    // Al elegir otro carro: sus bitácoras y sus órdenes cerradas.
    effect(() => {
      const id = this.$selectedId();
      untracked(() => {
        this.$logs.set([]);
        this.$closedOrders.set([]);
        if (!id) return;
        this.loadLogs(false);
        this.#loadClosedOrders();
      });
    });
    // Contrato 17: carros, despachos y bitácoras avisan por el cuerpo; sin conexión, cada 30 s como antes.
    const realtime = inject(RealtimeService);
    realtime
      .watch({ rooms: () => [realtime.tenantRoom()], types: ['vehicle.updated', 'dispatch.created', 'dispatch.status-changed', 'vehicle-log.changed'], pollMs: REFRESH_MS })
      .pipe(
        switchMap(() =>
          this.#api.fleet().pipe(
            map((fleet) => ({ fleet, error: null as unknown })),
            catchError((error: unknown) => of({ fleet: null, error })),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe(({ fleet, error }) => {
        this.$loadError.set(!fleet);
        this.$forbidden.set(readApiError(error).status === 403);
        if (fleet) this.$fleet.set(fleet);
      });
  }

  select(vehicleId: string | null) {
    this.$selectedId.set(vehicleId);
    void this.#router.navigate([], { queryParams: { vehicle: vehicleId }, replaceUrl: true });
  }

  protected statusLabel(row: FleetRow): string {
    if (row.status === 'OUT_OF_SERVICE') return 'Fuera de servicio';
    return row.status === 'ON_INCIDENT' ? `En emergencia${row.incident ? ' · N° ' + row.incident.number : ''}` : 'Disponible';
  }

  /** Los documentos ya tienen su columna: la alerta muestra mantención, combustible y material. */
  protected tableAlerts(row: FleetRow) {
    return row.alerts.filter((alert) => alert.kind !== 'DOCUMENT_DUE' && alert.kind !== 'DOCUMENT_EXPIRED');
  }

  protected alertsTitle(row: FleetRow): string {
    return row.alerts.map((alert) => alert.text).join(' · ');
  }

  protected shorten(text: string): string {
    return text.length > 18 ? `${text.slice(0, 16)}…` : text;
  }

  loadLogs(more: boolean) {
    const id = this.$selectedId();
    if (!id) return;
    this.#logsPage = more ? this.#logsPage + 1 : 1;
    this.#api.logs(id, this.#logsPage, LOGS_PER_PAGE).subscribe({
      next: ({ data, pagination }) => {
        if (this.$selectedId() !== id) return;
        this.$logs.update((logs) => (more ? [...logs, ...data] : data));
        this.$hasMoreLogs.set(pagination ? this.#logsPage * LOGS_PER_PAGE < pagination.totalItems : false);
      },
      error: () => undefined,
    });
  }

  #loadClosedOrders() {
    const id = this.$selectedId();
    if (!id) return;
    this.#api.orders(id, ['CLOSED']).subscribe({ next: (orders) => this.$selectedId() === id && this.$closedOrders.set(orders), error: () => undefined });
  }

  exportHistory(history: VehicleHistory) {
    this.$exporting.set(true);
    this.#api.exportHistory(history.vehicle.id, history.vehicle.code).subscribe({
      next: (file) => {
        this.$exporting.set(false);
        saveFile(file);
      },
      error: (error) => {
        this.$exporting.set(false);
        const { code, details } = readApiError(error);
        this.#toast.show(code === 'EXPORT_TOO_LARGE' ? `Son ${details['rows']} filas; el máximo es ${details['limit']}. Exporta un período más corto.` : 'No se pudo exportar. Vuelve a intentarlo.', 'error');
      },
    });
  }

  // ---------- Órdenes de mantención ----------

  openOrder() {
    const history = this.$history();
    if (!history) return;
    this.#writeId = crypto.randomUUID();
    this.$sheetError.set(null);
    this.$orderSheet.set({ mode: 'create', vehicleCode: history.vehicle.code });
  }

  openClose(order: MaintenanceOrder) {
    this.$sheetError.set(null);
    this.$orderSheet.set({ mode: 'close', order });
  }

  createOrder(input: MaintenanceOrderInput) {
    const vehicleId = this.$selectedId();
    if (!vehicleId) return;
    this.#save(this.#api.createOrder(vehicleId, this.#writeId, input), (result) => {
      this.$orderSheet.set(null);
      this.#toastOrder(input.takesOutOfService ? 'Orden creada. El carro queda fuera de servicio.' : 'Orden de mantención creada.', result);
    });
  }

  changeOrder(order: MaintenanceOrder, input: MaintenanceStatusInput) {
    this.#save(this.#api.changeOrderStatus(order.id, input), (result) => this.#toastOrder(`«${order.title}» quedó en taller.`, result));
  }

  closeOrder(input: { shop?: string; note?: string }) {
    const sheet = this.$orderSheet();
    if (sheet?.mode !== 'close') return;
    this.#save(this.#api.changeOrderStatus(sheet.order.id, { status: 'CLOSED', ...input }), (result) => {
      this.$orderSheet.set(null);
      this.#toastOrder('Orden cerrada.', result);
    });
  }

  #toastOrder(text: string, result: MaintenanceOrderResult) {
    const warnings = result.warnings.map((warning) => ORDER_WARNING_LABELS[warning]).join(' ');
    this.#toast.show(warnings ? `${text} ${warnings}` : text, result.warnings.includes('VEHICLE_ON_INCIDENT') ? 'warning' : 'success');
  }

  // ---------- Documentos ----------

  openDocument(vehicleCode: string, document: VehicleDocument | null) {
    this.#writeId = crypto.randomUUID();
    this.$sheetError.set(null);
    this.$documentSheet.set({ vehicleCode, document });
  }

  saveDocument({ input, file }: { input: VehicleDocumentInput; file: File | null }) {
    const vehicleId = this.$selectedId();
    const sheet = this.$documentSheet();
    if (!vehicleId || !sheet) return;
    const saved = sheet.document ? this.#api.updateDocument(sheet.document.id, input) : this.#api.createDocument(vehicleId, this.#writeId, input);
    // Con archivo: primero el documento y después su archivo (3 pasos con URL firmada).
    const request = file ? saved.pipe(switchMap((document) => this.#api.uploadDocumentFile(document.id, file))) : saved;
    this.#save(request, () => {
      this.$documentSheet.set(null);
      this.#toast.show(file ? 'Documento y archivo guardados.' : 'Documento guardado.', 'success');
    });
  }

  async deleteDocument(document: VehicleDocument) {
    const ok = await this.#confirm.ask({ title: 'Quitar documento', message: `¿Quitar ${documentLabel(document)} de este carro? Queda en el historial.`, confirmText: 'Quitar', destructive: true });
    if (ok) this.#save(this.#api.deleteDocument(document.id), () => this.#toast.show('Documento quitado.', 'success'));
  }

  /** Guarda y recarga la hoja de vida, las órdenes cerradas y la flota. */
  #save<T>(request: Observable<T>, done: (result: T) => void) {
    this.$saving.set(true);
    this.$sheetError.set(null);
    request.subscribe({
      next: (result) => {
        this.$saving.set(false);
        done(result);
        this.#historyVersion.update((version) => version + 1);
        this.#loadClosedOrders();
        this.#api.fleet().subscribe({ next: (fleet) => this.$fleet.set(fleet), error: () => undefined });
      },
      error: (error) => {
        this.$saving.set(false);
        const text = writeError(error);
        this.$sheetError.set(text);
        if (!this.$orderSheet() && !this.$documentSheet()) this.#toast.show(text, 'error');
        this.#historyVersion.update((version) => version + 1);
      },
    });
  }
}

function writeError(error: unknown): string {
  const { code, details, status } = readApiError(error);
  switch (code) {
    case 'PERMISSION_DENIED':
      return details['scope'] === 'COMPANY' ? 'Este carro es de otra compañía: tu cargo no lo administra.' : 'Tu cuenta no tiene permiso para administrar la flota.';
    case 'MAINTENANCE_ORDER_CLOSED':
      return `Esa orden ya estaba cerrada${typeof details['closedBy'] === 'string' ? ' por ' + details['closedBy'] : ''}.`;
    case 'INVALID_STATUS_TRANSITION':
      return 'La orden cambió hace un momento. Revisa su estado y vuelve a intentarlo.';
    case 'ID_CONFLICT':
      return 'Se repitió un identificador. Vuelve a intentarlo.';
    case 'FILE_TYPE_NOT_ALLOWED':
      return 'Ese archivo no se acepta: solo PDF o imagen.';
    case 'FILE_TOO_LARGE':
      return 'El archivo pesa más de 10 MB.';
    case 'FILE_NOT_UPLOADED':
      return 'El documento se guardó, pero el archivo no alcanzó a subir. Vuelve a adjuntarlo.';
    default:
      return status === 403 ? 'Tu cuenta no tiene permiso para administrar la flota.' : status === 0 ? 'No hay conexión. Vuelve a intentarlo.' : 'No se pudo guardar. Vuelve a intentarlo.';
  }
}

function normalize(text: string): string {
  return text.trim().toUpperCase().replace(/[\s-]/g, '');
}
