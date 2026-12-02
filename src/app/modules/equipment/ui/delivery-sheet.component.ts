import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal, untracked, viewChild } from '@angular/core';
import { finalize } from 'rxjs';
import { readApiError } from 'src/app/core/utils';
import { EquipmentDeliveryLineRequestDto } from 'src/app/core/api/operations/models';
import { EquipmentInventoryApi, equipmentErrorText, EquipmentUnit, PersonEquipment, Receipt, ReceiptKind, StockPlace, quantityText, unitDetailText } from 'src/app/shared/equipment';
import {
  ButtonComponent,
  CheckboxComponent,
  FieldComponent,
  FormSheetComponent,
  IconButtonComponent,
  IconComponent,
  InputComponent,
  NoticeComponent,
  PinPadComponent,
  SectionLabelComponent,
  SegmentedComponent,
  SegmentedOption,
  SelectComponent,
  ToastService,
} from 'src/ui';

export type DeliveryTarget = Readonly<{ firefighterId: string; name: string; companyId: string; kind: ReceiptKind; equipment: PersonEquipment }>;

/** Una línea que se entrega: una pieza por serie o una cantidad. */
interface OutLine {
  key: string;
  itemId: string;
  name: string;
  unitId: string | null;
  detail: string;
  quantity: number;
}

/**
 * Entregar, devolver o cambiar (contrato 50): lo que devuelve (sus piezas y cantidades) y lo que se le entrega desde la
 * bodega del cuartel (la pieza por talla y N° de serie, o la cantidad). Lo que le falta del equipo básico sale arriba
 * para elegirlo con un toque. Al final firma con su PIN de marcaje o el acta queda «por firmar». Todo o nada.
 */
