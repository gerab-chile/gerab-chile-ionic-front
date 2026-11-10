import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { readApiError } from 'src/app/core/utils';
import {
  ButtonComponent,
  FieldComponent,
  FormSheetComponent,
  HeadingComponent,
  IconButtonComponent,
  IconComponent,
  InputComponent,
  NoticeComponent,
  SectionLabelComponent,
  TplTabletUnitComponent,
  UnitHeaderComponent,
  SKELETONS,
} from 'src/ui';
import {
  EquipmentUnavailableReason,
  UNAVAILABLE_REASON_COUNT,
  UNAVAILABLE_REASON_LABELS,
  UNAVAILABLE_REASONS,
  UnitDeviceStore,
  UnitStore,
  VEHICLE_TYPE_LABELS,
  VehicleEquipmentItem,
  VehicleTabletApi,
} from '../../data-access';

type Mark = 'MARK_UNAVAILABLE' | 'MARK_AVAILABLE';
interface Sheet { item: VehicleEquipmentItem; kind: Mark }

/** Lo más común por elemento: los de reporte rápido (cilindros, botellas) se recargan; el resto, a lavado o reparación. */
const DEFAULT_REASON = (item: VehicleEquipmentItem): EquipmentUnavailableReason => (item.quickReport ? 'RECHARGE' : 'CLEANING');

/**
 * Material del carro (contrato 10, decisiones 2 y 5): lo que lleva el carro y cuánto está disponible. Los de reporte
 * rápido (cilindros de ERA, botellas de oxígeno, motobombas) van primero y en grande. «−» marca no disponibles con su
 * motivo («4 por recargar»); «+» los devuelve («4 recargados»). Se puede en cualquier momento, con o sin salida. El autor
 * es el maquinista a cargo. Si se pasa del tope, el backend lo deja en el máximo y avisa.
 */
