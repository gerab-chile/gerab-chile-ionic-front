import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, signal, WritableSignal } from '@angular/core';
import { QrScannerService } from 'src/app/core/services/qr-scanner';
import { clockTime } from 'src/app/modules/dispatch/data-access/dispatch-labels';
import { EquipmentInventoryApi } from 'src/app/shared/equipment';
import {
  ButtonComponent,
  CheckboxComponent,
  ChipComponent,
  ChoiceChipComponent,
  FieldComponent,
  FormSheetComponent,
  HeadingComponent,
  IconComponent,
  InputComponent,
  NoticeComponent,
  SectionLabelComponent,
  SelectComponent,
  ToastService,
} from 'src/ui';
import {
  ALERT_ICONS,
  DONATION_CATEGORIES,
  DONATION_CATEGORY_LABELS,
  DonationCategory,
  DonationCenter,
  FUEL_SOURCE_LABELS,
  FUEL_SOURCES,
  FUEL_TYPE_LABELS,
  FUEL_TYPES,
  FuelSource,
  FuelType,
  hoursText,
  institutionText,
  isOpenRequest,
  litersText,
  liveSupply,
  Logistics,
  LOGISTICS_REJECTION_LABELS,
  LogisticsEventInput,
  LogisticsFields,
  LogisticsRequest,
  LogisticsRequestKind,
  LogisticsSender,
  LogisticsTask,
  LogisticsTaskKind,
  managedExternally,
  MATERIAL_REASON_LABELS,
  MATERIAL_REASONS,
  MaterialReportReason,
  NEXT_STEP,
  pesosText,
  REQUEST_KIND_LABELS,
  REQUEST_KINDS,
  REQUEST_STATUS,
  resourceOfRequest,
  RESOURCES,
  SUPPLY_SOURCE_LABELS,
  SUPPLY_SOURCES,
  SupplyKind,
  SupplySource,
  supplyText,
  Tanker,
  TANKER_STATES,
  TASK_KIND_LABELS,
  TASK_KINDS,
} from './logistics';
import { LogisticsApi } from './logistics.api';

export type LogisticsTab = 'summary' | 'water' | 'supply' | 'fuel' | 'material' | 'donations' | 'tasks';
/** Un carro de la emergencia (para cargas de combustible, cisternas y material). */
export type LogisticsVehicle = Readonly<{ dispatchId: string; vehicleId: string; label: string }>;
export type LogisticsRef = Readonly<{ id: string; label: string }>;
export type LogisticsPerson = Readonly<{ firefighterId: string; name: string }>;
type Point = Readonly<{ lat: number; lng: number }>;

const TABS: readonly Readonly<{ tab: LogisticsTab; label: string; icon: string }>[] = [
  { tab: 'summary', label: 'Resumen', icon: 'clipboard-check' },
  { tab: 'water', label: 'Agua', icon: 'droplets' },
  { tab: 'supply', label: 'Alimentación', icon: 'utensils' },
  { tab: 'fuel', label: 'Combustible', icon: 'fuel' },
  { tab: 'material', label: 'Material', icon: 'package' },
  { tab: 'donations', label: 'Donaciones', icon: 'warehouse' },
  { tab: 'tasks', label: 'Tareas', icon: 'users' },
];

interface RequestDraft { kind: LogisticsRequestKind; quantity: string; note: string; target: string }
interface DeliveryDraft { target: string; qr: string | null; label: string; food: boolean; hydration: boolean; portions: string; source: SupplySource; sourceName: string; fromStock: boolean; requestId: string | null }
interface ReceiptDraft { kind: 'FOOD' | 'HYDRATION' | 'FUEL'; quantity: string; source: SupplySource; sourceName: string }
interface PointDraft { sourceId: string; name: string }
interface TankerDraft { target: string; capacity: string }
interface CycleDraft { tanker: Tanker; pointId: string; sectorId: string }
interface FuelDraft { target: string; liters: string; fuelType: FuelType; source: FuelSource; sourceName: string; cost: string; odometer: string; file: File | null }
interface MaterialDraft { itemId: string; quantity: string; vehicleId: string; reason: MaterialReportReason; note: string; file: File | null }
interface CenterDraft { savedId: string; name: string; address: string }
interface DonationInDraft { centerId: string; category: DonationCategory; item: string; quantity: string; unit: string; donor: string }
interface DonationOutDraft { centerId: string; stock: string; quantity: string; target: string; community: string; food: boolean; hydration: boolean; portions: string }
interface TaskDraft { id: string; isNew: boolean; kind: LogisticsTaskKind; title: string; slots: string; from: string; to: string; license: string; notify: boolean }

/** Hora local «HH:mm» de hoy como ISO (o null). */
function todayAt(time: string): string | null {
  if (!/^\d{2}:\d{2}$/.test(time)) return null;
  const [hours, minutes] = time.split(':').map(Number);
  const date = new Date();
  date.setHours(hours!, minutes!, 0, 0);
  return date.toISOString();
}

/**
 * Panel de logística (contrato 54, T-136): lo que gestiona el jefe de logística, separado de operaciones, como manda el
 * SCI. Pestañas: Resumen (quién gestiona cada recurso, avisos y pedidos), Agua (puntos de carga y cisternas),
 * Alimentación (entregas por QR o de la lista, «sin comer» y «sin beber»), Combustible, Material, Donaciones y Tareas.
 *
 * Lo que se toca sale por `send` (la cola del oficial o de la tablet, o el lote de la central). Con `view` LIMITED (jefe
 * de sector o voluntario con tarea) solo hay pedidos y tareas; con un recurso de otra institución, solo se registra lo
 * que llega.
 */
