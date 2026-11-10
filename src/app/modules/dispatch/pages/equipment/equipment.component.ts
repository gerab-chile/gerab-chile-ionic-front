import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { finalize } from 'rxjs';
import { AccessService, PERMISSIONS } from 'src/app/core/permissions';
import { WhoamiService } from 'src/app/core/services/whoami';
import { readApiError } from 'src/app/core/utils';
import { AuthService } from 'src/app/modules/auth/pages/data-access';
import { UNAVAILABLE_REASON_COUNT } from 'src/app/modules/unit/data-access/vehicle-tablet.labels';
import {
  ButtonComponent,
  CentralHeaderComponent,
  ChipComponent,
  ConfirmService,
  DATA_TABLE,
  EmptyStateComponent,
  FieldComponent,
  HeadingComponent,
  IconButtonComponent,
  InputComponent,
  NoticeComponent,
  SelectComponent,
  ToastService,
  TplStationScreenComponent,
  SKELETONS,
} from 'src/ui';
import { centralNavFor, EquipmentApi, VehicleEquipmentItem } from '../../data-access';
import { MaterialNavComponent } from '../shared/material-nav.component';
import { EquipmentCatalogComponent } from './ui/equipment-catalog.component';

/** Una fila de lo que lleva el carro mientras se edita: lo guardado y la cantidad nueva. */
interface Line { itemId: string; name: string; quickReport: boolean; current: VehicleEquipmentItem | null; quantity: string }

/**
 * Material mayor › Material (contrato 10, decisiones 2 y 5): lo que lleva cada carro y el catálogo del cuerpo. Se elige
 * el carro y se ve lo asignado, lo no disponible por motivo y lo disponible. Con `tenant-settings:manage` se cambian
 * las cantidades, se quita o se agrega material y se edita el catálogo; la tablet del carro solo marca disponible o no.
 */
