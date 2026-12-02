import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { catchError, combineLatest, EMPTY, finalize, Observable, switchMap, tap } from 'rxjs';
import { readApiError } from 'src/app/core/utils';
import { saveFile } from 'src/app/modules/dispatch/data-access/fleet.api';
import { EquipmentInventoryApi, equipmentErrorText, EquipmentUnit, placeText, RETIRE_REASONS, RetireReason, StockPlace, quantityText, todayIso, unitDetailText, unitExpiryText } from 'src/app/shared/equipment';
import {
  ButtonComponent,
  CheckboxComponent,
  ChipComponent,
  EmptyStateComponent,
  FieldComponent,
  FormSheetComponent,
  IconButtonComponent,
  IconComponent,
  InputComponent,
  ListSkeletonComponent,
  NoticeComponent,
  SectionLabelComponent,
  SelectComponent,
  TableCardComponent,
  TableComponent,
  TdComponent,
  ThComponent,
  ToastService,
  TrComponent,
} from 'src/ui';

type StockLine = StockPlace['lines'][number];
interface ItemOption { id: string; name: string; tracking: 'QUANTITY' | 'UNIT'; unit: string; sizes: readonly string[] }
interface NewUnit { key: string; serial: string; size: string; brand: string; manufacturedOn: string }
type LineAction = 'repair' | 'back' | 'retire' | 'transfer';

/**
 * Inventario de la compañía (contrato 50): cada bodega de sus cuarteles y cada carro, con lo disponible, las tallas, lo
 * por vencer y lo que está en reparación. «Ingresar» (compra o donación, por cantidad o pieza por pieza con N° de serie),
 * y en cada línea las piezas con su ficha, el traspaso entre bodegas y carros, la reparación y la baja.
 */