@Component({
  selector: 'app-logistics',
  imports: [
    NgTemplateOutlet,
    ButtonComponent,
    CheckboxComponent,
    ChipComponent,
    ChoiceChipComponent,
    FieldComponent,
    FormSheetComponent,
    HeadingComponent,
    IconComponent,
    InputComponent,
    NoticeComponent,
    SectionLabelComponent,
    SelectComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-4' },
  template: `
    @let lg = $logistics();
    @let full = $full();
    <div class="flex flex-wrap items-center gap-2">
      <h2 app-heading level="card-title" class="grow">Logística</h2>
      @if ($editable()) {
        <button app-button type="button" variant="tonal" (click)="openRequest(null)">
          <app-icon name="plus" [size]="20" />
          Pedir a logística
        </button>
      }
    </div>
    @if (lg.frozen) {
      <app-notice variant="info">La emergencia está cerrada. Material y donaciones se pueden registrar 7 días más.</app-notice>
    }
    @if (!full) {
      <app-notice variant="info">Ves tus pedidos y las tareas de logística. El resto lo lleva el jefe de logística.</app-notice>
    }

    <div class="flex flex-wrap gap-2" role="tablist" aria-label="Logística">
      @for (item of $tabs(); track item.tab) {
        <button app-choice-chip role="tab" [attr.aria-selected]="$tab() === item.tab" [selected]="$tab() === item.tab" (click)="$tab.set(item.tab)">
          <app-icon [name]="item.icon" [size]="16" />
          {{ item.label }}{{ tabCount(item.tab) }}
        </button>
      }
    </div>

    @switch ($tab()) {
      <!-- ================= Resumen ================= -->
      @case ('summary') {
        <section class="flex flex-col gap-3" aria-labelledby="lg-chief">
          <app-section-label id="lg-chief">Jefe de logística</app-section-label>
          <div class="flex flex-wrap items-center gap-2">
            <span class="text-body-lg grow font-bold">{{ lg.chief?.name ?? 'Sin jefe de logística' }}</span>
            @if (lg.chief) {
              <app-chip variant="neutral">{{ chiefSource(lg.chief.source) }}</app-chip>
            }
            @if ($canAppoint() && $editable()) {
              <button app-button type="button" variant="text" (click)="openChief()">{{ lg.chief?.source === 'APPOINTED' ? 'Cambiar' : 'Nombrar' }}</button>
            }
          </div>
        </section>

        <section class="flex flex-col gap-2" aria-labelledby="lg-resources">
          <app-section-label id="lg-resources">Quién gestiona cada recurso</app-section-label>
          <ul class="flex flex-col gap-1">
            @for (item of resources; track item.resource) {
              @let res = lg.settings.resources[item.resource];
              <li class="border-border flex flex-wrap items-center gap-x-3 gap-y-1 border-b py-2">
                <app-icon [name]="item.icon" [size]="18" />
                <span class="text-body grow"><b>{{ item.label }}</b> · {{ institution(res) }}</span>
                @if (res.institutionPhone) {
                  <a app-button variant="text" [href]="'tel:' + res.institutionPhone"><app-icon name="phone" [size]="18" />Llamar</a>
                }
              </li>
            }
          </ul>
        </section>

        <section class="flex flex-col gap-2" aria-labelledby="lg-alerts">
          <app-section-label id="lg-alerts">Avisos</app-section-label>
          @for (alert of lg.alerts; track $index) {
            <app-notice [variant]="alert.kind === 'WATER_SHORTAGE' || alert.kind === 'FOOD_OVERDUE' || alert.kind === 'HYDRATION_OVERDUE' ? 'warning' : 'info'" [icon]="alertIcon(alert.kind)">{{ alert.text }}</app-notice>
          } @empty {
            <p class="text-body text-muted-foreground">Sin avisos.</p>
          }
        </section>

        <ng-container *ngTemplateOutlet="requestList" />
      }

      <!-- ================= Agua ================= -->
      @case ('water') {
        @let water = lg.water;
        <section class="flex flex-col gap-3" aria-labelledby="lg-flow">
          <app-section-label id="lg-flow">Agua para el fuego · {{ institution(lg.settings.resources.WATER) }}</app-section-label>
          <div class="flex flex-wrap items-center gap-2">
            <span class="text-title font-mono">{{ liters(water.deliveredLastHour) }} L</span>
            <span class="text-body text-muted-foreground grow">en la última hora{{ water.neededLitersPerHour ? ' · se necesitan ' + liters(water.neededLitersPerHour) + ' L/h' : '' }}</span>
            @if (water.short) {
              <app-chip variant="critical"><app-icon name="triangle-alert" [size]="14" />Faltan cisternas</app-chip>
            }
            @if (full && $editable()) {
              <button app-button type="button" variant="text" (click)="openNeed()">Litros por hora</button>
            }
          </div>
          @if (water.bySector.length) {
            <p class="text-body text-muted-foreground">
              @for (item of water.bySector; track $index) {
                <span class="mr-3">{{ sectorName(item.sectorId) }}: <b class="font-mono">{{ liters(item.liters) }} L</b></span>
              }
            </p>
          }
        </section>

        <section class="flex flex-col gap-2" aria-labelledby="lg-points">
          <div class="flex flex-wrap items-center gap-2">
            <app-section-label id="lg-points" class="grow">Puntos de carga</app-section-label>
            @if (full && $editable()) {
              <button app-button type="button" variant="text" (click)="openPoint()"><app-icon name="plus" [size]="18" />Activar punto</button>
            }
          </div>
          <ul class="flex flex-col gap-2">
            @for (point of $openPoints(); track point.id) {
              <li class="bg-background rounded-tile flex flex-wrap items-center gap-2 p-3">
                <app-icon name="map-pin" [size]="18" />
                <span class="text-body grow font-bold">{{ point.name }}</span>
                <app-chip [variant]="point.queue.length > 1 ? 'warning' : 'neutral'">{{ point.queue.length ? 'Cola: ' + queueText(point.queue) : 'Sin cola' }}</app-chip>
                @if (full && $editable()) {
                  <button app-button type="button" variant="text" (click)="closePoint(point.id)">Cerrar</button>
                }
              </li>
            } @empty {
              <li class="text-body text-muted-foreground">Ningún punto de carga activo.</li>
            }
          </ul>
        </section>

        <section class="flex flex-col gap-2" aria-labelledby="lg-tankers">
          <div class="flex flex-wrap items-center gap-2">
            <app-section-label id="lg-tankers" class="grow">Cisternas</app-section-label>
            @if (full && $editable()) {
              <button app-button type="button" variant="text" (click)="openTanker(null)"><app-icon name="plus" [size]="18" />Marcar cisterna</button>
            }
          </div>
          <ul class="flex flex-col gap-2">
            @for (tanker of water.tankers; track tanker.key) {
              @let state = tankerState(tanker.state);
              @let next = nextStep(tanker.state);
              <li class="bg-background rounded-tile flex flex-col gap-2 p-3">
                <div class="flex flex-wrap items-center gap-2">
                  <span class="text-body-lg grow font-mono font-bold">{{ tanker.label }}</span>
                  <app-chip [variant]="state.tone"><app-icon [name]="state.icon" [size]="14" />{{ state.label }}{{ tanker.since ? ' · ' + clock(tanker.since) : '' }}</app-chip>
                </div>
                <p class="text-body text-muted-foreground">
                  {{ tanker.capacityLiters ? liters(tanker.capacityLiters) + ' L' : 'Sin capacidad' }} · {{ tanker.cycles }} {{ tanker.cycles === 1 ? 'vuelta' : 'vueltas' }}{{ tanker.avgCycleMinutes ? ' · ' + hours(tanker.avgCycleMinutes) + ' por vuelta' : '' }}{{ tanker.pointId ? ' · ' + pointName(tanker.pointId) : '' }}
                </p>
                @for (warning of tanker.warnings; track warning) {
                  <app-notice variant="warning">{{ warningText(warning) }}</app-notice>
                }
                @if (full && $editable()) {
                  <div class="flex flex-wrap gap-2">
                    <button app-button type="button" variant="tonal" (click)="openCycle(tanker)"><app-icon [name]="next.icon" [size]="18" />{{ next.label }}</button>
                    <button app-button type="button" variant="text" (click)="openTanker(tanker)">Capacidad</button>
                  </div>
                }
              </li>
            } @empty {
              <li class="text-body text-muted-foreground">Ninguna cisterna. Marca un carro o una unidad externa como cisterna.</li>
            }
          </ul>
        </section>
      }

      <!-- ================= Alimentación e hidratación ================= -->
      @case ('supply') {
        @let supply = lg.supply;
        <section class="flex flex-col gap-2" aria-labelledby="lg-supply">
          <app-section-label id="lg-supply">Alimentación · {{ institution(lg.settings.resources.FOOD) }} · Hidratación · {{ institution(lg.settings.resources.HYDRATION) }}</app-section-label>
          <p class="text-caption text-muted-foreground">Aviso a las {{ lg.settings.foodAlertHours }} h sin comer y a las {{ lg.settings.hydrationAlertHours }} h sin beber, desde la última entrega o desde que llegó.</p>
          @if ($stockText(); as stock) {
            <p class="text-body">Stock de la emergencia: {{ stock }}</p>
          }
          @if ($editable()) {
            <div class="flex flex-wrap gap-2">
              <button app-button type="button" (click)="scanDelivery()"><app-icon name="scan-qr-code" [size]="20" />Entregar leyendo QR</button>
              @if (full) {
                <button app-button type="button" variant="tonal" (click)="openReceipt()"><app-icon name="package" [size]="20" />Registrar lo que llegó</button>
              }
            </div>
          }
        </section>

        <ul class="flex flex-col gap-2" aria-label="Equipos en terreno">
          @for (row of $supplyRows(); track row.unit.key) {
            <li class="bg-background rounded-tile flex flex-col gap-2 p-3">
              <div class="flex flex-wrap items-center gap-2">
                <span class="text-body-lg grow font-mono font-bold">{{ row.unit.label }}</span>
                @if (row.live.foodOverdue) {
                  <app-chip variant="critical"><app-icon name="utensils" [size]="14" />{{ hours(row.live.foodMinutes) }} sin comer</app-chip>
                }
                @if (row.live.hydrationOverdue) {
                  <app-chip variant="critical"><app-icon name="cup-soda" [size]="14" />{{ hours(row.live.hydrationMinutes) }} sin beber</app-chip>
                }
              </div>
              <p class="text-body text-muted-foreground">{{ row.text }}{{ row.unit.sectorId ? ' · ' + sectorName(row.unit.sectorId) : '' }}</p>
              @if ($editable()) {
                <button app-button type="button" variant="tonal" class="self-start" (click)="openDelivery(row.unit.key, row.unit.label, null)"><app-icon name="check" [size]="18" />Entregar</button>
              }
            </li>
          } @empty {
            <li class="text-body text-muted-foreground">Nadie en terreno todavía.</li>
          }
        </ul>

        @if (supply.byShift.length) {
          <section class="flex flex-col gap-1" aria-labelledby="lg-shifts">
            <app-section-label id="lg-shifts">Por turno</app-section-label>
            @for (shift of supply.byShift; track $index) {
              <p class="text-body">{{ shift.from ? clock(shift.from) : 'Inicio' }} a {{ shift.to ? clock(shift.to) : 'ahora' }}: <b class="font-mono">{{ shift.foodPortions }}</b> raciones · <b class="font-mono">{{ shift.hydrationPortions }}</b> de hidratación</p>
            }
          </section>
        }

        <section class="flex flex-col gap-1" aria-labelledby="lg-deliveries">
          <app-section-label id="lg-deliveries">Últimas entregas</app-section-label>
          @for (delivery of supply.deliveries.slice(0, 12); track delivery.id) {
            <p class="text-body border-border border-b py-1.5">
              <span class="font-mono">{{ clock(delivery.occurredAt) }}</span> · <b>{{ delivery.label }}</b> · {{ kindsText(delivery.kinds) }} · {{ delivery.portions }} {{ delivery.portions === 1 ? 'ración' : 'raciones' }} · {{ delivery.sourceName ?? sourceText(delivery.source) }}
            </p>
          } @empty {
            <p class="text-body text-muted-foreground">Sin entregas todavía.</p>
          }
        </section>
        <ng-container *ngTemplateOutlet="requestList" />
      }

      <!-- ================= Combustible ================= -->
      @case ('fuel') {
        <section class="flex flex-col gap-2" aria-labelledby="lg-fuel">
          <app-section-label id="lg-fuel">Combustible · {{ institution(lg.settings.resources.FUEL) }}</app-section-label>
          <div class="flex flex-wrap items-center gap-2">
            <span class="text-title font-mono">{{ liters(lg.fuel.litersTotal) }} L</span>
            <span class="text-body text-muted-foreground grow">cargados en la emergencia</span>
            @if (full && $editable()) {
              <button app-button type="button" (click)="openFuel()"><app-icon name="fuel" [size]="20" />Registrar carga</button>
            }
          </div>
          <ul class="flex flex-col gap-1">
            @for (load of lg.fuel.loads; track load.id) {
              <li class="text-body border-border border-b py-1.5">
                <span class="font-mono">{{ clock(load.occurredAt) }}</span> · <b class="font-mono">{{ load.vehicleCode ?? load.equipmentName ?? 'Bidones' }}</b> · {{ liters(load.liters) }} L de {{ fuelType(load.fuelType) }} · {{ load.sourceName ?? fuelSource(load.source) }}{{ load.cost ? ' · ' + pesos(load.cost) : '' }}
              </li>
            } @empty {
              <li class="text-body text-muted-foreground">Sin cargas de combustible.</li>
            }
          </ul>
        </section>
      }

      <!-- ================= Material ================= -->
      @case ('material') {
        <section class="flex flex-col gap-2" aria-labelledby="lg-material">
          <div class="flex flex-wrap items-center gap-2">
            <app-section-label id="lg-material" class="grow">Material perdido o dañado</app-section-label>
            @if ($editable()) {
              <button app-button type="button" variant="tonal" (click)="openMaterial()"><app-icon name="triangle-alert" [size]="18" />Reportar material</button>
            }
          </div>
          <ul class="flex flex-col gap-1">
            @for (report of lg.material.reports; track report.id) {
              <li class="text-body border-border border-b py-1.5">
                <span class="font-mono">{{ clock(report.occurredAt) }}</span> · <b>{{ report.itemName }}</b> · {{ report.quantity }} · {{ materialReason(report.reason) }}{{ report.note ? ' · ' + report.note : '' }}
              </li>
            } @empty {
              <li class="text-body text-muted-foreground">Nada reportado.</li>
            }
          </ul>
        </section>
        @if (lg.material.toReplace.length) {
          <section class="flex flex-col gap-2" aria-labelledby="lg-replace">
            <app-section-label id="lg-replace">Material por reponer</app-section-label>
            @for (group of lg.material.toReplace; track $index) {
              <div class="bg-background rounded-tile flex flex-col gap-1 p-3">
                <b class="text-body">{{ group.companyName ?? 'Del cuerpo' }}</b>
                @for (item of group.items; track item.itemId) {
                  <span class="text-body">{{ item.name }} · <b class="font-mono">{{ item.quantity }}</b></span>
                }
              </div>
            }
          </section>
        }
      }

      <!-- ================= Donaciones ================= -->
      @case ('donations') {
        <section class="flex flex-col gap-2" aria-labelledby="lg-donations">
          <div class="flex flex-wrap items-center gap-2">
            <app-section-label id="lg-donations" class="grow">Centros de acopio</app-section-label>
            @if (full && $editable()) {
              <button app-button type="button" variant="text" (click)="openCenter()"><app-icon name="plus" [size]="18" />Activar centro</button>
            }
          </div>
          @for (center of lg.donations.centers; track center.id) {
            <div class="bg-background rounded-tile flex flex-col gap-2 p-3">
              <div class="flex flex-wrap items-center gap-2">
                <span class="text-body-lg grow font-bold">{{ center.name }}</span>
                @if (center.address) {
                  <span class="text-body text-muted-foreground">{{ center.address }}</span>
                }
              </div>
              @for (item of center.stock ?? []; track $index) {
                <span class="text-body">{{ item.item }} · <b class="font-mono">{{ item.quantity }}</b> {{ item.unit }} <span class="text-muted-foreground">· {{ donationCategory(item.category) }}</span></span>
              } @empty {
                <span class="text-body text-muted-foreground">Sin stock.</span>
              }
              @if ($editable()) {
                <div class="flex flex-wrap gap-2">
                  <button app-button type="button" variant="tonal" (click)="openDonationIn(center.id)"><app-icon name="plus" [size]="18" />Llegó</button>
                  @if (center.stock?.length) {
                    <button app-button type="button" variant="tonal" (click)="openDonationOut(center.id)"><app-icon name="truck" [size]="18" />Entregar</button>
                  }
                </div>
              }
            </div>
          } @empty {
            <p class="text-body text-muted-foreground">Ningún centro de acopio activo en esta emergencia.</p>
          }
        </section>
        <section class="flex flex-col gap-1" aria-labelledby="lg-movements">
          <app-section-label id="lg-movements">Entradas y salidas</app-section-label>
          @for (movement of lg.donations.movements.slice(0, 20); track movement.id) {
            <p class="text-body border-border border-b py-1.5">
              <span class="font-mono">{{ clock(movement.occurredAt) }}</span> · {{ movement.direction === 'IN' ? 'Llegó' : 'Salió' }} · <b>{{ movement.quantity }} {{ movement.unit }}</b> de {{ movement.item }}{{ movement.direction === 'IN' ? ' · ' + (movement.donorName ?? 'Anónimo') : movement.label ? ' a ' + movement.label : '' }}
            </p>
          } @empty {
            <p class="text-body text-muted-foreground">Sin movimientos.</p>
          }
        </section>
      }

      <!-- ================= Tareas ================= -->
      @case ('tasks') {
        <section class="flex flex-col gap-2" aria-labelledby="lg-tasks">
          <div class="flex flex-wrap items-center gap-2">
            <app-section-label id="lg-tasks" class="grow">Tareas de logística</app-section-label>
            @if (full && $editable()) {
              <button app-button type="button" variant="tonal" (click)="openTask(null)"><app-icon name="plus" [size]="18" />Nueva tarea</button>
            }
          </div>
          <p class="text-caption text-muted-foreground">Las toman desde su celular los voluntarios que no van al fuego. Cuentan como asistencia.</p>
          @for (task of $tasks(); track task.id) {
            <article class="bg-background rounded-tile flex flex-col gap-2 p-3" [attr.aria-label]="task.title">
              <div class="flex flex-wrap items-center gap-2">
                <span class="text-body-lg grow font-bold">{{ task.title }}</span>
                @if (task.closedAt) {
                  <app-chip variant="neutral">Cerrada</app-chip>
                } @else {
                  <app-chip [variant]="task.openSlots ? 'warning' : 'success'"><app-icon [name]="task.openSlots ? 'users' : 'circle-check'" [size]="14" />{{ task.slots - task.openSlots }} de {{ task.slots }}</app-chip>
                }
              </div>
              <p class="text-body text-muted-foreground">{{ taskKind(task.kind) }}{{ task.startsAt ? ' · ' + clock(task.startsAt) : '' }}{{ task.endsAt ? ' a ' + clock(task.endsAt) : '' }}{{ task.requirementText ? ' · pide ' + task.requirementText : '' }}</p>
              @for (member of task.members; track member.firefighterId) {
                <div class="border-border flex flex-wrap items-center gap-2 border-t pt-2">
                  <span class="text-body grow">{{ member.name }} · {{ member.finishedAt ? 'terminó ' + clock(member.finishedAt) : member.arrivedAt ? 'llegó ' + clock(member.arrivedAt) : 'en camino' }}{{ member.hours ? ' · ' + member.hours + ' h' : '' }}</span>
                  @if (full && $editable() && !task.closedAt) {
                    @if (!member.arrivedAt) {
                      <button app-button type="button" variant="text" (click)="memberAction(task, member.firefighterId, 'ARRIVED')">Llegó</button>
                    } @else if (!member.finishedAt) {
                      <button app-button type="button" variant="text" (click)="memberAction(task, member.firefighterId, 'FINISHED')">Terminó</button>
                    }
                    <button app-button type="button" variant="text" (click)="memberAction(task, member.firefighterId, 'REMOVED')">Quitar</button>
                  }
                </div>
              }
              @if (full && $editable() && !task.closedAt) {
                <div class="flex flex-wrap gap-2">
                  <button app-button type="button" variant="text" (click)="openTask(task)">Editar</button>
                  <button app-button type="button" variant="text" (click)="closeTask(task)">Cerrar tarea</button>
                </div>
              }
            </article>
          } @empty {
            <p class="text-body text-muted-foreground">Sin tareas de logística.</p>
          }
        </section>
      }
    }

    <!-- Pedidos (Resumen y Alimentación) -->
    <ng-template #requestList>
      <section class="flex flex-col gap-2" aria-labelledby="lg-requests">
        <app-section-label id="lg-requests">Pedidos</app-section-label>
        @for (request of $requests(); track request.id) {
          @let status = requestStatus(request.status);
          <article class="bg-background rounded-tile flex flex-col gap-2 p-3" [attr.aria-label]="request.label">
            <div class="flex flex-wrap items-center gap-2">
              <span class="text-body grow"><b>{{ request.label }}</b> pide {{ requestKind(request.kind) }}{{ request.quantity ? ' · ' + request.quantity : '' }}</span>
              <app-chip [variant]="status.tone"><app-icon [name]="status.icon" [size]="14" />{{ status.label }}</app-chip>
            </div>
            <p class="text-caption text-muted-foreground">{{ clock(request.requestedAt) }}{{ request.requestedByName ? ' · ' + request.requestedByName : '' }}{{ request.note ? ' · ' + request.note : '' }}</p>
            @if (request.institution; as inst) {
              <p class="text-body">Lo gestiona {{ inst.name ?? 'otra institución' }}.
                @if (inst.phone) {
                  <a class="text-primary font-bold underline" [href]="'tel:' + inst.phone">Llamar {{ inst.phone }}</a>
                }
              </p>
            }
            @if (full && $editable() && isOpen(request)) {
              <div class="flex flex-wrap gap-2">
                @if (request.institution && request.status === 'PENDING') {
                  <button app-button type="button" variant="tonal" (click)="setRequest(request, 'CALLED')"><app-icon name="phone" [size]="18" />Llamé</button>
                } @else if (request.status === 'PENDING') {
                  <button app-button type="button" variant="tonal" (click)="setRequest(request, 'IN_TRANSIT')"><app-icon name="truck" [size]="18" />En camino</button>
                }
                <button app-button type="button" variant="success" (click)="deliverRequest(request)"><app-icon name="circle-check" [size]="18" />Entregado</button>
                <button app-button type="button" variant="text" (click)="setRequest(request, 'CANCELLED')">Anular</button>
              </div>
            }
          </article>
        } @empty {
          <p class="text-body text-muted-foreground">Sin pedidos abiertos.</p>
        }
      </section>
    </ng-template>

    <!-- ================= Hojas ================= -->

    <!-- Pedir a logística -->
    <app-form-sheet [open]="!!$requestDraft()" title="Pedir a logística" (dismiss)="$requestDraft.set(null)">
      @if ($requestDraft(); as draft) {
        <fieldset class="flex flex-col gap-2">
          <legend class="text-body mb-1 font-bold">Qué</legend>
          <div class="flex flex-wrap gap-2">
            @for (item of requestKinds; track item.kind) {
              <button app-choice-chip [selected]="draft.kind === item.kind" (click)="patch($requestDraft, { kind: item.kind })"><app-icon [name]="item.icon" [size]="16" />{{ item.label }}</button>
            }
          </div>
        </fieldset>
        <app-field label="Para" for="lg-req-target">
          <select app-select id="lg-req-target" (change)="patch($requestDraft, { target: $any($event.target).value })">
            <option value="">Puesto de mando</option>
            @for (option of $targets(); track option.value) {
              <option [value]="option.value" [selected]="draft.target === option.value">{{ option.label }}</option>
            }
          </select>
        </app-field>
        <app-field label="Cuánto (opcional)" for="lg-req-qty" hint="Personas, raciones o litros">
          <input app-input mono id="lg-req-qty" type="number" inputmode="numeric" min="1" enterkeyhint="next" [value]="draft.quantity" (input)="patch($requestDraft, { quantity: $any($event.target).value })" />
        </app-field>
        <app-field label="Nota (opcional)" for="lg-req-note">
          <input app-input id="lg-req-note" maxlength="200" enterkeyhint="done" [value]="draft.note" (input)="patch($requestDraft, { note: $any($event.target).value })" (keydown.enter)="saveRequest()" />
        </app-field>
      }
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$requestDraft.set(null)">Cancelar</button>
        <button app-button type="button" (click)="saveRequest()"><app-icon name="check" [size]="20" />Pedir</button>
      </ng-container>
    </app-form-sheet>

    <!-- Entregar alimentación o hidratación -->
    <app-form-sheet [open]="!!$deliveryDraft()" [title]="'Entregar a ' + ($deliveryDraft()?.label ?? '')" (dismiss)="$deliveryDraft.set(null)">
      @if ($deliveryDraft(); as draft) {
        <fieldset class="flex flex-col gap-2">
          <legend class="text-body mb-1 font-bold">Qué</legend>
          <div class="flex flex-wrap gap-2">
            <button app-choice-chip [selected]="draft.food" (click)="patch($deliveryDraft, { food: !draft.food })"><app-icon name="utensils" [size]="16" />Comida</button>
            <button app-choice-chip [selected]="draft.hydration" (click)="patch($deliveryDraft, { hydration: !draft.hydration })"><app-icon name="cup-soda" [size]="16" />Hidratación</button>
          </div>
        </fieldset>
        <app-field label="Raciones" for="lg-del-portions">
          <input app-input mono id="lg-del-portions" type="number" inputmode="numeric" min="1" enterkeyhint="done" [value]="draft.portions" (input)="patch($deliveryDraft, { portions: $any($event.target).value })" (keydown.enter)="saveDelivery()" />
        </app-field>
        <fieldset class="flex flex-col gap-2">
          <legend class="text-body mb-1 font-bold">De quién vino</legend>
          <div class="flex flex-wrap gap-2">
            @for (item of supplySources; track item.source) {
              <button app-choice-chip [selected]="draft.source === item.source" (click)="patch($deliveryDraft, { source: item.source })">{{ item.label }}</button>
            }
          </div>
        </fieldset>
        @if (draft.source !== 'FIRE_DEPARTMENT') {
          <app-field label="Nombre (opcional)" for="lg-del-source">
            <input app-input id="lg-del-source" maxlength="80" [value]="draft.sourceName" (input)="patch($deliveryDraft, { sourceName: $any($event.target).value })" />
          </app-field>
        }
        @if ($logistics().supply.stock.FOOD !== null && draft.source === 'FIRE_DEPARTMENT') {
          <app-checkbox [checked]="draft.fromStock" (checkedChange)="patch($deliveryDraft, { fromStock: $event })">Sale del stock de la emergencia</app-checkbox>
        }
      }
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$deliveryDraft.set(null)">Cancelar</button>
        <button app-button type="button" [disabled]="!$deliveryValid()" (click)="saveDelivery()"><app-icon name="check" [size]="20" />Entregado</button>
      </ng-container>
    </app-form-sheet>

    <!-- Lo que llegó (stock) -->
    <app-form-sheet [open]="!!$receiptDraft()" title="Registrar lo que llegó" (dismiss)="$receiptDraft.set(null)">
      @if ($receiptDraft(); as draft) {
        <div class="flex flex-wrap gap-2" role="radiogroup" aria-label="Qué llegó">
          <button app-choice-chip [selected]="draft.kind === 'FOOD'" (click)="patch($receiptDraft, { kind: 'FOOD' })">Raciones</button>
          <button app-choice-chip [selected]="draft.kind === 'HYDRATION'" (click)="patch($receiptDraft, { kind: 'HYDRATION' })">Hidratación</button>
          <button app-choice-chip [selected]="draft.kind === 'FUEL'" (click)="patch($receiptDraft, { kind: 'FUEL' })">Combustible (L)</button>
        </div>
        <app-field label="Cantidad" for="lg-rec-qty">
          <input app-input mono id="lg-rec-qty" type="number" inputmode="numeric" min="1" enterkeyhint="next" [value]="draft.quantity" (input)="patch($receiptDraft, { quantity: $any($event.target).value })" />
        </app-field>
        <div class="flex flex-wrap gap-2" role="radiogroup" aria-label="De quién">
          @for (item of supplySources; track item.source) {
            <button app-choice-chip [selected]="draft.source === item.source" (click)="patch($receiptDraft, { source: item.source })">{{ item.label }}</button>
          }
        </div>
        @if (draft.source !== 'FIRE_DEPARTMENT') {
          <app-field label="Nombre (opcional)" for="lg-rec-source">
            <input app-input id="lg-rec-source" maxlength="80" enterkeyhint="done" [value]="draft.sourceName" (input)="patch($receiptDraft, { sourceName: $any($event.target).value })" />
          </app-field>
        }
      }
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$receiptDraft.set(null)">Cancelar</button>
        <button app-button type="button" [disabled]="!(+($receiptDraft()?.quantity ?? 0) > 0)" (click)="saveReceipt()"><app-icon name="check" [size]="20" />Guardar</button>
      </ng-container>
    </app-form-sheet>

    <!-- Activar punto de carga -->
    <app-form-sheet [open]="!!$pointDraft()" title="Activar punto de carga" (dismiss)="$pointDraft.set(null)">
      @if ($pointDraft(); as draft) {
        @if ($waterSources().length) {
          <app-field label="Fuente de agua del cuerpo" for="lg-point-source">
            <select app-select id="lg-point-source" (change)="patch($pointDraft, { sourceId: $any($event.target).value })">
              <option value="">Un punto nuevo, solo para esta emergencia</option>
              @for (source of $waterSources(); track source.id) {
                <option [value]="source.id" [selected]="draft.sourceId === source.id">{{ source.label }}</option>
              }
            </select>
          </app-field>
        }
        @if (!draft.sourceId) {
          <app-field label="Nombre" for="lg-point-name" hint="Queda en tu ubicación (o en la de la emergencia si no hay GPS).">
            <input app-input id="lg-point-name" maxlength="80" enterkeyhint="done" [value]="draft.name" (input)="patch($pointDraft, { name: $any($event.target).value })" (keydown.enter)="savePoint()" />
          </app-field>
        }
      }
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$pointDraft.set(null)">Cancelar</button>
        <button app-button type="button" [disabled]="!$pointDraft()?.sourceId && !$pointDraft()?.name?.trim()" (click)="savePoint()"><app-icon name="check" [size]="20" />Activar</button>
      </ng-container>
    </app-form-sheet>

    <!-- Marcar cisterna / capacidad -->
    <app-form-sheet [open]="!!$tankerDraft()" title="Cisterna" (dismiss)="$tankerDraft.set(null)">
      @if ($tankerDraft(); as draft) {
        <app-field label="Carro o unidad" for="lg-tanker-target">
          <select app-select id="lg-tanker-target" (change)="patch($tankerDraft, { target: $any($event.target).value })">
            <option value="">Elige</option>
            @for (option of $tankerTargets(); track option.value) {
              <option [value]="option.value" [selected]="draft.target === option.value">{{ option.label }}</option>
            }
          </select>
        </app-field>
        <app-field label="Capacidad en litros" for="lg-tanker-capacity" hint="Vacío: deja de ser cisterna.">
          <input app-input mono id="lg-tanker-capacity" type="number" inputmode="numeric" min="100" step="500" enterkeyhint="done" [value]="draft.capacity" (input)="patch($tankerDraft, { capacity: $any($event.target).value })" (keydown.enter)="saveTanker()" />
        </app-field>
      }
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$tankerDraft.set(null)">Cancelar</button>
        <button app-button type="button" [disabled]="!$tankerDraft()?.target" (click)="saveTanker()"><app-icon name="check" [size]="20" />Guardar</button>
      </ng-container>
    </app-form-sheet>

    <!-- Vuelta de cisterna (por el carro) -->
    <app-form-sheet [open]="!!$cycleDraft()" [title]="($cycleDraft()?.tanker?.label ?? '') + ' · ' + ($cycleDraft() ? nextStep($cycleDraft()!.tanker.state).label : '')" (dismiss)="$cycleDraft.set(null)">
      @if ($cycleDraft(); as draft) {
        @let step = nextStep(draft.tanker.state).step;
        @if (step === 'AT_POINT') {
          <app-field label="Punto de carga" for="lg-cycle-point">
            <select app-select id="lg-cycle-point" (change)="patch($cycleDraft, { pointId: $any($event.target).value })">
              @for (point of $openPoints(); track point.id) {
                <option [value]="point.id" [selected]="draft.pointId === point.id">{{ point.name }}</option>
              }
            </select>
          </app-field>
          @if (!$openPoints().length) {
            <app-notice variant="warning">Primero activa un punto de carga.</app-notice>
          }
        }
        @if (step === 'DELIVERING' || step === 'EMPTY') {
          <app-field label="Sector que abastece (opcional)" for="lg-cycle-sector">
            <select app-select id="lg-cycle-sector" (change)="patch($cycleDraft, { sectorId: $any($event.target).value })">
              <option value="">Sin sector</option>
              @for (sector of $sectors(); track sector.id) {
                <option [value]="sector.id" [selected]="draft.sectorId === sector.id">{{ sector.label }}</option>
              }
            </select>
          </app-field>
        }
      }
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$cycleDraft.set(null)">Cancelar</button>
        <button app-button type="button" [disabled]="$cycleDraft() && nextStep($cycleDraft()!.tanker.state).step === 'AT_POINT' && !$cycleDraft()!.pointId" (click)="saveCycle()"><app-icon name="check" [size]="20" />Marcar</button>
      </ng-container>
    </app-form-sheet>

    <!-- Litros por hora -->
    <app-form-sheet [open]="$needOpen()" title="Agua que se necesita" description="Si en una hora se entrega menos, avisa «Faltan cisternas»." (dismiss)="$needOpen.set(false)">
      <app-field label="Litros por hora" for="lg-need">
        <input app-input mono id="lg-need" type="number" inputmode="numeric" min="0" step="1000" enterkeyhint="done" [value]="$needValue()" (input)="$needValue.set($any($event.target).value)" (keydown.enter)="saveNeed()" />
      </app-field>
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$needOpen.set(false)">Cancelar</button>
        <button app-button type="button" (click)="saveNeed()"><app-icon name="check" [size]="20" />Guardar</button>
      </ng-container>
    </app-form-sheet>

    <!-- Carga de combustible -->
    <app-form-sheet [open]="!!$fuelDraft()" title="Carga de combustible" (dismiss)="$fuelDraft.set(null)">
      @if ($fuelDraft(); as draft) {
        <app-field label="A qué" for="lg-fuel-target">
          <select app-select id="lg-fuel-target" (change)="patch($fuelDraft, { target: $any($event.target).value })">
            <option value="stock" [selected]="draft.target === 'stock'">Bidones de la emergencia</option>
            @for (vehicle of $vehicles(); track vehicle.vehicleId) {
              <option [value]="vehicle.vehicleId" [selected]="draft.target === vehicle.vehicleId">{{ vehicle.label }}</option>
            }
          </select>
        </app-field>
        <div class="grid grid-cols-2 gap-3">
          <app-field label="Litros" for="lg-fuel-liters">
            <input app-input mono id="lg-fuel-liters" type="number" inputmode="decimal" min="1" enterkeyhint="next" [value]="draft.liters" (input)="patch($fuelDraft, { liters: $any($event.target).value })" />
          </app-field>
          @if (draft.target !== 'stock') {
            <app-field label="Kilometraje (opcional)" for="lg-fuel-km">
              <input app-input mono id="lg-fuel-km" type="number" inputmode="numeric" min="0" enterkeyhint="next" [value]="draft.odometer" (input)="patch($fuelDraft, { odometer: $any($event.target).value })" />
            </app-field>
          }
        </div>
        <div class="flex flex-wrap gap-2" role="radiogroup" aria-label="Tipo">
          @for (item of fuelTypes; track item.type) {
            <button app-choice-chip [selected]="draft.fuelType === item.type" (click)="patch($fuelDraft, { fuelType: item.type })">{{ item.label }}</button>
          }
        </div>
        <div class="flex flex-wrap gap-2" role="radiogroup" aria-label="De quién">
          @for (item of fuelSources; track item.source) {
            <button app-choice-chip [selected]="draft.source === item.source" (click)="patch($fuelDraft, { source: item.source })">{{ item.label }}</button>
          }
        </div>
        @if (draft.source === 'FIRE_DEPARTMENT') {
          <app-field label="Costo (opcional)" for="lg-fuel-cost" hint="Queda como gasto por registrar para el tesorero.">
            <input app-input mono id="lg-fuel-cost" type="number" inputmode="numeric" min="0" [value]="draft.cost" (input)="patch($fuelDraft, { cost: $any($event.target).value })" />
          </app-field>
          <div class="flex flex-wrap items-center gap-2">
            <button app-button type="button" variant="tonal" (click)="fuelFile.click()">
              <app-icon name="camera" [size]="20" />
              {{ draft.file ? 'Cambiar comprobante' : 'Foto del comprobante' }}
            </button>
            <input #fuelFile type="file" class="sr-only" tabindex="-1" aria-hidden="true" accept="image/jpeg,image/png,image/webp,application/pdf" (change)="patch($fuelDraft, { file: $any($event.target).files?.[0] ?? null })" />
            @if (draft.file; as file) {
              <app-chip><app-icon name="image" [size]="14" />{{ file.name }}</app-chip>
            }
          </div>
        } @else {
          <app-field label="Nombre (opcional)" for="lg-fuel-source">
            <input app-input id="lg-fuel-source" maxlength="80" [value]="draft.sourceName" (input)="patch($fuelDraft, { sourceName: $any($event.target).value })" />
          </app-field>
        }
      }
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$fuelDraft.set(null)">Cancelar</button>
        <button app-button type="button" [disabled]="!(+($fuelDraft()?.liters ?? 0) > 0) || $busy()" (click)="saveFuel()"><app-icon name="check" [size]="20" />Guardar</button>
      </ng-container>
    </app-form-sheet>

    <!-- Material perdido o dañado -->
    <app-form-sheet [open]="!!$materialDraft()" title="Reportar material" (dismiss)="$materialDraft.set(null)">
      @if ($materialDraft(); as draft) {
        @if ($catalog(); as catalog) {
          <app-field label="Qué" for="lg-mat-item">
            <select app-select id="lg-mat-item" (change)="patch($materialDraft, { itemId: $any($event.target).value })">
              <option value="">Elige</option>
              @for (item of catalog; track item.id) {
                <option [value]="item.id" [selected]="draft.itemId === item.id">{{ item.name }}</option>
              }
            </select>
          </app-field>
        } @else if ($catalogFailed()) {
          <app-notice variant="warning">No se pudo cargar el catálogo de equipo.</app-notice>
        }
        <div class="grid grid-cols-2 gap-3">
          <app-field label="Cantidad" for="lg-mat-qty">
            <input app-input mono id="lg-mat-qty" type="number" inputmode="numeric" min="1" [value]="draft.quantity" (input)="patch($materialDraft, { quantity: $any($event.target).value })" />
          </app-field>
          <app-field label="De qué carro" for="lg-mat-vehicle">
            <select app-select id="lg-mat-vehicle" (change)="patch($materialDraft, { vehicleId: $any($event.target).value })">
              @for (vehicle of $vehicles(); track vehicle.vehicleId) {
                <option [value]="vehicle.vehicleId" [selected]="draft.vehicleId === vehicle.vehicleId">{{ vehicle.label }}</option>
              }
            </select>
          </app-field>
        </div>
        <div class="flex flex-wrap gap-2" role="radiogroup" aria-label="Motivo">
          @for (item of materialReasons; track item.reason) {
            <button app-choice-chip [selected]="draft.reason === item.reason" (click)="patch($materialDraft, { reason: item.reason })">{{ item.label }}</button>
          }
        </div>
        <app-field label="Nota (opcional)" for="lg-mat-note">
          <input app-input id="lg-mat-note" maxlength="200" [value]="draft.note" (input)="patch($materialDraft, { note: $any($event.target).value })" />
        </app-field>
        <div class="flex flex-wrap items-center gap-2">
          <button app-button type="button" variant="tonal" (click)="materialFile.click()">
            <app-icon name="camera" [size]="20" />
            {{ draft.file ? 'Cambiar foto' : 'Agregar foto' }}
          </button>
          <input #materialFile type="file" class="sr-only" tabindex="-1" aria-hidden="true" accept="image/jpeg,image/png,image/webp" (change)="patch($materialDraft, { file: $any($event.target).files?.[0] ?? null })" />
          @if (draft.file; as file) {
            <app-chip><app-icon name="image" [size]="14" />{{ file.name }}</app-chip>
          }
        </div>
      }
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$materialDraft.set(null)">Cancelar</button>
        <button app-button type="button" [disabled]="!$materialDraft()?.itemId || !(+($materialDraft()?.quantity ?? 0) > 0) || !$materialDraft()?.vehicleId || $busy()" (click)="saveMaterial()"><app-icon name="check" [size]="20" />Reportar</button>
      </ng-container>
    </app-form-sheet>

    <!-- Activar centro de acopio -->
    <app-form-sheet [open]="!!$centerDraft()" title="Activar centro de acopio" (dismiss)="$centerDraft.set(null)">
      @if ($centerDraft(); as draft) {
        @if ($savedCenters().length) {
          <app-field label="Centro guardado" for="lg-center-saved">
            <select app-select id="lg-center-saved" (change)="patch($centerDraft, { savedId: $any($event.target).value })">
              <option value="">Uno nuevo, solo para esta emergencia</option>
              @for (center of $savedCenters(); track center.id) {
                <option [value]="center.id" [selected]="draft.savedId === center.id">{{ center.name }}</option>
              }
            </select>
          </app-field>
        }
        @if (!draft.savedId) {
          <app-field label="Nombre" for="lg-center-name" hint="Por ejemplo: Junta de vecinos Villa Hermosa">
            <input app-input id="lg-center-name" maxlength="80" enterkeyhint="next" [value]="draft.name" (input)="patch($centerDraft, { name: $any($event.target).value })" />
          </app-field>
          <app-field label="Dirección (opcional)" for="lg-center-address" hint="Queda en tu ubicación en el mapa.">
            <input app-input id="lg-center-address" maxlength="120" enterkeyhint="done" [value]="draft.address" (input)="patch($centerDraft, { address: $any($event.target).value })" />
          </app-field>
        }
      }
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$centerDraft.set(null)">Cancelar</button>
        <button app-button type="button" [disabled]="!$centerDraft()?.savedId && !$centerDraft()?.name?.trim()" (click)="saveCenter()"><app-icon name="check" [size]="20" />Activar</button>
      </ng-container>
    </app-form-sheet>

    <!-- Donación que llega -->
    <app-form-sheet [open]="!!$donationIn()" title="Llegó una donación" (dismiss)="$donationIn.set(null)">
      @if ($donationIn(); as draft) {
        <div class="flex flex-wrap gap-2" role="radiogroup" aria-label="Categoría">
          @for (item of donationCategories; track item.category) {
            <button app-choice-chip [selected]="draft.category === item.category" (click)="pickCategory(item.category)">{{ item.label }}</button>
          }
        </div>
        <app-field label="Qué" for="lg-don-item" hint="Por ejemplo: Agua mineral 1,5 L">
          <input app-input id="lg-don-item" maxlength="80" enterkeyhint="next" [value]="draft.item" (input)="patch($donationIn, { item: $any($event.target).value })" />
        </app-field>
        <div class="grid grid-cols-2 gap-3">
          <app-field label="Cantidad" for="lg-don-qty">
            <input app-input mono id="lg-don-qty" type="number" inputmode="numeric" min="1" enterkeyhint="next" [value]="draft.quantity" (input)="patch($donationIn, { quantity: $any($event.target).value })" />
          </app-field>
          <app-field label="Unidad" for="lg-don-unit">
            <input app-input id="lg-don-unit" maxlength="20" enterkeyhint="next" [value]="draft.unit" (input)="patch($donationIn, { unit: $any($event.target).value })" />
          </app-field>
        </div>
        <app-field label="De quién (opcional)" for="lg-don-donor" hint="Solo el nombre. Vacío: «Anónimo».">
          <input app-input id="lg-don-donor" maxlength="80" enterkeyhint="done" [value]="draft.donor" (input)="patch($donationIn, { donor: $any($event.target).value })" (keydown.enter)="saveDonationIn()" />
        </app-field>
      }
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$donationIn.set(null)">Cancelar</button>
        <button app-button type="button" [disabled]="!$donationIn()?.item?.trim() || !(+($donationIn()?.quantity ?? 0) > 0)" (click)="saveDonationIn()"><app-icon name="check" [size]="20" />Guardar</button>
      </ng-container>
    </app-form-sheet>

    <!-- Donación que sale -->
    <app-form-sheet [open]="!!$donationOut()" title="Entregar donación" (dismiss)="$donationOut.set(null)">
      @if ($donationOut(); as draft) {
        <app-field label="Qué" for="lg-out-stock">
          <select app-select id="lg-out-stock" (change)="patch($donationOut, { stock: $any($event.target).value })">
            @for (item of centerStock(draft.centerId); track $index) {
              <option [value]="$index" [selected]="draft.stock === '' + $index">{{ item.item }} · quedan {{ item.quantity }} {{ item.unit }}</option>
            }
          </select>
        </app-field>
        <app-field label="Cantidad" for="lg-out-qty">
          <input app-input mono id="lg-out-qty" type="number" inputmode="numeric" min="1" [value]="draft.quantity" (input)="patch($donationOut, { quantity: $any($event.target).value })" />
        </app-field>
        <app-field label="A quién" for="lg-out-target">
          <select app-select id="lg-out-target" (change)="patch($donationOut, { target: $any($event.target).value })">
            <option value="command" [selected]="draft.target === 'command'">Puesto de mando</option>
            <option value="community" [selected]="draft.target === 'community'">La comunidad (un lugar)</option>
            @for (option of $targets(); track option.value) {
              <option [value]="option.value" [selected]="draft.target === option.value">{{ option.label }}</option>
            }
          </select>
        </app-field>
        @if (draft.target === 'community') {
          <app-field label="Lugar" for="lg-out-community" hint="Un albergue o una sede. Nunca datos de personas.">
            <input app-input id="lg-out-community" maxlength="80" [value]="draft.community" (input)="patch($donationOut, { community: $any($event.target).value })" />
          </app-field>
        } @else {
          <div class="flex flex-wrap gap-2">
            <button app-choice-chip [selected]="draft.food" (click)="patch($donationOut, { food: !draft.food })">Cuenta como comida</button>
            <button app-choice-chip [selected]="draft.hydration" (click)="patch($donationOut, { hydration: !draft.hydration })">Cuenta como hidratación</button>
          </div>
          @if (draft.food || draft.hydration) {
            <app-field label="Raciones" for="lg-out-portions">
              <input app-input mono id="lg-out-portions" type="number" inputmode="numeric" min="1" [value]="draft.portions" (input)="patch($donationOut, { portions: $any($event.target).value })" />
            </app-field>
          }
        }
      }
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$donationOut.set(null)">Cancelar</button>
        <button app-button type="button" [disabled]="!(+($donationOut()?.quantity ?? 0) > 0) || ($donationOut()?.target === 'community' && !$donationOut()?.community?.trim())" (click)="saveDonationOut()"><app-icon name="check" [size]="20" />Entregar</button>
      </ng-container>
    </app-form-sheet>

    <!-- Tarea de logística -->
    <app-form-sheet [open]="!!$taskDraft()" [title]="$taskDraft()?.isNew ? 'Nueva tarea' : 'Editar tarea'" (dismiss)="$taskDraft.set(null)">
      @if ($taskDraft(); as draft) {
        <div class="flex flex-wrap gap-2" role="radiogroup" aria-label="Tipo">
          @for (item of taskKinds; track item.kind) {
            <button app-choice-chip [selected]="draft.kind === item.kind" (click)="pickTaskKind(item.kind)"><app-icon [name]="item.icon" [size]="16" />{{ item.label }}</button>
          }
        </div>
        <app-field label="Título" for="lg-task-title" hint="Por ejemplo: Cocina del cuartel">
          <input app-input id="lg-task-title" maxlength="80" enterkeyhint="next" [value]="draft.title" (input)="patch($taskDraft, { title: $any($event.target).value })" />
        </app-field>
        <div class="grid grid-cols-3 gap-3">
          <app-field label="Cupos" for="lg-task-slots">
            <input app-input mono id="lg-task-slots" type="number" inputmode="numeric" min="1" max="50" [value]="draft.slots" (input)="patch($taskDraft, { slots: $any($event.target).value })" />
          </app-field>
          <app-field label="Desde" for="lg-task-from">
            <input app-input id="lg-task-from" type="time" [value]="draft.from" (input)="patch($taskDraft, { from: $any($event.target).value })" />
          </app-field>
          <app-field label="Hasta" for="lg-task-to">
            <input app-input id="lg-task-to" type="time" [value]="draft.to" (input)="patch($taskDraft, { to: $any($event.target).value })" />
          </app-field>
        </div>
        <app-field label="Licencia que pide (opcional)" for="lg-task-license" hint="Por ejemplo: F, para conducir la cisterna.">
          <input app-input mono id="lg-task-license" maxlength="3" autocapitalize="characters" [value]="draft.license" (input)="patch($taskDraft, { license: $any($event.target).value })" />
        </app-field>
        @if (draft.isNew) {
          <app-checkbox [checked]="draft.notify" (checkedChange)="patch($taskDraft, { notify: $event })">Avisar a los voluntarios disponibles</app-checkbox>
        }
      }
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$taskDraft.set(null)">Cancelar</button>
        <button app-button type="button" [disabled]="!$taskDraft()?.title?.trim() || !(+($taskDraft()?.slots ?? 0) > 0)" (click)="saveTask()"><app-icon name="check" [size]="20" />Guardar</button>
      </ng-container>
    </app-form-sheet>

    <!-- Nombrar jefe de logística -->
    <app-form-sheet [open]="$chiefOpen()" title="Jefe de logística" description="Puede ser cualquier voluntario, aunque no sea oficial." (dismiss)="$chiefOpen.set(false)">
      <app-field label="Voluntario" for="lg-chief-pick">
        <select app-select id="lg-chief-pick" (change)="$chiefPick.set($any($event.target).value)">
          <option value="">Nadie (lo llevo yo)</option>
          @for (person of $people(); track person.firefighterId) {
            <option [value]="person.firefighterId" [selected]="$chiefPick() === person.firefighterId">{{ person.name }}</option>
          }
        </select>
      </app-field>
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$chiefOpen.set(false)">Cancelar</button>
        <button app-button type="button" (click)="saveChief()"><app-icon name="check" [size]="20" />Guardar</button>
      </ng-container>
    </app-form-sheet>
  `,
})
export class LogisticsComponent {
  readonly #toast = inject(ToastService);
  readonly #scanner = inject(QrScannerService);
  readonly #api = inject(LogisticsApi);
  readonly #equipment = inject(EquipmentInventoryApi);

  readonly $logistics = input.required<Logistics>({ alias: 'logistics' });
  readonly $incidentId = input.required<string>({ alias: 'incidentId' });
  readonly $now = input<number>(Date.now(), { alias: 'now' });
  readonly $editable = input<boolean>(true, { alias: 'editable' });
  /** Quien está a cargo (o la central): puede nombrar al jefe de logística con SCI básico. */
  readonly $canAppoint = input<boolean>(false, { alias: 'canAppoint' });
  readonly $send = input.required<LogisticsSender>({ alias: 'send' });
  readonly $sectors = input<readonly LogisticsRef[]>([], { alias: 'sectors' });
  readonly $vehicles = input<readonly LogisticsVehicle[]>([], { alias: 'vehicles' });
  readonly $waterSources = input<readonly LogisticsRef[]>([], { alias: 'waterSources' });
  readonly $people = input<readonly LogisticsPerson[]>([], { alias: 'people' });
  /** Donde queda un punto o un centro nuevo si el equipo no tiene GPS. */
  readonly $center = input<Point | null>(null, { alias: 'center' });
  readonly $initialTab = input<LogisticsTab>('summary', { alias: 'tab' });

  protected readonly resources = RESOURCES;
  protected readonly requestKinds = REQUEST_KINDS;
  protected readonly supplySources = SUPPLY_SOURCES;
  protected readonly fuelTypes = FUEL_TYPES;
  protected readonly fuelSources = FUEL_SOURCES;
  protected readonly materialReasons = MATERIAL_REASONS;
  protected readonly donationCategories = DONATION_CATEGORIES;
  protected readonly taskKinds = TASK_KINDS;

  protected readonly $tab = signal<LogisticsTab>('summary');
  protected readonly $busy = signal(false);
  protected readonly $requestDraft = signal<RequestDraft | null>(null);
  protected readonly $deliveryDraft = signal<DeliveryDraft | null>(null);
  protected readonly $receiptDraft = signal<ReceiptDraft | null>(null);
  protected readonly $pointDraft = signal<PointDraft | null>(null);
  protected readonly $tankerDraft = signal<TankerDraft | null>(null);
  protected readonly $cycleDraft = signal<CycleDraft | null>(null);
  protected readonly $needOpen = signal(false);
  protected readonly $needValue = signal('');
  protected readonly $fuelDraft = signal<FuelDraft | null>(null);
  protected readonly $materialDraft = signal<MaterialDraft | null>(null);
  protected readonly $centerDraft = signal<CenterDraft | null>(null);
  protected readonly $donationIn = signal<DonationInDraft | null>(null);
  protected readonly $donationOut = signal<DonationOutDraft | null>(null);
  protected readonly $taskDraft = signal<TaskDraft | null>(null);
  protected readonly $chiefOpen = signal(false);
  protected readonly $chiefPick = signal('');
  protected readonly $catalog = signal<readonly Readonly<{ id: string; name: string }>[] | null>(null);
  protected readonly $catalogFailed = signal(false);
  protected readonly $savedCenters = signal<readonly DonationCenter[]>([]);

  constructor() {
    queueMicrotask(() => this.$tab.set(this.$initialTab()));
  }

  protected readonly $full = computed(() => this.$logistics().view === 'FULL');
  protected readonly $tabs = computed(() => (this.$full() ? TABS : TABS.filter((item) => item.tab === 'summary' || item.tab === 'tasks' || item.tab === 'material')));
  protected readonly $openPoints = computed(() => this.$logistics().water.points.filter((point) => !point.closedAt));
  protected readonly $requests = computed(() => this.$logistics().requests.filter(isOpenRequest));
  protected readonly $tasks = computed(() => [...this.$logistics().tasks].sort((a, b) => Number(!!a.closedAt) - Number(!!b.closedAt) || b.openSlots - a.openSlots));
  protected readonly $supplyRows = computed(() => {
    const lg = this.$logistics();
    const now = this.$now();
    return lg.supply.units
      .map((unit) => {
        const live = liveSupply(unit, lg.settings, now);
        return { unit, live, text: supplyText(unit, live) };
      })
      .sort((a, b) => Math.max(b.live.foodMinutes, b.live.hydrationMinutes * 2) - Math.max(a.live.foodMinutes, a.live.hydrationMinutes * 2));
  });
  /** A quién se entrega o para quién se pide: los equipos en terreno y los sectores. */
  protected readonly $targets = computed(() => [
    ...this.$logistics().supply.units.map((unit) => ({ value: unit.key, label: unit.label })),
    ...this.$sectors().map((sector) => ({ value: `S:${sector.id}`, label: sector.label })),
  ]);
  protected readonly $tankerTargets = computed(() => [
    ...this.$vehicles().map((vehicle) => ({ value: `D:${vehicle.dispatchId}`, label: vehicle.label })),
    ...this.$logistics().supply.units.filter((unit) => !!unit.externalUnitId).map((unit) => ({ value: `U:${unit.externalUnitId}`, label: unit.label })),
  ]);
  /** «12 raciones · 30 de hidratación · 40 L de combustible» (solo lo que lleva el cuerpo). */
  protected readonly $stockText = computed(() => {
    const stock = this.$logistics().supply.stock;
    const parts = [
      stock.FOOD !== null ? `${stock.FOOD} raciones` : null,
      stock.HYDRATION !== null ? `${stock.HYDRATION} de hidratación` : null,
      stock.FUEL !== null ? `${litersText(stock.FUEL)} L de combustible` : null,
    ].filter(Boolean);
    return parts.join(' · ');
  });
  protected readonly $deliveryValid = computed(() => {
    const draft = this.$deliveryDraft();
    return !!draft && (draft.food || draft.hydration) && +draft.portions > 0;
  });

  // ---------- Textos ----------

  protected tabCount(tab: LogisticsTab): string {
    const lg = this.$logistics();
    if (tab === 'summary') return lg.alerts.length ? ` · ${lg.alerts.length}` : '';
    if (tab === 'supply') {
      const overdue = this.$supplyRows().filter((row) => row.live.foodOverdue || row.live.hydrationOverdue).length;
      return overdue ? ` · ${overdue}` : '';
    }
    if (tab === 'water' && lg.water.short) return ' · falta';
    if (tab === 'tasks') {
      const open = lg.tasks.filter((task) => !task.closedAt).reduce((sum, task) => sum + task.openSlots, 0);
      return open ? ` · ${open}` : '';
    }
    return '';
  }
  protected institution = institutionText;
  protected liters = litersText;
  protected hours = hoursText;
  protected pesos = pesosText;
  protected clock = clockTime;
  protected isOpen = isOpenRequest;
  protected tankerState = (state: Tanker['state']) => TANKER_STATES[state];
  protected nextStep = (state: Tanker['state']) => NEXT_STEP[state];
  protected requestStatus = (status: LogisticsRequest['status']) => REQUEST_STATUS[status];
  protected requestKind = (kind: LogisticsRequestKind) => REQUEST_KIND_LABELS[kind].toLowerCase();
  protected taskKind = (kind: LogisticsTaskKind) => TASK_KIND_LABELS[kind];
  protected fuelType = (type: FuelType) => FUEL_TYPE_LABELS[type].toLowerCase();
  protected fuelSource = (source: FuelSource) => FUEL_SOURCE_LABELS[source];
  protected sourceText = (source: SupplySource) => SUPPLY_SOURCE_LABELS[source];
  protected materialReason = (reason: MaterialReportReason) => MATERIAL_REASON_LABELS[reason];
  protected donationCategory = (category: DonationCategory) => DONATION_CATEGORY_LABELS[category];
  protected alertIcon = (kind: keyof typeof ALERT_ICONS) => ALERT_ICONS[kind];
  protected kindsText = (kinds: readonly SupplyKind[]) => kinds.map((kind) => (kind === 'FOOD' ? 'comida' : 'hidratación')).join(' y ');
  protected chiefSource = (source: string) => (source === 'ORG_CHART' ? 'Organigrama' : source === 'APPOINTED' ? 'Nombrado' : 'Quien está a cargo');
  protected queueText = (queue: readonly Readonly<{ label: string }>[]) => queue.map((item) => item.label).join(', ');
  protected warningText = (warning: string) => (warning === 'TANKER_WITHOUT_CAPACITY' ? 'Sin capacidad: sus litros no se cuentan.' : 'Vuelta marcada fuera de orden.');
  protected sectorName(id: string | null): string {
    if (!id) return 'Sin sector';
    return this.$sectors().find((sector) => sector.id === id)?.label ?? 'Sector';
  }
  protected pointName(id: string): string {
    return this.$logistics().water.points.find((point) => point.id === id)?.name ?? 'Punto';
  }
  protected centerStock(centerId: string) {
    return this.$logistics().donations.centers.find((center) => center.id === centerId)?.stock ?? [];
  }

  protected patch<T extends object>(target: WritableSignal<T | null>, change: Partial<T>) {
    target.update((value) => (value ? { ...value, ...change } : value));
  }

  // ---------- Envío ----------

  async #fire(type: LogisticsEventInput['type'], logistics: LogisticsFields, done: string): Promise<boolean> {
    // Quien envía avisa sus propios rechazos (la central, en línea); la cola del mando nunca devuelve null.
    const id = await this.$send()({ type, logistics });
    if (!id) return false;
    this.#toast.show(done, 'success');
    return true;
  }

  /** Lo que eligió la lista («D:», «U:», «F:», «S:») como destino del lote. */
  #target(value: string) {
    const [kind, id] = [value.slice(0, 2), value.slice(2)];
    if (kind === 'D:') return { dispatchId: id };
    if (kind === 'U:') return { externalUnitId: id };
    if (kind === 'S:') return { sectorId: id };
    if (kind === 'F:') return { people: this.$logistics().supply.units.find((unit) => unit.key === value)?.label ?? 'Personas' };
    return { people: 'Puesto de mando' };
  }

  async #here(): Promise<Point | null> {
    const fallback = this.$center();
    if (!('geolocation' in navigator)) return fallback;
    return new Promise((resolve) => {
      navigator.geolocation.getCurrentPosition(
        (position) => resolve({ lat: position.coords.latitude, lng: position.coords.longitude }),
        () => resolve(fallback),
        { enableHighAccuracy: true, timeout: 6000, maximumAge: 60_000 },
      );
    });
  }

  // ---------- Pedidos ----------

  openRequest(target: string | null) {
    this.$requestDraft.set({ kind: 'HYDRATION', quantity: '', note: '', target: target ?? '' });
  }

  async saveRequest() {
    const draft = this.$requestDraft();
    if (!draft) return;
    const ok = await this.#fire(
      'LOGISTICS_REQUESTED',
      { kind: draft.kind, quantity: +draft.quantity > 0 ? +draft.quantity : null, note: draft.note.trim() || null, target: this.#target(draft.target) },
      'Pedido enviado a logística.',
    );
    if (ok) this.$requestDraft.set(null);
  }

  protected setRequest(request: LogisticsRequest, status: 'IN_TRANSIT' | 'CALLED' | 'CANCELLED') {
    const done = status === 'CANCELLED' ? 'Pedido anulado.' : status === 'CALLED' ? 'Quedó anotado que llamaste.' : 'Pedido en camino.';
    void this.#fire('LOGISTICS_REQUEST_STATUS_SET', { requestId: request.id, status }, done);
  }

  /** Comida o hidratación pide raciones (es una entrega); lo demás se marca entregado directo. */
  protected deliverRequest(request: LogisticsRequest) {
    if (request.kind === 'FOOD' || request.kind === 'HYDRATION') {
      const key = request.dispatchId ? `D:${request.dispatchId}` : request.externalUnitId ? `U:${request.externalUnitId}` : request.sectorId ? `S:${request.sectorId}` : '';
      this.openDelivery(key, request.label, request);
      return;
    }
    void this.#fire('LOGISTICS_REQUEST_STATUS_SET', { requestId: request.id, status: 'DELIVERED' }, 'Pedido entregado.');
  }

  // ---------- Entregas ----------

  openDelivery(target: string, label: string, request: LogisticsRequest | null) {
    const lg = this.$logistics();
    const external = request ? managedExternally(lg.settings, resourceOfRequest(request.kind) ?? 'FOOD') : managedExternally(lg.settings, 'FOOD');
    this.$deliveryDraft.set({
      target,
      qr: null,
      label,
      food: request ? request.kind === 'FOOD' : true,
      hydration: request ? request.kind === 'HYDRATION' : true,
      portions: request?.quantity ? String(request.quantity) : '',
      source: external ? 'MUNICIPALITY' : 'FIRE_DEPARTMENT',
      sourceName: external ? (lg.settings.resources.FOOD.institutionName ?? '') : '',
      fromStock: lg.supply.stock.FOOD !== null && !external,
      requestId: request?.id ?? null,
    });
  }

  /** El QR del carro (contrato 15) o el de la página de la unidad externa (contrato 53): el backend sabe de quién es. */
  async scanDelivery() {
    const scan = await this.#scanner.scan('Apunta al QR del carro o de la página de la unidad');
    if (!scan.value) {
      if (!('reason' in scan) || scan.reason !== 'CANCELLED') this.#toast.show('No se pudo usar la cámara. Elige el equipo de la lista.', 'warning');
      return;
    }
    const units = this.$logistics().supply.units;
    const token = /\/u\/([^/?#]+)/.exec(scan.value)?.[1];
    const known = token ? null : units.find((unit) => scan.value!.includes(unit.label));
    this.openDelivery('', known?.label ?? 'el equipo del QR', null);
    this.patch(this.$deliveryDraft, { qr: scan.value });
  }

  async saveDelivery() {
    const draft = this.$deliveryDraft();
    if (!draft || !this.$deliveryValid()) return;
    const kinds: SupplyKind[] = [...(draft.food ? (['FOOD'] as const) : []), ...(draft.hydration ? (['HYDRATION'] as const) : [])];
    const target = draft.qr ? { qr: draft.qr } : this.#target(draft.target);
    const fields: LogisticsFields = {
      target,
      kinds,
      portions: +draft.portions,
      source: draft.source,
      sourceName: draft.sourceName.trim() || null,
      fromStock: draft.fromStock,
      requestId: draft.requestId,
    };
    const ok = draft.requestId
      ? await this.#fire('LOGISTICS_REQUEST_STATUS_SET', { requestId: draft.requestId, status: 'DELIVERED', portions: +draft.portions, source: draft.source }, 'Entrega registrada.')
      : await this.#fire('SUPPLY_DELIVERED', fields, 'Entrega registrada.');
    if (ok) this.$deliveryDraft.set(null);
  }

  openReceipt() {
    const external = managedExternally(this.$logistics().settings, 'FOOD');
    this.$receiptDraft.set({ kind: 'FOOD', quantity: '', source: external ? 'MUNICIPALITY' : 'FIRE_DEPARTMENT', sourceName: '' });
  }

  async saveReceipt() {
    const draft = this.$receiptDraft();
    if (!draft || !(+draft.quantity > 0)) return;
    const ok = await this.#fire('SUPPLY_RECEIVED', { kind: draft.kind, quantity: +draft.quantity, source: draft.source, sourceName: draft.sourceName.trim() || null }, 'Quedó registrado lo que llegó.');
    if (ok) this.$receiptDraft.set(null);
  }

  // ---------- Agua ----------

  openPoint() {
    this.$pointDraft.set({ sourceId: '', name: '' });
  }

  async savePoint() {
    const draft = this.$pointDraft();
    if (!draft) return;
    const id = crypto.randomUUID();
    let point: LogisticsFields['point'];
    if (draft.sourceId) point = { id, waterSourceId: draft.sourceId };
    else {
      const here = await this.#here();
      if (!here) {
        this.#toast.show('No hay ubicación. Activa el GPS e intenta de nuevo.', 'warning');
        return;
      }
      point = { id, name: draft.name.trim(), latitude: here.lat, longitude: here.lng };
    }
    const ok = await this.#fire('WATER_POINT_SET', { point }, 'Punto de carga activo.');
    if (ok) this.$pointDraft.set(null);
  }

  protected closePoint(pointId: string) {
    void this.#fire('WATER_POINT_CLOSED', { pointId }, 'Punto de carga cerrado.');
  }

  openTanker(tanker: Tanker | null) {
    const target = tanker ? (tanker.dispatchId ? `D:${tanker.dispatchId}` : `U:${tanker.externalUnitId}`) : '';
    this.$tankerDraft.set({ target, capacity: tanker?.capacityLiters ? String(tanker.capacityLiters) : '' });
  }

  async saveTanker() {
    const draft = this.$tankerDraft();
    if (!draft?.target) return;
    const ok = await this.#fire('TANKER_SET', { ...this.#target(draft.target), capacityLiters: +draft.capacity > 0 ? +draft.capacity : null }, +draft.capacity > 0 ? 'Cisterna guardada.' : 'Ya no es cisterna.');
    if (ok) this.$tankerDraft.set(null);
  }

  openCycle(tanker: Tanker) {
    this.$cycleDraft.set({ tanker, pointId: tanker.pointId ?? this.$openPoints()[0]?.id ?? '', sectorId: tanker.sectorId ?? '' });
  }

  async saveCycle() {
    const draft = this.$cycleDraft();
    if (!draft) return;
    const next = NEXT_STEP[draft.tanker.state];
    const ok = await this.#fire(
      'TANKER_CYCLE_MARKED',
      {
        ...(draft.tanker.dispatchId ? { dispatchId: draft.tanker.dispatchId } : { externalUnitId: draft.tanker.externalUnitId }),
        step: next.step,
        pointId: next.step === 'AT_POINT' ? draft.pointId : null,
        sectorId: next.step === 'DELIVERING' || next.step === 'EMPTY' ? draft.sectorId || null : null,
      },
      `${draft.tanker.label}: ${next.label.toLowerCase()}.`,
    );
    if (ok) this.$cycleDraft.set(null);
  }

  openNeed() {
    this.$needValue.set(this.$logistics().water.neededLitersPerHour ? String(this.$logistics().water.neededLitersPerHour) : '');
    this.$needOpen.set(true);
  }

  async saveNeed() {
    const value = +this.$needValue();
    const ok = await this.#fire('WATER_NEED_SET', { litersPerHour: value > 0 ? value : null }, value > 0 ? `Se necesitan ${litersText(value)} L/h.` : 'Sin meta de litros por hora.');
    if (ok) this.$needOpen.set(false);
  }

  // ---------- Combustible ----------

  openFuel() {
    const external = managedExternally(this.$logistics().settings, 'FUEL');
    this.$fuelDraft.set({ target: this.$vehicles()[0]?.vehicleId ?? 'stock', liters: '', fuelType: 'DIESEL', source: external ? 'MUNICIPALITY' : 'FIRE_DEPARTMENT', sourceName: '', cost: '', odometer: '', file: null });
  }

  async saveFuel() {
    const draft = this.$fuelDraft();
    if (!draft || !(+draft.liters > 0)) return;
    this.$busy.set(true);
    try {
      const receiptFileId = draft.file && draft.source === 'FIRE_DEPARTMENT' ? await this.#api.upload(this.$incidentId(), 'RECEIPT', draft.file) : null;
      const ok = await this.#fire(
        'FUEL_LOADED',
        {
          target: draft.target === 'stock' ? { stock: true } : { vehicleId: draft.target },
          liters: +draft.liters,
          fuelType: draft.fuelType,
          source: draft.source,
          sourceName: draft.sourceName.trim() || null,
          cost: draft.source === 'FIRE_DEPARTMENT' && +draft.cost > 0 ? +draft.cost : null,
          receiptFileId,
          odometerKm: draft.target !== 'stock' && +draft.odometer > 0 ? +draft.odometer : null,
        },
        draft.source === 'FIRE_DEPARTMENT' && +draft.cost > 0 ? 'Carga registrada. El tesorero la ve como gasto por registrar.' : 'Carga registrada.',
      );
      if (ok) this.$fuelDraft.set(null);
    } catch {
      this.#toast.show('No se pudo subir el comprobante. Intenta de nuevo.', 'error');
    } finally {
      this.$busy.set(false);
    }
  }

  // ---------- Material ----------

  openMaterial() {
    this.$materialDraft.set({ itemId: '', quantity: '1', vehicleId: this.$vehicles()[0]?.vehicleId ?? '', reason: 'LOST', note: '', file: null });
    if (this.$catalog()) return;
    this.#equipment.catalog().subscribe({
      next: (items) => this.$catalog.set(items.filter((item) => !item.archivedAt).map((item) => ({ id: item.id, name: item.name })).sort((a, b) => a.name.localeCompare(b.name, 'es'))),
      error: () => this.$catalogFailed.set(true),
    });
  }

  async saveMaterial() {
    const draft = this.$materialDraft();
    if (!draft?.itemId || !draft.vehicleId) return;
    this.$busy.set(true);
    try {
      const photoFileId = draft.file ? await this.#api.upload(this.$incidentId(), 'PHOTO', draft.file) : null;
      const dispatchId = this.$vehicles().find((vehicle) => vehicle.vehicleId === draft.vehicleId)?.dispatchId ?? null;
      const ok = await this.#fire(
        'MATERIAL_REPORTED',
        { itemId: draft.itemId, quantity: +draft.quantity, from: { vehicleId: draft.vehicleId }, reason: draft.reason, note: draft.note.trim() || null, photoFileId, dispatchId },
        'Material reportado. Se descontó del inventario.',
      );
      if (ok) this.$materialDraft.set(null);
    } catch {
      this.#toast.show('No se pudo subir la foto. Intenta de nuevo.', 'error');
    } finally {
      this.$busy.set(false);
    }
  }

  // ---------- Donaciones ----------

  openCenter() {
    this.$centerDraft.set({ savedId: '', name: '', address: '' });
    this.#api.centers().subscribe({ next: (centers) => this.$savedCenters.set(centers.filter((center) => !center.archived && !center.incidentId)), error: () => undefined });
  }

  async saveCenter() {
    const draft = this.$centerDraft();
    if (!draft) return;
    if (draft.savedId) {
      const ok = await this.#fire('DONATION_CENTER_ACTIVATED', { centerId: draft.savedId }, 'Centro de acopio activo.');
      if (ok) this.$centerDraft.set(null);
      return;
    }
    const here = await this.#here();
    if (!here) {
      this.#toast.show('No hay ubicación. Activa el GPS e intenta de nuevo.', 'warning');
      return;
    }
    const ok = await this.#fire(
      'DONATION_CENTER_ACTIVATED',
      { center: { id: crypto.randomUUID(), name: draft.name.trim(), address: draft.address.trim() || null, latitude: here.lat, longitude: here.lng } },
      'Centro de acopio activo.',
    );
    if (ok) this.$centerDraft.set(null);
  }

  openDonationIn(centerId: string) {
    this.$donationIn.set({ centerId, category: 'WATER', item: '', quantity: '', unit: 'botellas', donor: '' });
  }

  protected pickCategory(category: DonationCategory) {
    const unit = DONATION_CATEGORIES.find((item) => item.category === category)?.unit ?? 'unidades';
    this.patch(this.$donationIn, { category, unit });
  }

  async saveDonationIn() {
    const draft = this.$donationIn();
    if (!draft?.item.trim() || !(+draft.quantity > 0)) return;
    const ok = await this.#fire(
      'DONATION_RECEIVED',
      { centerId: draft.centerId, category: draft.category, item: draft.item.trim(), quantity: +draft.quantity, unit: draft.unit.trim() || 'unidades', donorName: draft.donor.trim() || null },
      'Donación registrada.',
    );
    if (ok) this.$donationIn.set(null);
  }

  openDonationOut(centerId: string) {
    this.$donationOut.set({ centerId, stock: '0', quantity: '', target: 'command', community: '', food: false, hydration: false, portions: '' });
  }

  async saveDonationOut() {
    const draft = this.$donationOut();
    if (!draft) return;
    const item = this.centerStock(draft.centerId)[+draft.stock];
    if (!item) return;
    const target = draft.target === 'command' ? { commandPost: true } : draft.target === 'community' ? { community: draft.community.trim() } : this.#target(draft.target);
    const supplyKinds: SupplyKind[] = draft.target === 'community' ? [] : [...(draft.food ? (['FOOD'] as const) : []), ...(draft.hydration ? (['HYDRATION'] as const) : [])];
    const ok = await this.#fire(
      'DONATION_DELIVERED',
      { centerId: draft.centerId, category: item.category, item: item.item, quantity: +draft.quantity, unit: item.unit, target, supplyKinds: supplyKinds.length ? supplyKinds : null, portions: supplyKinds.length && +draft.portions > 0 ? +draft.portions : null },
      'Entrega registrada.',
    );
    if (ok) this.$donationOut.set(null);
  }

  // ---------- Tareas ----------

  openTask(task: LogisticsTask | null) {
    const time = (iso: string | null) => (iso ? clockTime(iso) : '');
    this.$taskDraft.set(
      task
        ? { id: task.id, isNew: false, kind: task.kind, title: task.title, slots: String(task.slots), from: time(task.startsAt), to: time(task.endsAt), license: task.requirement?.licenseClass ?? '', notify: false }
        : { id: crypto.randomUUID(), isNew: true, kind: 'KITCHEN', title: 'Cocina', slots: '2', from: '', to: '', license: '', notify: true },
    );
  }

  protected pickTaskKind(kind: LogisticsTaskKind) {
    const draft = this.$taskDraft();
    if (!draft) return;
    const previous = TASK_KIND_LABELS[draft.kind];
    const title = !draft.title.trim() || draft.title === previous ? TASK_KIND_LABELS[kind] : draft.title;
    this.patch(this.$taskDraft, { kind, title, license: kind === 'TANKER_DRIVER' && !draft.license ? 'F' : draft.license });
  }

  async saveTask() {
    const draft = this.$taskDraft();
    if (!draft?.title.trim() || !(+draft.slots > 0)) return;
    const license = draft.license.trim().toUpperCase();
    const ok = await this.#fire(
      'LOGISTICS_TASK_SAVED',
      { task: { id: draft.id, kind: draft.kind, title: draft.title.trim(), slots: +draft.slots, startsAt: todayAt(draft.from), endsAt: todayAt(draft.to), requirement: license ? { licenseClass: license } : null, notify: draft.isNew ? draft.notify : null } },
      draft.isNew ? (draft.notify ? 'Tarea publicada. Se avisó a los voluntarios disponibles.' : 'Tarea publicada.') : 'Tarea guardada.',
    );
    if (ok) this.$taskDraft.set(null);
  }

  protected closeTask(task: LogisticsTask) {
    void this.#fire('LOGISTICS_TASK_CLOSED', { taskId: task.id }, `«${task.title}» cerrada.`);
  }

  protected memberAction(task: LogisticsTask, firefighterId: string, action: 'ARRIVED' | 'FINISHED' | 'REMOVED') {
    const done = action === 'ARRIVED' ? 'Marcado: llegó.' : action === 'FINISHED' ? 'Marcado: terminó.' : 'Quitado de la tarea.';
    void this.#fire('LOGISTICS_TASK_MEMBER_SET', { taskId: task.id, firefighterId, action }, done);
  }

  // ---------- Jefe de logística ----------

  openChief() {
    this.$chiefPick.set(this.$logistics().chief?.source === 'APPOINTED' ? this.$logistics().chief!.firefighterId : '');
    this.$chiefOpen.set(true);
  }

  async saveChief() {
    const pick = this.$chiefPick() || null;
    const ok = await this.#fire('LOGISTICS_CHIEF_SET', { firefighterId: pick }, pick ? 'Jefe de logística nombrado. Le llega un aviso.' : 'La logística la llevas tú.');
    if (ok) this.$chiefOpen.set(false);
  }
}

/** El texto de un rechazo del lote de logística. */
export function logisticsRejectionText(code: string | null): string {
  return (code && LOGISTICS_REJECTION_LABELS[code]) ?? 'No se pudo guardar.';
}

