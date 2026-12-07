import { FUEL_SOURCE_LABELS, FUEL_TYPE_LABELS, LogisticsApi, pesosText, VehicleFuelLoad } from 'src/app/shared/logistics';
import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { FilesService } from 'src/app/core/services/files';
import { VEHICLE_TYPE_LABELS } from 'src/app/modules/tenant-setup/data-access/operations-labels';
import { FUEL_LABELS, thousands } from 'src/app/modules/unit/data-access/vehicle-tablet.labels';
import { ButtonComponent, ChipComponent, ChipVariant, ColumnChartComponent, ColumnPoint, HeadingComponent, IconComponent, SectionLabelComponent, SegmentedComponent, SegmentedOption, StatComponent, ToastService } from 'src/ui';
import { documentLabel, HistoryLog, longDate, MaintenanceOrder, MaintenanceStatusInput, shortDate, VehicleAttentionKind, VehicleDocument, VehicleHistory } from '../../../data-access';

type Tab = 'summary' | 'logs' | 'orders' | 'documents' | 'fuel';

const ORDER_STATUS: Record<MaintenanceOrder['status'], { label: string; variant: ChipVariant }> = {
  NEW: { label: 'Nueva', variant: 'critical' },
  SCHEDULED: { label: 'Programada', variant: 'info' },
  IN_SHOP: { label: 'En taller', variant: 'warning' },
  CLOSED: { label: 'Cerrada', variant: 'success' },
};
const ATTENTION_TITLES: Record<VehicleAttentionKind, string> = { MAINTENANCE: 'Mantención', DOCUMENT: 'Documento', FUEL: 'Combustible', EQUIPMENT: 'Material', LOG_NOTE: 'Novedad' };
const LOG_STATUS: Record<string, { label: string; variant: ChipVariant }> = {
  PENDING_VALIDATION: { label: 'Por validar', variant: 'warning' },
  APPROVED: { label: 'Aprobada', variant: 'success' },
  OPEN: { label: 'Sin cerrar', variant: 'neutral' },
};
const MONTHS = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

/**
 * Hoja de vida del carro (`escritorio-04`, contrato 12): encabezado con su estado, cifras (km, horas, salidas y km del
 * mes, próxima mantención) y pestañas: resumen (salidas por mes y lo que requiere atención), bitácoras, órdenes de
 * mantención y documentos. Con `fleet:manage` (`canManage`) se crean y mueven órdenes y documentos.
 */