@Component({
  selector: 'app-equipment',
  imports: [...SKELETONS, 
    TplStationScreenComponent,
    CentralHeaderComponent,
    ...DATA_TABLE,
    ButtonComponent,
    ChipComponent,
    EmptyStateComponent,
    FieldComponent,
    HeadingComponent,
    IconButtonComponent,
    InputComponent,
    NoticeComponent,
    SelectComponent,
    MaterialNavComponent,
    EquipmentCatalogComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-tpl-station-screen asideAt="end">
      <app-central-header tplHeader [tenantName]="$tenantName()" [crestUrl]="$crestUrl()" subtitle="Material mayor · material de los carros" [nav]="$central().nav" [homeLink]="$central().homeLink" />

      <app-material-nav active="equipment" />
      <div class="flex flex-wrap items-center justify-between gap-3">
        <h1 app-heading>Material de los carros</h1>
        @if ($vehicles().length) {
          <app-field class="w-56" label="Carro" for="equipment-vehicle">
            <select app-select id="equipment-vehicle" [value]="$vehicleId() ?? ''" (change)="pickVehicle($any($event.target).value, $event)">
              @for (vehicle of $vehicles(); track vehicle.id) {
                <option [value]="vehicle.id">{{ vehicle.code }}</option>
              }
            </select>
          </app-field>
        }
      </div>

      @if (vehiclesResource.error()) {
        <app-notice variant="critical">No pudimos cargar los carros. Vuelve a intentarlo.</app-notice>
      } @else if ($vehicle(); as vehicle) {
        @if (equipmentResource.error()) {
          <app-notice variant="critical">No pudimos cargar el material de {{ vehicle.code }}.</app-notice>
        } @else if (equipmentResource.isLoading() && !$lines().length) {
          <app-table-skeleton [rows]="6" [columns]="4" label="Cargando el material…" />
        } @else if ($lines().length) {
          <div app-table-card>
            <table app-table>
              <thead>
                <tr>
                  <th app-th>Elemento</th>
                  <th app-th>Asignados</th>
                  <th app-th>No disponibles</th>
                  <th app-th>Disponibles</th>
                  @if ($canManage()) {
                    <th app-th><span class="sr-only">Quitar</span></th>
                  }
                </tr>
              </thead>
              <tbody>
                @for (line of $lines(); track line.itemId) {
                  @let current = line.current;
                  <tr app-tr>
                    <td app-td>
                      <span class="block font-bold">{{ line.name }}</span>
                      @if (line.quickReport) {
                        <app-chip variant="info">Reporte rápido</app-chip>
                      }
                      @if (!current) {
                        <app-chip variant="success">Nuevo</app-chip>
                      }
                    </td>
                    <td app-td>
                      @if ($canManage()) {
                        <div class="w-28">
                          <input app-input mono inputmode="numeric" maxlength="4" [attr.aria-label]="'Asignados de ' + line.name" [value]="line.quantity" [invalid]="!valid(line.quantity)" (input)="setQuantity(line.itemId, $any($event.target).value)" />
                        </div>
                      } @else {
                        <span class="font-mono">{{ current?.quantity ?? 0 }}</span>
                      }
                    </td>
                    <td app-td>
                      @if (current?.unavailableQuantity) {
                        <span class="text-warning">{{ breakdown(current!) }}</span>
                      } @else {
                        <span class="text-muted-foreground">—</span>
                      }
                    </td>
                    <td app-td class="font-mono">{{ current ? current.availableQuantity : line.quantity || 0 }}</td>
                    @if ($canManage()) {
                      <td app-td>
                        <button app-icon-button type="button" icon="trash-2" variant="ghost" [label]="'Quitar ' + line.name + ' del carro'" [attr.aria-label]="'Quitar ' + line.name + ' del carro'" (click)="remove(line.itemId)"></button>
                      </td>
                    }
                  </tr>
                }
              </tbody>
            </table>
          </div>
        } @else {
          <app-empty-state icon="package" [title]="vehicle.code + ' no lleva material registrado'" [description]="$canManage() ? 'Agrega abajo lo que lleva el carro: cilindros, botellas, motobombas, mangueras.' : 'Lo registra quien configura el cuerpo.'" />
        }

        @if ($canManage()) {
          <form class="bg-card border-border rounded-card flex flex-wrap items-end gap-3 border p-4" (submit)="$event.preventDefault(); add()">
            <app-field class="min-w-60 grow" label="Agregar al carro" for="add-item" [hint]="$addable().length ? null : 'Todo el catálogo ya está en el carro. Crea elementos nuevos en el catálogo.'">
              <select app-select id="add-item" [value]="$addId()" (change)="$addId.set($any($event.target).value)" [disabled]="!$addable().length">
                <option value="">Elige un elemento</option>
                @for (item of $addable(); track item.id) {
                  <option [value]="item.id">{{ item.name }}{{ item.category ? ' · ' + item.category : '' }}</option>
                }
              </select>
            </app-field>
 <app-field class="w-28" label="Cantidad" for="add-quantity">
              <input app-input mono id="add-quantity" inputmode="numeric" maxlength="4" [value]="$addQuantity()" (input)="$addQuantity.set($any($event.target).value)" [invalid]="!valid($addQuantity())" />
            </app-field>
            <button app-button type="submit" variant="tonal" [disabled]="!$addId() || !valid($addQuantity()) || $addQuantity() === '0'">Agregar</button>
          </form>

          @if ($dirty()) {
            <div class="bg-card border-warning rounded-card flex flex-wrap items-center gap-3 border p-4" role="status">
              <p class="text-body grow">Hay cambios sin guardar en {{ vehicle.code }}. Si bajas lo asignado por debajo de lo no disponible, lo no disponible baja también.</p>
              <button app-button type="button" variant="outline" [disabled]="$saving()" (click)="discard()">Descartar</button>
              <button app-button type="button" [loading]="$saving()" [disabled]="!$valid()" (click)="save()">Guardar cambios</button>
            </div>
          }
          @if ($saveError()) {
            <app-notice variant="critical">{{ $saveError() }}</app-notice>
          }
        }
      } @else if (vehiclesResource.hasValue()) {
        <app-empty-state icon="truck" title="El cuerpo no tiene carros" description="Los carros se agregan en la configuración del cuerpo." />
      } @else {
        <app-table-skeleton [rows]="6" [columns]="4" label="Cargando los carros…" />
      }

      <ng-container tplAside>
        @if ($canManage()) {
          <app-equipment-catalog [items]="$catalog()" [loading]="catalogResource.isLoading()" [failed]="!!catalogResource.error()" (changed)="catalogResource.reload(); equipmentResource.reload()" />
        } @else {
          <section class="bg-card border-border rounded-card flex flex-col gap-2 border p-4">
            <h2 app-heading level="card-title">Catálogo del cuerpo</h2>
            <p class="text-body text-muted-foreground">El catálogo y lo que lleva cada carro los define quien configura el cuerpo. Las tripulaciones marcan desde la tablet lo que queda por recargar o en reparación.</p>
          </section>
        }
      </ng-container>
    </app-tpl-station-screen>
  `,
})
export class EquipmentComponent {
  readonly #api = inject(EquipmentApi);
  readonly #access = inject(AccessService);
  readonly #whoami = inject(WhoamiService);
  readonly #auth = inject(AuthService);
  readonly #toast = inject(ToastService);
  readonly #confirm = inject(ConfirmService);
  readonly #router = inject(Router);

  /** El encabezado de la central, o solo Material mayor para quien no opera la central. */
  readonly $central = computed(() => centralNavFor(this.#whoami.$permissions()));
  readonly $tenantName = computed(() => this.#whoami.$whoami()?.user.tenantName ?? this.#auth.$user()?.tenantName ?? '');
  readonly $crestUrl = computed(() => this.#whoami.$whoami()?.user.tenantLogoUrl ?? null);
  /** Catálogo y lo asignado: solo quien configura el cuerpo (`GET /equipment-items` y `PUT` lo exigen). */
  readonly $canManage = computed(() => {
    this.#whoami.$whoami();
    return this.#access.can(PERMISSIONS.TENANT_SETTINGS.MANAGE);
  });

  readonly vehiclesResource = rxResource({ stream: () => this.#api.vehicles() });
  readonly $vehicles = computed(() => [...(this.vehiclesResource.value() ?? [])].sort((a, b) => a.code.localeCompare(b.code, 'es', { numeric: true })));
  readonly #pickedId = signal<string | null>(inject(ActivatedRoute).snapshot.queryParamMap.get('vehicle'));
  readonly $vehicleId = computed(() => this.#pickedId() ?? this.$vehicles()[0]?.id ?? null);
  readonly $vehicle = computed(() => this.$vehicles().find((vehicle) => vehicle.id === this.$vehicleId()) ?? null);

  readonly equipmentResource = rxResource({ params: () => this.$vehicleId() ?? undefined, stream: ({ params }) => this.#api.vehicleEquipment(params) });
  readonly catalogResource = rxResource({ params: () => this.$canManage() || undefined, stream: () => this.#api.items() });
  readonly $catalog = computed(() => this.catalogResource.value() ?? []);

  /** Cantidades editadas por elemento; null = sin cambios. */
  readonly #draft = signal<Record<string, string> | null>(null);
  readonly $addId = signal('');
  readonly $addQuantity = signal('1');
  readonly $saving = signal(false);
  readonly $saveError = signal<string | null>(null);

  readonly $lines = computed<Line[]>(() => {
    const saved = this.equipmentResource.value() ?? [];
    const draft = this.#draft();
    const lines: Line[] = saved
      .filter((item) => !draft || item.itemId in draft)
      .map((item) => ({ itemId: item.itemId, name: item.name, quickReport: item.quickReport, current: item, quantity: draft?.[item.itemId] ?? String(item.quantity) }));
    // Lo agregado y todavía no guardado.
    for (const [itemId, quantity] of Object.entries(draft ?? {})) {
      if (saved.some((item) => item.itemId === itemId)) continue;
      const item = this.$catalog().find((entry) => entry.id === itemId);
      if (item) lines.push({ itemId, name: item.name, quickReport: item.quickReport, current: null, quantity });
    }
    return lines;
  });
  readonly $dirty = computed(() => this.#draft() !== null);
  readonly $valid = computed(() => this.$lines().every((line) => this.valid(line.quantity)));
  /** Del catálogo, lo que no está archivado ni en el carro. */
  readonly $addable = computed(() => {
    const taken = new Set(this.$lines().map((line) => line.itemId));
    return this.$catalog().filter((item) => !item.archivedAt && !taken.has(item.id));
  });

  async pickVehicle(vehicleId: string, event?: Event) {
    if (this.$dirty()) {
      const vehicle = this.$vehicle();
      const accepted = await this.#confirm.ask({
        title: 'Cambios sin guardar',
        message: `Lo que cambiaste en ${vehicle?.code ?? 'este carro'} no se guardó. Si cambias de carro, se pierde.`,
        confirmText: 'Descartar y cambiar',
        destructive: true,
      });
      if (!accepted) {
        // La lista vuelve al carro que se está editando.
        if (event) (event.target as HTMLSelectElement).value = this.$vehicleId() ?? '';
        return;
      }
    }
    this.discard();
    this.#pickedId.set(vehicleId);
    void this.#router.navigate([], { queryParams: { vehicle: vehicleId }, replaceUrl: true });
  }

  setQuantity(itemId: string, quantity: string) {
    this.#draft.set({ ...this.#current(), [itemId]: quantity.trim() });
  }

  remove(itemId: string) {
    const { [itemId]: _removed, ...rest } = this.#current();
    this.#draft.set(rest);
  }

  add() {
    const itemId = this.$addId();
    if (!itemId || !this.valid(this.$addQuantity())) return;
    this.#draft.set({ ...this.#current(), [itemId]: this.$addQuantity() });
    this.$addId.set('');
    this.$addQuantity.set('1');
  }

  discard() {
    this.#draft.set(null);
    this.$saveError.set(null);
  }

  save() {
    const vehicle = this.$vehicle();
    if (!vehicle || !this.$valid()) return;
    // Una cantidad 0 deja de llevarse, igual que quitarlo.
    const items = this.$lines()
      .map((line) => ({ itemId: line.itemId, quantity: Number(line.quantity) }))
      .filter((line) => line.quantity > 0);
    this.$saving.set(true);
    this.$saveError.set(null);
    this.#api
      .setVehicleEquipment(vehicle.id, items)
      .pipe(finalize(() => this.$saving.set(false)))
      .subscribe({
        next: (saved) => {
          this.equipmentResource.set(saved);
          this.#draft.set(null);
          this.#toast.show(`Material de ${vehicle.code} guardado.`, 'success');
        },
        error: (error) => {
          const { code } = readApiError(error);
          this.$saveError.set(
            code === 'EQUIPMENT_ITEM_NOT_FOUND'
              ? 'Uno de los elementos está archivado o ya no existe. Quítalo y vuelve a guardar.'
              : code === 'VEHICLE_NOT_FOUND'
                ? 'Ese carro ya no existe. Actualiza la página.'
                : 'No pudimos guardar el material. Vuelve a intentarlo.',
          );
        },
      });
  }

  /** Un entero de 0 a 9999. */
  valid(quantity: string): boolean {
    return /^\d{1,4}$/.test(quantity);
  }

  /** «3 por recargar · 1 en reparación». */
  breakdown(item: VehicleEquipmentItem): string {
    const parts = item.unavailableByReason.map((entry) => `${entry.quantity} ${UNAVAILABLE_REASON_COUNT[entry.reason]}`);
    return parts.length ? parts.join(' · ') : `${item.unavailableQuantity} no disponibles`;
  }

  /** Lo que hay ahora en el borrador, o lo guardado si todavía no se cambió nada. */
  #current(): Record<string, string> {
    return this.#draft() ?? Object.fromEntries((this.equipmentResource.value() ?? []).map((item) => [item.itemId, String(item.quantity)]));
  }
}