@Component({
  selector: 'app-stock-panel',
  imports: [
    ButtonComponent,
    CheckboxComponent,
    ChipComponent,
    EmptyStateComponent,
    FieldComponent,
    FormSheetComponent,
    IconButtonComponent,
    IconComponent,
    InputComponent,
    ListSkeletonComponent,
    NoticeComponent,
    SectionLabelComponent,
    SelectComponent,
    TableCardComponent,
    TableComponent,
    TdComponent,
    ThComponent,
    TrComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-3.5' },
  template: `
    <div class="flex flex-wrap items-center gap-3">
      <span class="grow"></span>
      <button app-button type="button" [disabled]="!$stations().length" (click)="openIntake()">
        <app-icon name="plus" [size]="20" />
        Ingresar equipo
      </button>
      <button app-button type="button" variant="tonal" [loading]="$exporting()" [disabled]="!$places()?.length" (click)="export()">
        <app-icon name="download" [size]="20" />
        Exportar a planilla
      </button>
    </div>
    @if ($error(); as error) {
      <app-notice variant="warning">{{ error }}</app-notice>
    }
    @if ($places(); as places) {
      @for (place of places; track place.placeId) {
        <section class="flex flex-col gap-2" [attr.aria-label]="place.name">
          <app-section-label><app-icon [name]="place.kind === 'STATION' ? 'warehouse' : 'truck'" [size]="16" /> {{ place.kind === 'STATION' ? 'Bodega · ' : 'Carro · ' }}{{ place.name }}</app-section-label>
          @if (place.lines.length) {
            <div app-table-card>
              <table app-table>
                <thead>
                  <tr>
                    <th app-th>Elemento</th>
                    <th app-th class="text-right">Disponible</th>
                    <th app-th>Tallas</th>
                    <th app-th>Alertas</th>
                  </tr>
                </thead>
                <tbody>
                  @for (line of place.lines; track line.itemId) {
                    <tr app-tr selectable (click)="openLine(place, line)">
                      <td app-td><b>{{ line.name }}</b></td>
                      <td app-td class="text-right font-mono">{{ line.quantity }}{{ line.unavailable ? ' (+' + line.unavailable + ' no disp.)' : '' }}</td>
                      <td app-td>{{ sizes(line) || '—' }}</td>
                      <td app-td>
                        <span class="flex flex-wrap gap-1">
                          @if (line.expiring) {
                            <app-chip variant="warning"><app-icon name="hourglass" [size]="14" />{{ line.expiring }} por vencer o vencidas</app-chip>
                          }
                          @if (line.inRepair) {
                            <app-chip variant="info"><app-icon name="wrench" [size]="14" />{{ line.inRepair }} en reparación</app-chip>
                          }
                          @if (!line.expiring && !line.inRepair) {
                            <span class="text-muted-foreground">—</span>
                          }
                        </span>
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          } @else {
            <p class="text-caption text-muted-foreground">Sin equipo.</p>
          }
        </section>
      } @empty {
        <app-empty-state icon="warehouse" title="Sin bodegas ni carros" description="La compañía no tiene cuartel ni carros con equipo." />
      }
    } @else if (!$error()) {
      <app-list-skeleton rows="5" label="Cargando el inventario…" />
    }

    <!-- Ingresar -->
    <app-form-sheet [open]="$intakeOpen()" title="Ingresar equipo" description="Compra o donación a una bodega." (dismiss)="$intakeOpen.set(false)">
      <form id="intake-form" class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); saveIntake()">
        <div class="grid gap-3 @md:grid-cols-2">
          <app-field label="Bodega" for="intake-station">
            <select app-select id="intake-station" [value]="$intakeStation()" (change)="$intakeStation.set($any($event.target).value)">
              @for (s of $stations(); track s.placeId) {
                <option [value]="s.placeId">{{ s.name }}</option>
              }
            </select>
          </app-field>
          <app-field label="Elemento" for="intake-item" [hint]="$catalogLimited() ? 'Solo lo que ya está en tus bodegas y carros.' : ''">
            <select app-select id="intake-item" [value]="$intakeItem()" (change)="pickIntakeItem($any($event.target).value)">
              <option value="">Elegir…</option>
              @for (item of $items(); track item.id) {
                <option [value]="item.id">{{ item.name }}{{ item.tracking === 'UNIT' ? ' · por pieza' : '' }}</option>
              }
            </select>
          </app-field>
        </div>
        @if ($intakeItemInfo(); as item) {
          @if (item.tracking === 'QUANTITY') {
            <app-field label="Cantidad" for="intake-quantity" [hint]="'En ' + item.unit">
              <input app-input id="intake-quantity" type="number" inputmode="numeric" min="1" enterkeyhint="done" [value]="$intakeQuantity()" (input)="$intakeQuantity.set(+$any($event.target).value || 0)" />
            </app-field>
          } @else {
            <app-section-label>Piezas · {{ $newUnits().length }}</app-section-label>
            @for (u of $newUnits(); track u.key; let i = $index) {
              <div class="border-border rounded-tile grid grid-cols-2 gap-2 border p-3 @md:grid-cols-5">
                <app-field label="N° de serie" [for]="'nu-serial-' + i">
                  <input app-input mono [id]="'nu-serial-' + i" maxlength="60" autocomplete="off" [value]="u.serial" (input)="patchUnit(u.key, { serial: $any($event.target).value })" />
                </app-field>
                <app-field label="Talla" [for]="'nu-size-' + i">
                  @if (item.sizes.length) {
                    <select app-select [id]="'nu-size-' + i" [value]="u.size" (change)="patchUnit(u.key, { size: $any($event.target).value })">
                      <option value="">Sin talla</option>
                      @for (size of item.sizes; track size) {
                        <option [value]="size">{{ size }}</option>
                      }
                    </select>
                  } @else {
                    <input app-input [id]="'nu-size-' + i" maxlength="20" autocomplete="off" [value]="u.size" (input)="patchUnit(u.key, { size: $any($event.target).value })" />
                  }
                </app-field>
                <app-field label="Marca" [for]="'nu-brand-' + i">
                  <input app-input [id]="'nu-brand-' + i" maxlength="60" autocomplete="off" [value]="u.brand" (input)="patchUnit(u.key, { brand: $any($event.target).value })" />
                </app-field>
                <app-field label="Fabricación" [for]="'nu-made-' + i">
                  <input app-input [id]="'nu-made-' + i" type="date" [max]="today" [value]="u.manufacturedOn" (input)="patchUnit(u.key, { manufacturedOn: $any($event.target).value })" />
                </app-field>
                <div class="flex items-end justify-end">
                  <button app-icon-button type="button" icon="trash-2" variant="ghost" [label]="'Quitar la pieza ' + (i + 1)" [attr.aria-label]="'Quitar la pieza ' + (i + 1)" [disabled]="$newUnits().length === 1" (click)="removeUnit(u.key)"></button>
                </div>
              </div>
            }
            <button app-button type="button" variant="tonal" class="self-start" (click)="addUnit()">
              <app-icon name="plus" [size]="20" />
              Otra pieza (copia marca, talla y fabricación)
            </button>
          }
        }
        <app-field label="Nota (opcional)" for="intake-note" hint="Por ejemplo: compra con fondos del cuerpo, factura 1234.">
          <input app-input id="intake-note" maxlength="300" autocomplete="off" [value]="$intakeNote()" (input)="$intakeNote.set($any($event.target).value)" />
        </app-field>
        @if ($sheetError(); as error) {
          <app-notice variant="warning">{{ error }}</app-notice>
        }
      </form>
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$intakeOpen.set(false)">Volver</button>
        <button app-button type="submit" form="intake-form" [loading]="$busy()">Ingresar</button>
      </ng-container>
    </app-form-sheet>

    <!-- Una línea: piezas, traspaso, reparación y baja -->
    <app-form-sheet [open]="!!$line()" [title]="$line()?.line?.name ?? ''" [description]="$line()?.place?.name ?? null" [autofocus]="false" (dismiss)="$line.set(null)">
      @if ($line(); as sel) {
        <div class="flex flex-col gap-4">
          @if (sel.line.tracking === 'UNIT') {
            <div class="flex items-center gap-2">
              <span class="text-body grow">{{ $picked().size }} de {{ $units().length }} elegidas</span>
              <button app-button type="button" variant="text" [disabled]="!$units().length" (click)="toggleAllUnits()">{{ $picked().size === $units().length && $units().length ? 'Ninguna' : 'Todas' }}</button>
            </div>
            <ul class="border-border rounded-card flex max-h-80 flex-col overflow-y-auto border">
              @for (u of $units(); track u.unitId; let first = $first) {
                <li class="flex items-center gap-2 px-3 py-1" [class.border-t]="!first" [class.border-border]="!first">
                  <app-checkbox class="grow" [checked]="$picked().has(u.unitId)" (checkedChange)="toggleUnit(u.unitId, $event)">
                    {{ detail(u) }} <span class="text-muted-foreground">· {{ u.location === 'REPAIR' ? 'en reparación' : expiry(u) }}</span>
                  </app-checkbox>
                  <button app-icon-button type="button" icon="chevron-right" variant="ghost" [label]="'Ver ficha de ' + u.serial" [attr.aria-label]="'Ver ficha de ' + u.serial" (click)="openUnit(u)"></button>
                </li>
              } @empty {
                <li class="text-body text-muted-foreground px-4 py-3">{{ $unitsLoading() ? 'Cargando…' : 'Sin piezas aquí.' }}</li>
              }
            </ul>
          } @else {
            <p class="text-body">Disponible: <b class="font-mono">{{ sel.line.quantity }}</b> {{ sel.line.unit }}{{ sel.line.inRepair ? ' · en reparación: ' + sel.line.inRepair : '' }}</p>
            <app-field label="Cantidad" for="line-quantity">
              <input app-input id="line-quantity" type="number" inputmode="numeric" min="1" [value]="$lineQuantity()" (input)="$lineQuantity.set(+$any($event.target).value || 0)" />
            </app-field>
          }

          <app-field label="Qué hacer" for="line-action">
            <select app-select id="line-action" [value]="$action()" (change)="$action.set($any($event.target).value)">
              <option value="transfer">Traspasar a otra bodega o carro</option>
              @if (sel.place.kind === 'STATION') {
                <option value="repair">Mandar a reparación</option>
                <option value="back">Volvió de reparación</option>
              }
              <option value="retire">Dar de baja</option>
            </select>
          </app-field>
          @if ($action() === 'transfer') {
            <app-field label="Hacia" for="line-to">
              <select app-select id="line-to" [value]="$to()" (change)="$to.set($any($event.target).value)">
                <option value="">Elegir…</option>
                @for (p of $otherPlaces(); track p.placeId) {
                  <option [value]="p.kind + ':' + p.placeId">{{ p.kind === 'STATION' ? 'Bodega' : 'Carro' }} · {{ p.name }}</option>
                }
              </select>
            </app-field>
          }
          @if ($action() === 'retire') {
            <app-field label="Motivo" for="line-reason">
              <select app-select id="line-reason" [value]="$reason()" (change)="$reason.set($any($event.target).value)">
                @for (r of reasons; track r.value) {
                  <option [value]="r.value">{{ r.label }}</option>
                }
              </select>
            </app-field>
          }
          <app-field label="Nota (opcional)" for="line-note">
            <input app-input id="line-note" maxlength="300" autocomplete="off" enterkeyhint="done" [value]="$lineNote()" (input)="$lineNote.set($any($event.target).value)" />
          </app-field>
          @if ($sheetError(); as error) {
            <app-notice variant="warning">{{ error }}</app-notice>
          }
        </div>
      }
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$line.set(null)">Volver</button>
        <button app-button type="button" [variant]="$action() === 'retire' ? 'destructive' : 'primary'" [loading]="$busy()" (click)="runLine()">{{ actionLabel() }}</button>
      </ng-container>
    </app-form-sheet>
  `,
})
export class StockPanelComponent {
  readonly #api = inject(EquipmentInventoryApi);
  readonly #toast = inject(ToastService);
  readonly #router = inject(Router);

  readonly $companyId = input.required<string>({ alias: 'companyId' });
  readonly $companyNumber = input<number | null>(null, { alias: 'companyNumber' });
  /** Sube con `equipment.updated`. */
  readonly $refresh = input(0, { alias: 'refresh' });

  protected readonly today = todayIso();
  protected readonly reasons = RETIRE_REASONS;
  protected readonly $places = signal<readonly StockPlace[] | null>(null);
  protected readonly $error = signal<string | null>(null);
  protected readonly $exporting = signal(false);
  protected readonly $busy = signal(false);
  protected readonly $sheetError = signal<string | null>(null);
  protected readonly $stations = computed(() => (this.$places() ?? []).filter((p) => p.kind === 'STATION'));
  readonly #reload = signal(0);

  // Ingresar
  protected readonly $intakeOpen = signal(false);
  protected readonly $catalog = signal<readonly ItemOption[] | null>(null);
  protected readonly $catalogLimited = computed(() => this.$catalog() === null);
  protected readonly $items = computed<readonly ItemOption[]>(() => {
    const catalog = this.$catalog();
    if (catalog) return catalog;
    const seen = new Map<string, ItemOption>();
    for (const place of this.$places() ?? []) for (const l of place.lines) if (!seen.has(l.itemId)) seen.set(l.itemId, { id: l.itemId, name: l.name, tracking: l.tracking, unit: l.unit, sizes: [] });
    return [...seen.values()].sort((a, b) => a.name.localeCompare(b.name, 'es'));
  });
  protected readonly $intakeStation = signal('');
  protected readonly $intakeItem = signal('');
  protected readonly $intakeItemInfo = computed(() => this.$items().find((i) => i.id === this.$intakeItem()) ?? null);
  protected readonly $intakeQuantity = signal(1);
  protected readonly $intakeNote = signal('');
  protected readonly $newUnits = signal<readonly NewUnit[]>([]);

  // Una línea
  protected readonly $line = signal<{ place: StockPlace; line: StockLine } | null>(null);
  protected readonly $units = signal<readonly EquipmentUnit[]>([]);
  protected readonly $unitsLoading = signal(false);
  protected readonly $picked = signal<ReadonlySet<string>>(new Set());
  protected readonly $lineQuantity = signal(1);
  protected readonly $action = signal<LineAction>('transfer');
  protected readonly $to = signal('');
  protected readonly $reason = signal<RetireReason>('DAMAGED');
  protected readonly $lineNote = signal('');
  protected readonly $otherPlaces = computed(() => (this.$places() ?? []).filter((p) => p.placeId !== this.$line()?.place.placeId));

  constructor() {
    combineLatest([toObservable(this.$companyId), toObservable(this.$refresh), toObservable(this.#reload)])
      .pipe(
        switchMap(([companyId]) =>
          this.#api.stock(companyId).pipe(
            tap((places) => {
              this.$error.set(null);
              this.$places.set(places);
            }),
            catchError((error) => {
              const { code, status, details } = readApiError(error);
              this.$error.set(equipmentErrorText(code, status, details));
              return EMPTY;
            }),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe();
    // Al cambiar el lugar o la acción, sin destino elegido de antes.
    effect(() => {
      this.$action();
      untracked(() => this.$to.set(''));
    });
  }

  protected sizes(line: StockLine): string {
    const sizes = line.unitsBySize.filter((s) => s.available);
    if (!sizes.some((s) => s.size)) return '';
    return sizes.map((s) => `${s.size ?? 'sin talla'}: ${s.available}`).join(' · ');
  }

  protected export() {
    this.$exporting.set(true);
    this.#api
      .exportStock(this.$companyId(), `inventario-${this.$companyNumber() ?? ''}.csv`)
      .pipe(finalize(() => this.$exporting.set(false)))
      .subscribe({
        next: (file) => saveFile(file),
        error: (error) => {
          const { code, status, details } = readApiError(error);
          this.#toast.show(equipmentErrorText(code, status, details), 'error');
        },
      });
  }

  // ---------- Ingresar ----------
  protected openIntake() {
    this.$intakeStation.set(this.$stations()[0]?.placeId ?? '');
    this.$intakeItem.set('');
    this.$intakeQuantity.set(1);
    this.$intakeNote.set('');
    this.$newUnits.set([]);
    this.$sheetError.set(null);
    this.$intakeOpen.set(true);
    if (this.$catalog() === null)
      this.#api.catalog().subscribe({
        next: (items) => this.$catalog.set(items.filter((i) => !i.archivedAt).map((i) => ({ id: i.id, name: i.name, tracking: i.tracking, unit: i.unit, sizes: i.sizeSet?.sizes ?? [] })).sort((a, b) => a.name.localeCompare(b.name, 'es'))),
        // Sin `tenant-settings:manage` no se lee el catálogo: se ofrece lo que ya hay en sus bodegas y carros.
        error: () => undefined,
      });
  }

  protected pickIntakeItem(id: string) {
    this.$intakeItem.set(id);
    this.$newUnits.set([{ key: crypto.randomUUID(), serial: '', size: '', brand: '', manufacturedOn: '' }]);
  }

  protected addUnit() {
    const last = this.$newUnits().at(-1);
    this.$newUnits.update((list) => [...list, { key: crypto.randomUUID(), serial: '', size: last?.size ?? '', brand: last?.brand ?? '', manufacturedOn: last?.manufacturedOn ?? '' }]);
  }

  protected patchUnit(key: string, change: Partial<NewUnit>) {
    this.$newUnits.update((list) => list.map((u) => (u.key === key ? { ...u, ...change } : u)));
  }

  protected removeUnit(key: string) {
    this.$newUnits.update((list) => list.filter((u) => u.key !== key));
  }

  protected saveIntake() {
    const item = this.$intakeItemInfo();
    const stationId = this.$intakeStation();
    if (!item || !stationId) return this.$sheetError.set('Elige la bodega y el elemento.');
    const note = this.$intakeNote().trim() || null;
    if (item.tracking === 'QUANTITY') {
      if (this.$intakeQuantity() < 1) return this.$sheetError.set('Escribe la cantidad.');
      return this.#run(this.#api.intake({ stationId, itemId: item.id, quantity: this.$intakeQuantity(), note }), `Ingresaste ${quantityText(this.$intakeQuantity(), item.unit)} de ${item.name}.`, () => this.$intakeOpen.set(false));
    }
    const units = this.$newUnits();
    if (units.some((u) => !u.serial.trim())) return this.$sheetError.set('Cada pieza necesita su N° de serie.');
    this.#run(
      this.#api.intake({
        stationId,
        itemId: item.id,
        note,
        units: units.map((u) => ({ id: crypto.randomUUID(), serial: u.serial.trim(), size: u.size.trim() || null, brand: u.brand.trim() || null, manufacturedOn: u.manufacturedOn || null })),
      }),
      `Ingresaste ${units.length} ${units.length === 1 ? 'pieza' : 'piezas'} de ${item.name}.`,
      () => this.$intakeOpen.set(false),
    );
  }

  // ---------- Una línea ----------
  protected openLine(place: StockPlace, line: StockLine) {
    this.$line.set({ place, line });
    this.$picked.set(new Set());
    this.$lineQuantity.set(1);
    this.$action.set('transfer');
    this.$reason.set('DAMAGED');
    this.$lineNote.set('');
    this.$sheetError.set(null);
    this.$units.set([]);
    if (line.tracking !== 'UNIT') return;
    this.$unitsLoading.set(true);
    const filter = place.kind === 'STATION' ? { stationId: place.placeId, itemId: line.itemId } : { vehicleId: place.placeId, itemId: line.itemId };
    this.#api
      .units(filter)
      .pipe(finalize(() => this.$unitsLoading.set(false)))
      .subscribe({ next: (units) => this.$units.set(units.filter((u) => u.location !== 'RETIRED' && u.location !== 'FIREFIGHTER')), error: () => this.$units.set([]) });
  }

  protected toggleUnit(id: string, checked: boolean) {
    this.$picked.update((set) => {
      const next = new Set(set);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  protected toggleAllUnits() {
    this.$picked.set(this.$picked().size === this.$units().length ? new Set() : new Set(this.$units().map((u) => u.unitId)));
  }

  protected openUnit(u: EquipmentUnit) {
    void this.#router.navigate(['/company-equipment/units', u.unitId], { queryParams: { company: this.$companyId() } });
  }

  protected actionLabel(): string {
    return { transfer: 'Traspasar', repair: 'A reparación', back: 'Volvió de reparación', retire: 'Dar de baja' }[this.$action()];
  }

  protected runLine() {
    const sel = this.$line();
    if (!sel) return;
    const byUnit = sel.line.tracking === 'UNIT';
    const unitIds = [...this.$picked()];
    const quantity = this.$lineQuantity();
    if (byUnit ? !unitIds.length : quantity < 1) return this.$sheetError.set(byUnit ? 'Elige al menos una pieza.' : 'Escribe la cantidad.');
    const note = this.$lineNote().trim() || null;
    const what = byUnit ? { unitIds } : { stationId: sel.place.placeId, itemId: sel.line.itemId, quantity };
    const count = byUnit ? `${unitIds.length} ${unitIds.length === 1 ? 'pieza' : 'piezas'}` : quantityText(quantity, sel.line.unit);
    const done = () => this.$line.set(null);
    switch (this.$action()) {
      case 'transfer': {
        const [kind, id] = this.$to().split(':');
        if (!id) return this.$sheetError.set('Elige a dónde va.');
        const from = { kind: sel.place.kind, id: sel.place.placeId };
        const to = { kind: kind as StockPlace['kind'], id };
        return this.#run(this.#api.transfer({ from, to, itemId: sel.line.itemId, note, ...(byUnit ? { unitIds } : { quantity }) }), `Traspasaste ${count}.`, done);
      }
      case 'repair':
        return this.#run(this.#api.repair({ ...what, note }), `${count} a reparación.`, done);
      case 'back':
        return this.#run(this.#api.repairReturn({ ...what, note }), `${count} de vuelta en la bodega.`, done);
      case 'retire':
        return this.#run(this.#api.retire({ ...what, reason: this.$reason(), note }), `Diste de baja ${count}.`, done);
    }
  }

  #run(request: Observable<unknown>, success: string, done: () => void) {
    if (this.$busy()) return;
    this.$busy.set(true);
    this.$sheetError.set(null);
    request.pipe(finalize(() => this.$busy.set(false))).subscribe({
      next: () => {
        this.#toast.show(success, 'success');
        done();
        this.#reload.update((n) => n + 1);
      },
      error: (error) => {
        const { code, status, details } = readApiError(error);
        this.$sheetError.set(equipmentErrorText(code, status, details));
      },
    });
  }

  protected detail = unitDetailText;
  protected expiry = unitExpiryText;
  protected place = placeText;
}