@Component({
  selector: 'app-delivery-sheet',
  imports: [
    ButtonComponent,
    CheckboxComponent,
    FieldComponent,
    FormSheetComponent,
    IconButtonComponent,
    IconComponent,
    InputComponent,
    NoticeComponent,
    PinPadComponent,
    SectionLabelComponent,
    SegmentedComponent,
    SelectComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-form-sheet [open]="!!$target()" [title]="$title()" [description]="$target()?.name ?? null" [autofocus]="false" (dismiss)="dismiss.emit()">
      @if ($signing() && $target()) {
        <p class="text-body text-center">{{ $target()?.name }}: escribe tu PIN de marcaje para firmar el acta.</p>
        @if ($error(); as error) {
          <app-notice variant="warning">{{ error }}</app-notice>
        }
        <app-pin-pad #pad action="Firmar" [busy]="$saving()" (entered)="save($event)" (dismiss)="$signing.set(false)" />
      } @else {
        <div class="flex flex-col gap-4">
          <app-segmented class="w-full" label="Qué se hace" [options]="kinds" [(value)]="$kind" />

          @if ($kind() !== 'DELIVERY') {
            <app-section-label>Devuelve</app-section-label>
            @for (u of $target()?.equipment?.items ?? []; track u.unitId) {
              <app-checkbox [checked]="$returnUnits().has(u.unitId)" (checkedChange)="toggleReturn(u.unitId, $event)">
                {{ u.item.name }} <span class="text-muted-foreground">· {{ detail(u) }}</span>
              </app-checkbox>
            }
            @for (q of $target()?.equipment?.quantities ?? []; track q.itemId) {
              <div class="flex items-center gap-3">
                <span class="text-body grow">{{ q.name }} <span class="text-muted-foreground">· tiene {{ amount(q.quantity, q.unit) }}</span></span>
                <app-field [label]="'Devuelve'" [for]="'return-' + q.itemId" class="w-28">
                  <input app-input [id]="'return-' + q.itemId" type="number" inputmode="numeric" min="0" [max]="q.quantity" [value]="$returnQuantities()[q.itemId] ?? 0" (input)="setReturnQuantity(q.itemId, $any($event.target).value, q.quantity)" />
                </app-field>
              </div>
            }
            @if (!($target()?.equipment?.items?.length || $target()?.equipment?.quantities?.length)) {
              <p class="text-body text-muted-foreground">No tiene equipo asignado.</p>
            }
          }

          @if ($kind() !== 'RETURN') {
            <app-section-label>Se entrega</app-section-label>
            @if ($stations().length > 1) {
              <app-field label="Desde la bodega" for="delivery-station">
                <select app-select id="delivery-station" [value]="$stationId()" (change)="setStation($any($event.target).value)">
                  @for (s of $stations(); track s.placeId) {
                    <option [value]="s.placeId">{{ s.name }}</option>
                  }
                </select>
              </app-field>
            } @else if ($stations().length === 1) {
              <p class="text-caption text-muted-foreground">Desde la bodega de {{ $stations()[0].name }}.</p>
            } @else if ($stockLoaded()) {
              <app-notice variant="warning">La compañía no tiene bodega con equipo. Ingresa equipo desde «Inventario».</app-notice>
            }
            @if ($missing().length) {
              <div class="flex flex-wrap items-center gap-2">
                <span class="text-caption text-muted-foreground">Le falta:</span>
                @for (m of $missing(); track m.itemId) {
                  @if (inStock(m.itemId)) {
                    <button app-button type="button" variant="tonal" (click)="pickItem(m.itemId)">{{ m.name }}</button>
                  } @else {
                    <span class="text-caption text-muted-foreground">{{ m.name }} (sin stock en esta bodega)</span>
                  }
                }
              </div>
            }
            @for (line of $outLines(); track line.key) {
              <div class="bg-muted rounded-tile flex items-center gap-3 px-3 py-2">
                <app-icon name="arrow-right" [size]="18" class="text-success" />
                <span class="text-body grow">{{ line.name }} <span class="text-muted-foreground">· {{ line.detail }}</span></span>
                <button app-icon-button type="button" icon="x" variant="ghost" [label]="'Quitar ' + line.name" [attr.aria-label]="'Quitar ' + line.name" (click)="removeLine(line.key)"></button>
              </div>
            }
            <div class="grid gap-3 @md:grid-cols-2">
              <app-field label="Elemento" for="delivery-item">
                <select app-select id="delivery-item" [value]="$itemId()" (change)="pickItem($any($event.target).value)">
                  <option value="">Elegir…</option>
                  @for (line of $stockLines(); track line.itemId) {
                    <option [value]="line.itemId" [disabled]="!line.quantity">{{ line.name }} · {{ line.quantity }} disponibles</option>
                  }
                </select>
              </app-field>
              @if ($pickedLine(); as picked) {
                @if (picked.tracking === 'UNIT') {
                  <app-field label="Pieza" for="delivery-unit" [hint]="$sizeHint()">
                    <select app-select id="delivery-unit" [value]="$unitId()" (change)="$unitId.set($any($event.target).value)">
                      <option value="">{{ $units().length ? 'Elegir pieza…' : 'Cargando…' }}</option>
                      @for (u of $units(); track u.unitId) {
                        <option [value]="u.unitId">{{ detail(u) }}{{ u.status === 'EXPIRING' ? ' · por vencer' : u.status === 'EXPIRED' ? ' · vencida' : '' }}</option>
                      }
                    </select>
                  </app-field>
                } @else {
                  <app-field label="Cantidad" for="delivery-quantity">
                    <input app-input id="delivery-quantity" type="number" inputmode="numeric" min="1" [max]="picked.quantity" enterkeyhint="done" [value]="$quantity()" (input)="$quantity.set(+$any($event.target).value || 0)" />
                  </app-field>
                }
              }
            </div>
            @if ($pickedLine()) {
              <button app-button type="button" variant="tonal" class="self-start" [disabled]="!$canAdd()" (click)="addLine()">
                <app-icon name="plus" [size]="20" />
                Agregar a la entrega
              </button>
            }
          }

          <app-field label="Nota (opcional)" for="delivery-note">
            <input app-input id="delivery-note" maxlength="300" autocomplete="off" [value]="$note()" (input)="$note.set($any($event.target).value)" />
          </app-field>
          @if ($error(); as error) {
            <app-notice variant="warning">{{ error }}</app-notice>
          }
        </div>
      }
      <ng-container sheetActions>
        @if ($signing()) {
          <button app-button type="button" variant="outline" (click)="$signing.set(false)">Volver</button>
        } @else {
          <button app-button type="button" variant="outline" [loading]="$saving()" [disabled]="!$ready()" (click)="save(null)">Registrar sin firma</button>
          <button app-button type="button" [disabled]="!$ready() || $saving()" (click)="startSigning()">
            <app-icon name="pen-line" [size]="20" />
            Firmar con su PIN
          </button>
        }
      </ng-container>
    </app-form-sheet>
  `,
})
export class DeliverySheetComponent {
  readonly #api = inject(EquipmentInventoryApi);
  readonly #toast = inject(ToastService);

  readonly $target = input<DeliveryTarget | null>(null, { alias: 'target' });
  readonly saved = output<Receipt>();
  readonly dismiss = output<void>();

  protected readonly kinds: SegmentedOption<ReceiptKind>[] = [
    { value: 'DELIVERY', label: 'Entregar' },
    { value: 'RETURN', label: 'Devolver' },
    { value: 'EXCHANGE', label: 'Cambiar' },
  ];
  protected readonly $kind = signal<ReceiptKind>('DELIVERY');
  protected readonly $stations = signal<readonly StockPlace[]>([]);
  protected readonly $stockLoaded = signal(false);
  protected readonly $stationId = signal('');
  protected readonly $itemId = signal('');
  protected readonly $unitId = signal('');
  protected readonly $quantity = signal(1);
  protected readonly $units = signal<readonly EquipmentUnit[]>([]);
  protected readonly $outLines = signal<readonly OutLine[]>([]);
  protected readonly $returnUnits = signal<ReadonlySet<string>>(new Set());
  protected readonly $returnQuantities = signal<Readonly<Record<string, number>>>({});
  protected readonly $note = signal('');
  protected readonly $error = signal<string | null>(null);
  protected readonly $saving = signal(false);
  protected readonly $signing = signal(false);
  /** El id del acta: el mismo en cada reintento, para no duplicarla. */
  #receiptId = crypto.randomUUID();
  private readonly pad = viewChild<PinPadComponent>('pad');

  protected readonly $title = computed(() => ({ DELIVERY: 'Entregar equipo', RETURN: 'Devolver equipo', EXCHANGE: 'Cambiar equipo' })[this.$kind()]);
  protected readonly $stockLines = computed(() => {
    const taken = new Set(this.$outLines().map((l) => l.unitId).filter(Boolean));
    return (this.$stations().find((s) => s.placeId === this.$stationId())?.lines ?? [])
      .map((line) => ({ ...line, quantity: line.tracking === 'UNIT' ? line.quantity - this.$outLines().filter((l) => l.itemId === line.itemId && taken.has(l.unitId)).length : line.quantity - this.$outLines().filter((l) => l.itemId === line.itemId).reduce((n, l) => n + l.quantity, 0) }))
      .sort((a, b) => a.name.localeCompare(b.name, 'es'));
  });
  protected readonly $pickedLine = computed(() => this.$stockLines().find((l) => l.itemId === this.$itemId()) ?? null);
  protected readonly $missing = computed(() => {
    const chosen = new Set(this.$outLines().map((l) => l.itemId));
    return (this.$target()?.equipment.missingBasic ?? []).filter((m) => !chosen.has(m.itemId));
  });
  protected readonly $sizeHint = computed(() => {
    const sizes = this.$target()?.equipment.sizes ?? [];
    return sizes.length ? `Sus tallas: ${sizes.map((s) => `${s.sizeSet} ${s.size}`).join(', ')}` : 'No tiene tallas registradas.';
  });
  protected readonly $canAdd = computed(() => {
    const picked = this.$pickedLine();
    if (!picked) return false;
    return picked.tracking === 'UNIT' ? !!this.$unitId() : this.$quantity() > 0 && this.$quantity() <= picked.quantity;
  });
  protected readonly $returnLines = computed<EquipmentDeliveryLineRequestDto[]>(() => [
    ...[...this.$returnUnits()].map((unitId) => ({ direction: 'IN' as const, unitId })),
    ...Object.entries(this.$returnQuantities())
      .filter(([, quantity]) => quantity > 0)
      .map(([itemId, quantity]) => ({ direction: 'IN' as const, itemId, quantity })),
  ]);
  protected readonly $ready = computed(() => {
    const kind = this.$kind();
    const outs = this.$outLines().length;
    const ins = this.$returnLines().length;
    return kind === 'DELIVERY' ? outs > 0 : kind === 'RETURN' ? ins > 0 : outs > 0 && ins > 0;
  });

  constructor() {
    effect(() => {
      const target = this.$target();
      if (!target) return;
      untracked(() => this.#reset(target));
    });
  }

  protected setStation(id: string) {
    this.$stationId.set(id);
    this.$outLines.set([]);
    this.pickItem('');
  }

  protected pickItem(itemId: string) {
    this.$itemId.set(itemId);
    this.$unitId.set('');
    this.$quantity.set(1);
    this.$units.set([]);
    const line = this.$stockLines().find((l) => l.itemId === itemId);
    if (!line || line.tracking !== 'UNIT') return;
    this.#api.units({ stationId: this.$stationId(), itemId }).subscribe({
      next: (units) => {
        const mine = new Set((this.$target()?.equipment.sizes ?? []).map((s) => s.size));
        const taken = new Set(this.$outLines().map((l) => l.unitId));
        this.$units.set(
          units
            .filter((u) => u.location === 'STATION' && !taken.has(u.unitId) && u.status !== 'EXPIRED')
            .sort((a, b) => Number(mine.has(b.size ?? '')) - Number(mine.has(a.size ?? '')) || (a.expiresOn ?? '9').localeCompare(b.expiresOn ?? '9')),
        );
      },
      error: () => this.$units.set([]),
    });
  }

  protected addLine() {
    const picked = this.$pickedLine();
    if (!picked || !this.$canAdd()) return;
    const unit = picked.tracking === 'UNIT' ? this.$units().find((u) => u.unitId === this.$unitId()) : null;
    this.$outLines.update((lines) => [
      ...lines,
      {
        key: crypto.randomUUID(),
        itemId: picked.itemId,
        name: picked.name,
        unitId: unit?.unitId ?? null,
        detail: unit ? unitDetailText(unit) : quantityText(this.$quantity(), picked.unit),
        quantity: unit ? 1 : this.$quantity(),
      },
    ]);
    this.pickItem('');
  }

  protected removeLine(key: string) {
    this.$outLines.update((lines) => lines.filter((l) => l.key !== key));
  }

  protected toggleReturn(unitId: string, checked: boolean) {
    this.$returnUnits.update((set) => {
      const next = new Set(set);
      if (checked) next.add(unitId);
      else next.delete(unitId);
      return next;
    });
  }

  protected setReturnQuantity(itemId: string, value: string, max: number) {
    this.$returnQuantities.update((all) => ({ ...all, [itemId]: Math.max(0, Math.min(max, Number(value) || 0)) }));
  }

  protected startSigning() {
    if (!this.$ready()) return;
    this.$error.set(null);
    this.$signing.set(true);
  }

  protected save(pin: string | null) {
    const target = this.$target();
    if (!target || this.$saving() || !this.$ready()) return;
    const kind = this.$kind();
    const stationId = this.$stationId() || null;
    const outs: EquipmentDeliveryLineRequestDto[] =
      kind === 'RETURN' ? [] : this.$outLines().map((l) => (l.unitId ? { direction: 'OUT' as const, unitId: l.unitId, stationId } : { direction: 'OUT' as const, itemId: l.itemId, quantity: l.quantity, stationId }));
    const ins = kind === 'DELIVERY' ? [] : this.$returnLines().map((l) => ({ ...l, stationId }));
    this.$saving.set(true);
    this.$error.set(null);
    this.#api
      .deliver(target.firefighterId, { id: this.#receiptId, kind, lines: [...ins, ...outs], note: this.$note().trim() || null, ...(pin ? { pin } : {}) })
      .pipe(finalize(() => this.$saving.set(false)))
      .subscribe({
        next: (receipt) => {
          this.$signing.set(false);
          const verb = { DELIVERY: 'Entregaste', RETURN: 'Registraste la devolución', EXCHANGE: 'Registraste el cambio' }[kind];
          const signed = receipt.signed ? 'Acta firmada' : 'El acta quedó por firmar';
          const size = receipt.warnings.includes('SIZE_MISMATCH') ? ' Ojo: una talla no es la registrada.' : '';
          this.#toast.show(`${verb} · Acta ${receipt.number}. ${signed}.${size}`, size ? 'warning' : 'success');
          this.saved.emit(receipt);
        },
        error: (error) => {
          const { code, status, details } = readApiError(error);
          this.pad()?.clear();
          this.$error.set(equipmentErrorText(code, status, details));
          // Un PIN equivocado no registra nada: se puede reintentar con el mismo id. Otro error vuelve al formulario.
          if (code !== 'INVALID_PIN' && code !== 'PIN_LOCKED') this.$signing.set(false);
          if (code === 'UNIT_NOT_AVAILABLE' || code === 'NOT_ENOUGH_STOCK') this.#loadStock(target.companyId);
        },
      });
  }

  #reset(target: DeliveryTarget) {
    this.#receiptId = crypto.randomUUID();
    this.$kind.set(target.kind);
    this.$outLines.set([]);
    this.$returnUnits.set(new Set());
    this.$returnQuantities.set({});
    this.$note.set('');
    this.$error.set(null);
    this.$signing.set(false);
    this.pickItem('');
    this.#loadStock(target.companyId);
  }

  #loadStock(companyId: string) {
    this.$stockLoaded.set(false);
    this.#api.stock(companyId).subscribe({
      next: (places) => {
        const stations = places.filter((p) => p.kind === 'STATION');
        this.$stations.set(stations);
        if (!stations.some((s) => s.placeId === this.$stationId())) this.$stationId.set(stations[0]?.placeId ?? '');
        this.$stockLoaded.set(true);
      },
      error: (error) => {
        const { code, status, details } = readApiError(error);
        this.$error.set(equipmentErrorText(code, status, details));
        this.$stockLoaded.set(true);
      },
    });
  }

  protected inStock = (itemId: string) => (this.$stockLines().find((l) => l.itemId === itemId)?.quantity ?? 0) > 0;
  protected detail = unitDetailText;
  protected amount = quantityText;
}