@Component({
  selector: 'app-vehicle-history',
  imports: [ButtonComponent, ChipComponent, ColumnChartComponent, HeadingComponent, IconComponent, SectionLabelComponent, SegmentedComponent, StatComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-4' },
  template: `
    @let history = $history();
    @let vehicle = history.vehicle;
    @let figures = history.figures;
    <div class="flex items-start gap-3">
      <span class="text-alarm-title shrink-0 font-mono">{{ vehicle.code }}</span>
      <div class="flex min-w-0 grow flex-col">
        <h2 app-heading level="card-title">Hoja de vida · {{ typeLabels[vehicle.type] }}</h2>
        <p class="text-body text-muted-foreground">{{ $subtitle() }}</p>
      </div>
      <button app-button variant="text" type="button" aria-label="Ocultar la hoja de vida" (click)="$hide.emit()">Ocultar</button>
    </div>

    <div class="flex flex-wrap items-center justify-between gap-2">
      @if (vehicle.status === 'OUT_OF_SERVICE') {
        <app-chip variant="critical" dot>Fuera de servicio{{ vehicle.outOfServiceReason ? ' · ' + vehicle.outOfServiceReason : '' }}</app-chip>
      } @else if ($onIncident()) {
        <app-chip variant="critical" dot>En emergencia</app-chip>
      } @else {
        <app-chip variant="success" dot>Disponible</app-chip>
      }
      <button app-button variant="tonal" size="md" type="button" [loading]="$exporting()" (click)="$export.emit()">
        <app-icon name="download" [size]="18" />
        Exportar hoja de vida
      </button>
    </div>

    <div class="grid grid-cols-3 gap-2">
      <app-stat [value]="thousands(figures.odometerKm)">Kilometraje</app-stat>
      <app-stat [value]="thousands(figures.pumpHours, 0) + ' h'">Horas de bomba</app-stat>
      <app-stat [value]="figures.departuresThisMonth">Salidas en {{ $monthName() }}</app-stat>
      <app-stat [value]="thousands(figures.kmThisMonth)">Km en {{ $monthName() }}</app-stat>
      <app-stat class="col-span-2" [value]="$nextMaintenance()" [tone]="figures.nextMaintenance ? 'warning' : 'default'">
        Próxima mantención{{ figures.nextMaintenance ? ' · ' + figures.nextMaintenance.title : '' }}
      </app-stat>
      <!-- Contrato 54: con las cargas de combustible y los km de las bitácoras. -->
      <app-stat [value]="figures.fuelConsumptionPer100Km !== null ? thousands(figures.fuelConsumptionPer100Km, 1) + ' L' : 'Sin datos'">Cada 100 km</app-stat>
    </div>

    <app-segmented label="Hoja de vida" [options]="tabs" [value]="$tab()" (valueChange)="$tab.set($event)" />

    @switch ($tab()) {
      @case ('summary') {
        <section class="flex flex-col gap-2" aria-labelledby="departures-title">
          <h3 id="departures-title"><app-section-label>Salidas por mes · últimos 6 meses</app-section-label></h3>
          <app-column-chart label="Salidas por mes, últimos 6 meses" [points]="$bars()" />
        </section>

        <section class="flex flex-col gap-2" aria-labelledby="attention-title">
          <h3 id="attention-title"><app-section-label>Requiere atención</app-section-label></h3>
          @for (item of history.attention; track $index) {
            <div class="rounded-tile flex flex-col gap-0.5 border p-3" [class]="item.kind === 'LOG_NOTE' ? 'bg-info-muted border-info' : 'bg-warning-muted border-warning'">
              <b class="text-caption">{{ attentionTitles[item.kind] }}</b>
              <span class="text-body">{{ item.text }}{{ item.since ? ' · desde el ' + shortDate(item.since) : '' }}</span>
            </div>
          } @empty {
            <p class="text-body text-muted-foreground flex items-center gap-2"><app-icon name="circle-check" [size]="18" class="text-success" />Al día: sin órdenes abiertas, documentos por vencer ni novedades.</p>
          }
        </section>
      }

      @case ('logs') {
        <ul class="flex flex-col" aria-label="Bitácoras del carro">
          @for (log of $logs(); track log.vehicleLogId; let first = $first) {
            <li class="flex flex-col gap-1 py-2.5" [class.border-t]="!first" [class.border-border]="!first">
              <div class="flex items-center justify-between gap-2">
                <button app-button variant="text" type="button" class="px-0!" (click)="$openLog.emit(log.dispatchId)">{{ log.incidentIsDrill ? 'Simulacro S-' : 'Emergencia N° ' }}{{ log.incidentNumber }}/{{ log.incidentYear }}</button>
                <app-chip [variant]="logStatus[log.status]?.variant ?? 'neutral'">{{ log.returnedReason && log.status === 'OPEN' ? 'Devuelta' : (logStatus[log.status]?.label ?? log.status) }}</app-chip>
              </div>
              <p class="text-caption text-muted-foreground">{{ logLine(log) }}</p>
              @if (log.notes) {
                <p class="text-caption">{{ log.notes }}</p>
              }
            </li>
          } @empty {
            <p class="text-body text-muted-foreground">Sin bitácoras todavía.</p>
          }
        </ul>
        @if ($hasMoreLogs()) {
          <button app-button variant="tonal" type="button" class="self-start" (click)="$moreLogs.emit()">Ver más</button>
        }
      }

      @case ('orders') {
        @if ($canManage()) {
          <button app-button variant="tonal" type="button" class="self-start" (click)="$newOrder.emit()">
            <app-icon name="plus" [size]="18" />
            Nueva orden
          </button>
        }
        <ul class="flex flex-col" aria-label="Órdenes de mantención">
          @for (order of $orders(); track order.id; let first = $first) {
            <li class="flex flex-col gap-1.5 py-3" [class.border-t]="!first" [class.border-border]="!first">
              <div class="flex items-start justify-between gap-2">
                <div class="flex min-w-0 flex-col">
                  <b class="text-body">{{ order.title }}</b>
                  <span class="text-caption text-muted-foreground">{{ orderLine(order) }}</span>
                </div>
                <app-chip [variant]="orderStatus[order.status].variant">{{ orderStatus[order.status].label }}</app-chip>
              </div>
              @if (order.description) {
                <p class="text-caption whitespace-pre-line">{{ order.description }}</p>
              }
              @if ($canManage() && order.status !== 'CLOSED') {
                <div class="flex flex-wrap gap-2">
                  @if (order.status !== 'IN_SHOP') {
                    <button app-button variant="tonal" size="md" type="button" (click)="$orderStatus.emit({ order, input: { status: 'IN_SHOP' } })">En taller</button>
                  }
                  <button app-button variant="tonal" size="md" type="button" (click)="$closeOrder.emit(order)">Cerrar orden</button>
                </div>
              }
            </li>
          } @empty {
            <p class="text-body text-muted-foreground">Sin órdenes de mantención.</p>
          }
        </ul>
      }

      @case ('documents') {
        @if ($canManage()) {
          <button app-button variant="tonal" type="button" class="self-start" (click)="$editDocument.emit(null)">
            <app-icon name="plus" [size]="18" />
            Agregar documento
          </button>
        }
        <ul class="flex flex-col" aria-label="Documentos del carro">
          @for (document of $documents(); track document.id; let first = $first) {
            <li class="flex items-center justify-between gap-2 py-2.5" [class.border-t]="!first" [class.border-border]="!first" [class.opacity-55]="document.superseded">
              <div class="flex flex-col">
                <b class="text-body">{{ documentLabel(document) }}{{ document.superseded ? ' · renovado' : '' }}</b>
                <span class="text-caption" [class]="document.state === 'OK' || document.superseded ? 'text-muted-foreground' : 'text-warning font-bold'">
                  {{ document.state === 'EXPIRED' ? 'Venció el ' : 'Vence el ' }}{{ longDate(document.expiresOn) }}
                </span>
                @if (document.fileUrl || document.fileId) {
                  <button type="button" class="text-caption text-accent self-start underline-offset-4 hover:underline" (click)="openFile(document)">Ver archivo</button>
                }
              </div>
              @if ($canManage() && !document.superseded) {
                <div class="flex gap-1">
                  <button app-button variant="text" type="button" (click)="$editDocument.emit(document)">Editar</button>
                  <button app-button variant="text" type="button" [attr.aria-label]="'Quitar ' + documentLabel(document)" (click)="$deleteDocument.emit(document)">
                    <app-icon name="trash-2" [size]="18" />
                  </button>
                </div>
              }
            </li>
          } @empty {
            <p class="text-body text-muted-foreground">Sin documentos registrados.</p>
          }
        </ul>
      }

      <!-- Contrato 54: las cargas de combustible (de la tablet, la logística o la central). -->
      @case ('fuel') {
        <ul class="flex flex-col" aria-label="Cargas de combustible">
          @for (load of $fuelLoads() ?? []; track load.id; let first = $first) {
            <li class="flex flex-col gap-0.5 py-2.5" [class.border-t]="!first" [class.border-border]="!first">
              <b class="text-body"><span class="font-mono">{{ thousands(load.liters, 1) }} L</span> de {{ fuelType(load.fuelType) }} · {{ fuelSource(load.source) }}{{ load.sourceName ? ' (' + load.sourceName + ')' : '' }}</b>
              <span class="text-caption text-muted-foreground">
                {{ longDate(load.occurredAt) }}{{ load.incidentNumber ? ' · emergencia N° ' + load.incidentNumber : '' }}{{ load.odometerKm ? ' · ' + thousands(load.odometerKm) + ' km' : '' }}{{ load.cost ? ' · ' + pesos(load.cost) : '' }}{{ load.recordedBy ? ' · ' + load.recordedBy : '' }}
              </span>
            </li>
          } @empty {
            <p class="text-body text-muted-foreground">{{ $fuelLoads() ? 'Sin cargas de combustible registradas.' : 'Cargando…' }}</p>
          }
        </ul>
      }
    }
  `,
})
export class VehicleHistoryComponent {
  readonly #logistics = inject(LogisticsApi);
  protected readonly $fuelLoads = signal<readonly VehicleFuelLoad[] | null>(null);
  protected readonly fuelType = (type: VehicleFuelLoad['fuelType']) => FUEL_TYPE_LABELS[type].toLowerCase();
  protected readonly fuelSource = (source: VehicleFuelLoad['source']) => FUEL_SOURCE_LABELS[source];
  protected readonly pesos = pesosText;
  readonly #files = inject(FilesService);
  readonly #toast = inject(ToastService);

  /** Abre el archivo con una URL vigente: la de la lista vence a los 10 minutos (contrato 29). */
  protected openFile(document: VehicleDocument) {
    const target = window.open('', '_blank');
    void this.#files.freshUrl(document.fileUrl, document.fileUrlExpiresAt, document.fileId).then((url) => {
      if (url && target) target.location.href = url;
      else {
        target?.close();
        this.#toast.show('El archivo ya no está disponible.', 'warning');
      }
    });
  }

  readonly $history = input.required<VehicleHistory>({ alias: 'history' });
  /** La flota dice si está en una emergencia (la hoja de vida trae el estado del carro). */
  readonly $onIncident = input(false, { alias: 'onIncident' });
  readonly $logs = input<readonly HistoryLog[]>([], { alias: 'logs' });
  readonly $hasMoreLogs = input(false, { alias: 'hasMoreLogs' });
  /** Las cerradas (la hoja de vida trae solo las abiertas). */
  readonly $closedOrders = input<readonly MaintenanceOrder[]>([], { alias: 'closedOrders' });
  readonly $canManage = input(false, { alias: 'canManage' });
  readonly $exporting = input(false, { alias: 'exporting' });
  readonly $hide = output<void>({ alias: 'hide' });
  readonly $export = output<void>({ alias: 'export' });
  readonly $openLog = output<string>({ alias: 'openLog' });
  readonly $moreLogs = output<void>({ alias: 'moreLogs' });
  readonly $newOrder = output<void>({ alias: 'newOrder' });
  readonly $orderStatus = output<{ order: MaintenanceOrder; input: MaintenanceStatusInput }>({ alias: 'orderStatus' });
  readonly $closeOrder = output<MaintenanceOrder>({ alias: 'closeOrder' });
  readonly $editDocument = output<VehicleDocument | null>({ alias: 'editDocument' });
  readonly $deleteDocument = output<VehicleDocument>({ alias: 'deleteDocument' });

  protected readonly typeLabels = VEHICLE_TYPE_LABELS;
  protected readonly orderStatus = ORDER_STATUS;
  protected readonly attentionTitles = ATTENTION_TITLES;
  protected readonly logStatus = LOG_STATUS;
  protected readonly thousands = thousands;
  protected readonly shortDate = shortDate;
  protected readonly longDate = longDate;
  protected readonly documentLabel = documentLabel;
  protected readonly tabs: SegmentedOption<Tab>[] = [
    { value: 'summary', label: 'Resumen' },
    { value: 'logs', label: 'Bitácoras' },
    { value: 'orders', label: 'Mantenciones' },
    { value: 'documents', label: 'Documentos' },
    { value: 'fuel', label: 'Combustible' },
  ];

  protected readonly $tab = signal<Tab>('summary');
  protected readonly $subtitle = computed(() => {
    const vehicle = this.$history().vehicle;
    const parts = [
      vehicle.companyNumber ? `${vehicle.companyNumber}ª Compañía` : 'Cuerpo',
      [vehicle.brand, vehicle.model, vehicle.year].filter(Boolean).join(' ') || null,
      vehicle.plate ? `patente ${vehicle.plate}` : null,
    ];
    return parts.filter(Boolean).join(' · ');
  });
  protected readonly $monthName = computed(() => MONTHS[new Date().getMonth()]!.toLowerCase());
  protected readonly $nextMaintenance = computed(() => {
    const next = this.$history().figures.nextMaintenance;
    if (!next) return 'Sin programar';
    if (next.kmLeft !== null) return next.kmLeft >= 0 ? `en ${thousands(next.kmLeft)} km` : `pasada por ${thousands(-next.kmLeft)} km`;
    if (next.daysLeft !== null) return next.daysLeft >= 0 ? `en ${next.daysLeft} ${next.daysLeft === 1 ? 'día' : 'días'}` : `atrasada ${-next.daysLeft} días`;
    return next.dueOn ? `el ${shortDate(next.dueOn)}` : '—';
  });
  protected readonly $bars = computed<ColumnPoint[]>(() =>
    this.$history().departuresByMonth.map((month) => ({
      label: MONTHS[Number(month.month.slice(5, 7)) - 1]!,
      value: month.departures,
      detail: `${month.departures} ${month.departures === 1 ? 'salida' : 'salidas'}, ${thousands(month.km)} km`,
    })),
  );
  /** Las abiertas primero (las trae la hoja de vida), después las cerradas, más nuevas arriba. */
  protected readonly $orders = computed(() => [...this.$history().openOrders, ...[...this.$closedOrders()].sort((a, b) => (b.closedAt ?? '').localeCompare(a.closedAt ?? ''))]);
  /** Vigentes primero, por vencimiento; las renovadas al final. */
  protected readonly $documents = computed(() =>
    [...this.$history().documents].sort((a, b) => Number(a.superseded) - Number(b.superseded) || a.expiresOn.localeCompare(b.expiresOn)),
  );

  constructor() {
    // Al cambiar de carro, vuelve al resumen.
    let current: string | null = null;
    effect(() => {
      const id = this.$history().vehicle.id;
      if (current !== null && current !== id) this.$tab.set('summary');
      current = id;
    });
    // Contrato 54: las cargas de combustible se piden al abrir su pestaña (y de nuevo al cambiar de carro).
    effect(() => {
      if (this.$tab() !== 'fuel') return;
      const id = this.$history().vehicle.id;
      this.$fuelLoads.set(null);
      this.#logistics.fuelLoads(id).subscribe({ next: (loads) => this.$fuelLoads.set(loads), error: () => this.$fuelLoads.set([]) });
    });
  }

  protected logLine(log: HistoryLog): string {
    const parts = [
      log.closedAt ? `Cerrada el ${shortDate(log.closedAt)}` : log.departedAt ? `Salió el ${shortDate(log.departedAt)}` : null,
      log.kmTraveled !== null ? `${thousands(log.kmTraveled)} km` : null,
      log.fuelLevel ? `combustible ${FUEL_LABELS[log.fuelLevel]}` : null,
      log.maintenanceRequested ? 'pidió mantención' : null,
    ];
    return parts.filter(Boolean).join(' · ');
  }

  protected orderLine(order: MaintenanceOrder): string {
    if (order.status === 'CLOSED') return `Cerrada el ${shortDate(order.closedAt ?? order.updatedAt)}${order.closedBy ? ' por ' + order.closedBy : ''}${order.shop ? ' · ' + order.shop : ''}${order.closeNote ? ' · ' + order.closeNote : ''}`;
    const origin = order.source === 'VEHICLE_LOG' ? `Creada desde la bitácora${order.incident ? ` de la N° ${order.incident.number}` : ''}` : `Creada${order.createdBy ? ' por ' + order.createdBy : ''}`;
    const due = order.dueKm !== null ? ` · programada a los ${thousands(order.dueKm)} km` : order.dueOn ? ` · programada para el ${shortDate(order.dueOn)}` : '';
    const shop = order.status === 'IN_SHOP' && order.shop ? ` · ${order.shop}` : '';
    const out = order.takesOutOfService ? ' · saca el carro de servicio' : '';
    return `${origin} · ${shortDate(order.createdAt)}${due}${shop}${out}`;
  }
}