@Component({
  selector: 'app-unit-equipment',
  imports: [...SKELETONS, 
    ButtonComponent,
    FieldComponent,
    FormSheetComponent,
    HeadingComponent,
    IconButtonComponent,
    IconComponent,
    InputComponent,
    NoticeComponent,
    RouterLink,
    SectionLabelComponent,
    TplTabletUnitComponent,
    UnitHeaderComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let state = $state();
    <app-tpl-tablet-unit>
      <app-unit-header tplHeader [tenantName]="$tenantName()" [code]="$code()" [title]="$title()" [detail]="state?.vehicle?.station?.name ?? null" status="Material del carro" statusVariant="info" />

      <div class="flex flex-wrap items-center justify-between gap-3">
        <div class="flex flex-col gap-1">
          <h1 app-heading level="alarm-title">Material del carro</h1>
          <p class="text-body-lg text-muted-foreground">{{ $summary() }}</p>
        </div>
        <a app-button variant="outline" size="lg" routerLink="/unit">Volver</a>
      </div>

      @if ($done(); as done) {
        <app-notice [variant]="done.clamped ? 'warning' : 'success'" dismissible (dismissed)="$done.set(null)">{{ done.text }}</app-notice>
      }

      @if (state) {
        @if ($quick().length) {
          <section class="flex flex-col gap-3" aria-labelledby="quick-title">
            <h2 id="quick-title"><app-section-label>Reporte rápido</app-section-label></h2>
            <ul class="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              @for (item of $quick(); track item.itemId) {
                <li class="bg-card border-border rounded-card flex flex-col gap-3 border p-5" [class.border-warning]="item.unavailableQuantity > 0">
                  <p class="text-card-title font-bold">{{ item.name }}</p>
                  <p class="flex items-baseline gap-2">
                    <span class="text-alarm-title font-mono" [class.text-warning]="item.unavailableQuantity > 0">{{ item.availableQuantity }}</span>
                    <span class="text-body-lg text-muted-foreground">de {{ item.quantity }} disponibles</span>
                  </p>
                  <p class="text-body min-h-6" [class]="item.unavailableQuantity ? 'text-warning' : 'text-muted-foreground'">{{ breakdown(item) }}</p>
                  <div class="grid grid-cols-2 gap-3">
                    <button app-button type="button" variant="tonal" size="lg" [disabled]="!item.availableQuantity" [attr.aria-label]="'Marcar ' + item.name + ' no disponibles'" (click)="open(item, 'MARK_UNAVAILABLE')">
                      <app-icon name="minus" [size]="24" [strokeWidth]="2.6" />
                      No disponible
                    </button>
                    <button app-button type="button" variant="tonal" size="lg" [disabled]="!item.unavailableQuantity" [attr.aria-label]="'Marcar ' + item.name + ' disponibles'" (click)="open(item, 'MARK_AVAILABLE')">
                      <app-icon name="plus" [size]="24" [strokeWidth]="2.6" />
                      Disponible
                    </button>
                  </div>
                </li>
              }
            </ul>
          </section>
        }

        @if ($rest().length) {
          <section class="flex flex-col gap-2" aria-labelledby="rest-title">
            <h2 id="rest-title"><app-section-label>Resto del material</app-section-label></h2>
            <ul class="bg-card border-border rounded-card flex flex-col border">
              @for (item of $rest(); track item.itemId; let first = $first) {
                <li class="flex flex-wrap items-center gap-4 px-5 py-3" [class.border-t]="!first" [class.border-border]="!first">
                  <div class="flex min-w-0 grow flex-col">
                    <span class="text-body-lg font-bold">{{ item.name }}</span>
                    <span class="text-body" [class]="item.unavailableQuantity ? 'text-warning' : 'text-muted-foreground'">
                      {{ item.availableQuantity }} de {{ item.quantity }} disponibles{{ item.unavailableQuantity ? ' · ' + breakdown(item) : '' }}
                    </span>
                  </div>
                  <button app-icon-button type="button" icon="minus" [label]="'Marcar ' + item.name + ' no disponibles'" [attr.aria-label]="'Marcar ' + item.name + ' no disponibles'" [disabled]="!item.availableQuantity" (click)="open(item, 'MARK_UNAVAILABLE')"></button>
                  <button app-icon-button type="button" icon="plus" [label]="'Marcar ' + item.name + ' disponibles'" [attr.aria-label]="'Marcar ' + item.name + ' disponibles'" [disabled]="!item.unavailableQuantity" (click)="open(item, 'MARK_AVAILABLE')"></button>
                </li>
              }
            </ul>
          </section>
        }

        @if (!state.equipment.length) {
          <app-notice variant="info">{{ state.vehicle.code }} no tiene material registrado. Lo carga material mayor en la configuración del cuerpo.</app-notice>
        }
      } @else {
        <app-list-skeleton [rows]="6" icon action label="Cargando el material…" />
      }
    </app-tpl-tablet-unit>

    <app-form-sheet [open]="!!$sheet()" [title]="$sheetTitle()" [description]="$sheetDescription()" (dismiss)="closeSheet()">
      @if ($sheet(); as sheet) {
        <div class="flex items-center justify-center gap-6 py-2" role="group" aria-label="Cantidad">
          <button app-icon-button type="button" icon="minus" label="Uno menos" aria-label="Uno menos" [disabled]="$quantity() <= 1" (click)="$quantity.set($quantity() - 1)"></button>
          <output class="text-alarm-code w-24 text-center font-mono" aria-live="polite">{{ $quantity() }}</output>
          <button app-icon-button type="button" icon="plus" label="Uno más" aria-label="Uno más" [disabled]="$quantity() >= $max()" (click)="$quantity.set($quantity() + 1)"></button>
        </div>
        <p class="text-body text-muted-foreground text-center">{{ sheet.item.unit ? 'En ' + sheet.item.unit + (($quantity() === 1) ? '' : 's') + '. ' : '' }}Máximo {{ $max() }}.</p>

        @if (sheet.kind === 'MARK_UNAVAILABLE') {
          <fieldset class="flex flex-col gap-2">
            <legend class="text-body text-muted-foreground pb-2">Motivo</legend>
            <div class="grid grid-cols-2 gap-2 md:grid-cols-3">
              @for (reason of reasons; track reason) {
                <button app-button type="button" [variant]="$reason() === reason ? 'alarm' : 'tonal'" [attr.aria-pressed]="$reason() === reason" (click)="$reason.set(reason)">{{ reasonLabels[reason] }}</button>
              }
            </div>
          </fieldset>
        }
        <app-field label="Nota (opcional)" for="equipment-note">
          <input app-input id="equipment-note" maxlength="200" autocomplete="off" [value]="$note()" (input)="$note.set($any($event.target).value)" />
        </app-field>
        @if ($error()) {
          <app-notice variant="critical">{{ $error() }}</app-notice>
        }
      }
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="closeSheet()">Cancelar</button>
        <button app-button type="button" [loading]="$saving()" (click)="save()">{{ $confirmText() }}</button>
      </ng-container>
    </app-form-sheet>
  `,
})
export class UnitEquipmentComponent {
  readonly #api = inject(VehicleTabletApi);
  readonly #store = inject(UnitStore);
  readonly #device = inject(UnitDeviceStore);

  protected readonly reasons = UNAVAILABLE_REASONS;
  protected readonly reasonLabels = UNAVAILABLE_REASON_LABELS;
  protected readonly $state = this.#store.$state;
  protected readonly $tenantName = computed(() => this.#device.$pairing()?.tenantName ?? '');
  protected readonly $code = computed(() => this.#device.$pairing()?.vehicle.code ?? '');
  protected readonly $title = computed(() => {
    const vehicle = this.#device.$pairing()?.vehicle;
    return vehicle ? `${VEHICLE_TYPE_LABELS[vehicle.type]}${vehicle.companyNumber ? ` · ${vehicle.companyNumber}ª Compañía` : ''}` : '';
  });

  /** El backend ya los manda con los de reporte rápido primero. */
  protected readonly $quick = computed(() => (this.$state()?.equipment ?? []).filter((item) => item.quickReport));
  protected readonly $rest = computed(() => (this.$state()?.equipment ?? []).filter((item) => !item.quickReport));
  protected readonly $summary = computed(() => {
    const equipment = this.$state()?.equipment ?? [];
    const missing = equipment.filter((item) => item.unavailableQuantity > 0).length;
    return missing ? `${missing} ${missing === 1 ? 'elemento tiene' : 'elementos tienen'} unidades no disponibles.` : 'Todo el material está disponible.';
  });

  protected readonly $sheet = signal<Sheet | null>(null);
  protected readonly $quantity = signal(1);
  protected readonly $reason = signal<EquipmentUnavailableReason>('RECHARGE');
  protected readonly $note = signal('');
  protected readonly $saving = signal(false);
  protected readonly $error = signal<string | null>(null);
  protected readonly $done = signal<{ text: string; clamped: boolean } | null>(null);
  /** Un id por intento: si se corta la señal y se reintenta, el backend no lo cuenta dos veces. */
  #movementId = crypto.randomUUID();

  protected readonly $max = computed(() => {
    const sheet = this.$sheet();
    if (!sheet) return 1;
    return Math.max(1, sheet.kind === 'MARK_UNAVAILABLE' ? sheet.item.availableQuantity : sheet.item.unavailableQuantity);
  });
  protected readonly $sheetTitle = computed(() => {
    const sheet = this.$sheet();
    return sheet ? `${sheet.item.name} · ${sheet.kind === 'MARK_UNAVAILABLE' ? 'no disponibles' : 'vuelven a estar disponibles'}` : '';
  });
  protected readonly $sheetDescription = computed(() => {
    const sheet = this.$sheet();
    if (!sheet) return null;
    return sheet.kind === 'MARK_UNAVAILABLE'
      ? `Disponibles ahora: ${sheet.item.availableQuantity} de ${sheet.item.quantity}.`
      : `No disponibles ahora: ${sheet.item.unavailableQuantity}${sheet.item.unavailableQuantity ? ` (${this.breakdown(sheet.item)})` : ''}.`;
  });
  protected readonly $confirmText = computed(() => {
    const sheet = this.$sheet();
    if (!sheet) return '';
    if (sheet.kind === 'MARK_AVAILABLE') return `Marcar ${this.$quantity()} disponibles`;
    return `Marcar ${this.$quantity()} ${UNAVAILABLE_REASON_COUNT[this.$reason()]}`;
  });

  protected open(item: VehicleEquipmentItem, kind: Mark) {
    this.$sheet.set({ item, kind });
    this.$quantity.set(1);
    this.$reason.set(DEFAULT_REASON(item));
    this.$note.set('');
    this.$error.set(null);
    this.#movementId = crypto.randomUUID();
  }

  protected closeSheet() {
    if (this.$saving()) return;
    this.$sheet.set(null);
  }

  protected save() {
    const sheet = this.$sheet();
    if (!sheet) return;
    const note = this.$note().trim();
    const quantity = this.$quantity();
    this.$saving.set(true);
    this.$error.set(null);
    this.#api
      .equipmentMovement({
        id: this.#movementId,
        itemId: sheet.item.itemId,
        kind: sheet.kind,
        quantity,
        ...(sheet.kind === 'MARK_UNAVAILABLE' ? { reason: this.$reason() } : {}),
        ...(note ? { note } : {}),
        occurredAt: new Date().toISOString(),
      })
      .subscribe({
        next: (movement) => {
          this.$saving.set(false);
          this.$sheet.set(null);
          const clamped = movement.warnings.includes('EQUIPMENT_QUANTITY_CLAMPED');
          const item = movement.item;
          const what = sheet.kind === 'MARK_UNAVAILABLE' ? `${movement.quantity} ${UNAVAILABLE_REASON_COUNT[this.$reason()]}` : `${movement.quantity} vuelven a estar disponibles`;
          this.$done.set({
            text: `${item.name}: ${what}. Quedan ${item.availableQuantity} de ${item.quantity} disponibles.${clamped ? ' Se ajustó al máximo posible.' : ''}`,
            clamped,
          });
          this.#store.refresh();
        },
        error: (error) => {
          this.$saving.set(false);
          const { code, status } = readApiError(error);
          this.$error.set(
            code === 'EQUIPMENT_ITEM_NOT_FOUND'
              ? 'Este material ya no está en el carro. Vuelve a la lista.'
              : status === 0
                ? 'No hay conexión. Vuelve a intentarlo al recuperar la señal.'
                : 'No se pudo guardar. Vuelve a intentarlo.',
          );
        },
      });
  }

  /** «3 por recargar · 1 en reparación». */
  protected breakdown(item: VehicleEquipmentItem): string {
    if (!item.unavailableQuantity) return 'Todo disponible';
    const parts = item.unavailableByReason.map((entry) => `${entry.quantity} ${UNAVAILABLE_REASON_COUNT[entry.reason]}`);
    return parts.length ? parts.join(' · ') : `${item.unavailableQuantity} no disponibles`;
  }
}
