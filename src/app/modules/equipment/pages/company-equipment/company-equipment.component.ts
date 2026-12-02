import { ChangeDetectionStrategy, Component, computed, ElementRef, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { catchError, combineLatest, EMPTY, finalize, skip, switchMap, tap } from 'rxjs';
import { PERMISSIONS } from 'src/app/core/permissions';
import { registerPullToRefresh } from 'src/app/core/services/pull-to-refresh';
import { RealtimeService } from 'src/app/core/services/realtime';
import { WhoamiService } from 'src/app/core/services/whoami';
import { readApiError } from 'src/app/core/utils';
import { saveFile } from 'src/app/modules/dispatch/data-access/fleet.api';
import { AttendanceScope, AttendanceScopeInfo } from 'src/app/modules/service-record/data-access';
import { CatalogItem, CellStatus, CompanyEquipment, EQUIPMENT_STATUS_TAG, EquipmentInventoryApi, equipmentErrorText } from 'src/app/shared/equipment';
import { printSheet } from 'src/app/shared/service-record';
import {
  ButtonComponent,
  ChipComponent,
  ChoiceChipComponent,
  EmptyStateComponent,
  FieldComponent,
  HeadingComponent,
  IconComponent,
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
  ToggleComponent,
  TplPrintDocumentComponent,
  TrComponent,
} from 'src/ui';
import { InspectionsPanelComponent } from '../../ui/inspections-panel.component';
import { ReportsPanelComponent } from '../../ui/reports-panel.component';
import { StockPanelComponent } from '../../ui/stock-panel.component';

type Tab = 'table' | 'stock' | 'inspections' | 'reports';
const TABS: readonly Tab[] = ['table', 'stock', 'inspections', 'reports'];

/**
 * «Equipo» de la compañía (T-078 · contrato 50, `equipment:manage`): la tabla de EPP por voluntario y elemento con el
 * estado de cada celda (texto e ícono), «Solo con alertas» y «Por devolver» (retirados con equipo), la planilla y la
 * versión para imprimir; el inventario de sus bodegas y carros; las inspecciones del mes y los reportes. Tocar una fila
 * abre el equipo de ese voluntario para entregar, devolver o cambiar.
 */
@Component({
  selector: 'app-company-equipment',
  imports: [
    ButtonComponent,
    ChipComponent,
    ChoiceChipComponent,
    EmptyStateComponent,
    FieldComponent,
    HeadingComponent,
    IconComponent,
    InspectionsPanelComponent,
    ListSkeletonComponent,
    NoticeComponent,
    PrintFieldComponent,
    PrintTableComponent,
    PrintTdComponent,
    PrintThComponent,
    PrintTrComponent,
    ReportsPanelComponent,
    SegmentedComponent,
    SelectComponent,
    StockPanelComponent,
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
      <div class="flex grow flex-col gap-0.5">
        <h1 app-heading>Equipo</h1>
        @if ($company(); as company) {
          <p class="text-body text-muted-foreground">{{ company.number }}ª Compañía · {{ company.name }}</p>
        }
      </div>
      @if (($scope()?.companies?.length ?? 0) > 1) {
        <app-field label="Compañía" for="equipment-company">
          <select app-select id="equipment-company" [value]="$companyId()" (change)="$companyId.set($any($event.target).value)">
            @for (company of $scope()!.companies; track company.id) {
              <option [value]="company.id">{{ company.number }}ª Compañía · {{ company.name }}</option>
            }
          </select>
        </app-field>
      }
    </div>

    <app-segmented class="w-full" label="Sección" [options]="tabs" [(value)]="$tab" />

    @if ($error(); as error) {
      <app-notice variant="warning">{{ error }}</app-notice>
    }

    @if ($companyId()) {
      @switch ($tab()) {
        @case ('stock') {
          <app-stock-panel [companyId]="$companyId()" [companyNumber]="$company()?.number ?? null" [refresh]="$refresh()" />
        }
        @case ('inspections') {
          <app-inspections-panel [companyId]="$companyId()" [month]="month" [refresh]="$refresh()" />
        }
        @case ('reports') {
          <app-reports-panel [companyId]="$companyId()" [refresh]="$refresh()" />
        }
        @default {
          <div class="flex flex-wrap items-center gap-3">
            <div class="min-h-touch text-body flex items-center gap-2">
              <app-toggle ariaLabel="Solo con alertas" [checked]="$onlyAlerts()" (changed)="$onlyAlerts.set($event)" />
              Solo con alertas
            </div>
            <div class="min-h-touch text-body flex items-center gap-2">
              <app-toggle ariaLabel="Por devolver" [checked]="$retired()" (changed)="$retired.set($event)" />
              Por devolver (retirados)
            </div>
            <span class="grow"></span>
            <button app-button type="button" variant="tonal" [loading]="$exporting()" [disabled]="!$table()?.rows?.length" (click)="export()">
              <app-icon name="download" [size]="20" />
              Exportar a planilla
            </button>
            <button app-button type="button" variant="tonal" [disabled]="!$table()?.rows?.length" (click)="print()">
              <app-icon name="printer" [size]="20" />
              Imprimir
            </button>
          </div>

          @if ($extraItems().length) {
            <div class="flex flex-wrap items-center gap-2" role="group" aria-label="Más elementos en la tabla">
              <span class="text-caption text-muted-foreground">Sumar a la tabla:</span>
              @for (item of $extraItems(); track item.id) {
                <button app-choice-chip [selected]="$columns().includes(item.id)" (click)="toggleColumn(item.id)">{{ item.name }}</button>
              }
            </div>
          }

          @if ($table(); as table) {
            @if (table.rows.length) {
              <div app-table-card>
                <table app-table>
                  <thead>
                    <tr>
                      <th app-th>Voluntario</th>
                      @for (column of table.columns; track column.itemId) {
                        <th app-th>{{ column.name }}{{ column.basic ? ' *' : '' }}</th>
                      }
                      <th app-th class="text-right">Alertas</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (row of table.rows; track row.firefighterId) {
                      <tr app-tr selectable (click)="openPerson(row.firefighterId, row.name)">
                        <td app-td>
                          <span class="flex flex-col">
                            <b>{{ row.name }}</b>
                            <span class="text-caption text-muted-foreground">
                              @if (row.registryNumber) {
                                <span class="font-mono">{{ row.registryNumber }}</span>
                              }
                              @if (!row.active) {
                                · Retirado · {{ row.assignedCount }} por devolver
                              }
                            </span>
                          </span>
                        </td>
                        @for (cell of row.cells; track cell.itemId) {
                          <td app-td>
                            @if (cell.status !== 'NOT_ASSIGNED') {
                              <span class="flex flex-col items-start gap-0.5">
                                <app-chip [variant]="tag(cell.status).tone"><app-icon [name]="tag(cell.status).icon" [size]="14" />{{ tag(cell.status).label }}</app-chip>
                                @if (cell.size || (cell.quantity ?? 0) > 1) {
                                  <span class="text-caption text-muted-foreground">{{ cell.size ? 'Talla ' + cell.size : '' }}{{ (cell.quantity ?? 0) > 1 ? (cell.size ? ' · ' : '') + cell.quantity : '' }}</span>
                                }
                                @if (cell.inspection === 'OVERDUE') {
                                  <span class="text-caption text-warning">Inspección atrasada</span>
                                }
                              </span>
                            } @else {
                              <span class="text-muted-foreground" aria-label="No asignado">—</span>
                            }
                          </td>
                        }
                        <td app-td class="text-right font-mono">{{ row.alerts || '—' }}</td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
              <p class="text-caption text-muted-foreground">* Equipo básico. «—»: no lo tiene y no es del equipo básico.</p>
            } @else {
              <app-empty-state
                icon="hard-hat"
                title="Nada en este filtro"
                [description]="$retired() ? 'Ningún retirado tiene equipo por devolver.' : $onlyAlerts() ? 'Nadie tiene equipo vencido, por vencer, faltante o por inspeccionar.' : 'La compañía no tiene voluntarios.'" />
            }
          } @else if (!$error()) {
            <app-list-skeleton rows="6" label="Cargando el equipo…" />
          }
        }
      }
    }

    <!-- Hoja para imprimir -->
    <div #sheet class="hidden">
      @if ($table(); as table) {
        <app-tpl-print-document
          [tenantName]="$tenantName()"
          [crestUrl]="$crestUrl()"
          [unit]="$company() ? $company()!.number + 'ª Compañía · ' + $company()!.name : null"
          docType="Equipo"
          [code]="$today()"
          [codeMono]="false"
          title="Equipo de protección personal"
          [subtitle]="$retired() ? 'Retirados con equipo por devolver' : $onlyAlerts() ? 'Solo con alertas' : 'Todos los voluntarios activos'">
          <div printMeta class="grid grid-cols-3 gap-2">
            <app-print-field label="Voluntarios" mono>{{ table.rows.length }}</app-print-field>
            <app-print-field label="Con equipo faltante" mono>{{ $withMissing() }}</app-print-field>
            <app-print-field label="Con alertas" mono>{{ $withAlerts() }}</app-print-field>
          </div>
          <table app-print-table>
            <thead>
              <tr>
                <th app-print-th>Voluntario</th>
                @for (column of table.columns; track column.itemId) {
                  <th app-print-th>{{ column.name }}{{ column.basic ? ' *' : '' }}</th>
                }
                <th app-print-th class="text-right">Alertas</th>
              </tr>
            </thead>
            <tbody>
              @for (row of table.rows; track row.firefighterId) {
                <tr app-print-tr>
                  <td app-print-td class="whitespace-nowrap">{{ row.name }}</td>
                  @for (cell of row.cells; track cell.itemId) {
                    <td app-print-td>
                      @if (cell.status !== 'NOT_ASSIGNED') {
                        <span [class.text-qr-accent]="cell.status === 'EXPIRED' || cell.status === 'MISSING'" [class.font-bold]="cell.status === 'EXPIRED' || cell.status === 'MISSING'">{{ tag(cell.status).label }}</span>
                        @if (cell.size) {
                          <span class="text-print-muted block">Talla {{ cell.size }}</span>
                        }
                      } @else {
                        —
                      }
                    </td>
                  }
                  <td app-print-td class="text-right font-mono">{{ row.alerts || '—' }}</td>
                </tr>
              }
            </tbody>
          </table>
          <p class="text-print-muted text-caption">* Equipo básico.</p>
        </app-tpl-print-document>
      }
    </div>
  `,
})
export class CompanyEquipmentComponent {
  readonly #api = inject(EquipmentInventoryApi);
  readonly #router = inject(Router);
  readonly #whoami = inject(WhoamiService);
  readonly #realtime = inject(RealtimeService);

  protected readonly tabs: SegmentedOption<Tab>[] = [
    { value: 'table', label: 'EPP' },
    { value: 'stock', label: 'Inventario' },
    { value: 'inspections', label: 'Inspecciones' },
    { value: 'reports', label: 'Reportes' },
  ];
  readonly #query = inject(ActivatedRoute).snapshot.queryParamMap;
  protected readonly $tab = signal<Tab>(((tab) => (TABS.includes(tab as Tab) ? (tab as Tab) : 'table'))(this.#query.get('tab')));
  /** El mes del push de inspecciones. */
  protected readonly month = this.#query.get('month');
  protected readonly $scope = signal<AttendanceScopeInfo | null>(null);
  protected readonly $companyId = signal('');
  protected readonly $company = computed(() => this.$scope()?.companies.find((c) => c.id === this.$companyId()) ?? null);
  protected readonly $onlyAlerts = signal(this.#query.get('alerts') === 'true');
  protected readonly $retired = signal(false);
  protected readonly $table = signal<CompanyEquipment | null>(null);
  protected readonly $error = signal<string | null>(null);
  protected readonly $exporting = signal(false);
  /** Sube con cada `equipment.updated`: los paneles vuelven a pedir. */
  protected readonly $refresh = signal(0);
  /** Elementos que no son del equipo básico, para sumarlos como columnas (solo si se puede leer el catálogo). */
  protected readonly $extraItems = signal<readonly CatalogItem[]>([]);
  protected readonly $columns = signal<readonly string[]>([]);
  protected readonly $tenantName = computed(() => this.#whoami.$whoami()?.user.tenantName ?? '');
  protected readonly $crestUrl = computed(() => this.#whoami.$whoami()?.user.tenantLogoUrl ?? null);
  protected readonly $today = computed(() => new Date().toLocaleDateString('es-CL', { day: 'numeric', month: 'long', year: 'numeric' }));
  protected readonly $withMissing = computed(() => (this.$table()?.rows ?? []).filter((r) => r.missing).length);
  protected readonly $withAlerts = computed(() => (this.$table()?.rows ?? []).filter((r) => r.alerts).length);
  private readonly sheet = viewChild<ElementRef<HTMLElement>>('sheet');

  constructor() {
    const wanted = this.#query.get('company');
    inject(AttendanceScope)
      .load(PERMISSIONS.EQUIPMENT.MANAGE)
      .subscribe({
        next: (scope) => {
          this.$scope.set(scope);
          this.$companyId.set(scope.companies.find((c) => c.id === wanted)?.id ?? scope.companies[0]?.id ?? '');
          if (!scope.companies.length) this.$error.set('Tu cargo no administra el equipo de ninguna compañía.');
        },
        error: (error) => this.#fail(error),
      });
    // El catálogo lo lee quien configura el cuerpo; sin ese permiso, la tabla muestra solo el equipo básico.
    this.#api.catalog().subscribe({ next: (items) => this.$extraItems.set(items.filter((i) => i.personal && !i.basic && !i.archivedAt)), error: () => undefined });

    combineLatest([toObservable(this.$companyId), toObservable(this.$onlyAlerts), toObservable(this.$retired), toObservable(this.$columns), toObservable(this.$tab), toObservable(this.$refresh)])
      .pipe(
        switchMap(([companyId, onlyAlerts, retired, itemIds, tab]) => {
          if (!companyId || tab !== 'table') return EMPTY;
          return this.#api.company(companyId, { onlyAlerts, retired, itemIds }).pipe(
            tap((table) => {
              this.$error.set(null);
              this.$table.set(table);
            }),
            catchError((e) => (this.#fail(e), EMPTY)),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe();

    this.#realtime
      .watch({ rooms: () => [this.#realtime.tenantRoom()], types: ['equipment.updated'], pollMs: 120_000 })
      .pipe(skip(1), takeUntilDestroyed())
      .subscribe(() => this.$refresh.update((n) => n + 1));
    registerPullToRefresh(async () => this.$refresh.update((n) => n + 1));
  }

  protected toggleColumn(id: string) {
    this.$columns.update((list) => (list.includes(id) ? list.filter((c) => c !== id) : [...list, id]));
  }

  protected openPerson(id: string, name: string) {
    void this.#router.navigate(['/company-equipment/firefighters', id], { queryParams: { name, company: this.$companyId() } });
  }

  protected export() {
    const company = this.$company();
    if (!company) return;
    this.$exporting.set(true);
    this.#api
      .exportCompany(company.id, { onlyAlerts: this.$onlyAlerts(), retired: this.$retired() }, `equipo-${company.number}.csv`)
      .pipe(finalize(() => this.$exporting.set(false)))
      .subscribe({ next: (file) => saveFile(file), error: (error) => this.#fail(error) });
  }

  protected print() {
    printSheet(this.sheet()?.nativeElement.firstElementChild, `Equipo ${this.$company()?.number ?? ''}ª Compañía`, { footer: true, landscape: true });
  }

  #fail(error: unknown) {
    const { code, status, details } = readApiError(error);
    this.$error.set(equipmentErrorText(code, status, details));
  }

  protected tag = (status: CellStatus) => EQUIPMENT_STATUS_TAG[status];
}
