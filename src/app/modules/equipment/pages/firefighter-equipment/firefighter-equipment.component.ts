import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { catchError, combineLatest, EMPTY, skip, switchMap, tap } from 'rxjs';
import { RealtimeService } from 'src/app/core/services/realtime';
import { readApiError } from 'src/app/core/utils';
import {
  dateTimeText,
  EquipmentInventoryApi,
  equipmentErrorText,
  EquipmentMovement,
  EquipmentSizesSheetComponent,
  EquipmentUnit,
  MOVEMENT_LABEL,
  PersonEquipment,
  PersonEquipmentComponent,
  ReceiptKind,
  ReceiptSheetComponent,
  SizesTarget,
} from 'src/app/shared/equipment';
import { ButtonComponent, HeadingComponent, IconComponent, ListSkeletonComponent, NoticeComponent, SectionLabelComponent } from 'src/ui';
import { DeliverySheetComponent, DeliveryTarget } from '../../ui/delivery-sheet.component';

/**
 * El equipo de un voluntario para quien lo administra (contrato 50, `equipment:manage` de su compañía): sus piezas con
 * vencimiento e inspección, «Entregar», «Devolver» y «Cambiar» con acta y firma por PIN, sus tallas, sus actas y el
 * historial de movimientos.
 */
@Component({
  selector: 'app-firefighter-equipment',
  imports: [
    ButtonComponent,
    DeliverySheetComponent,
    EquipmentSizesSheetComponent,
    HeadingComponent,
    IconComponent,
    ListSkeletonComponent,
    NoticeComponent,
    PersonEquipmentComponent,
    ReceiptSheetComponent,
    RouterLink,
    SectionLabelComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-3.5' },
  template: `
    <a app-button variant="text" class="self-start" routerLink="/company-equipment" [queryParams]="$company() ? { company: $company() } : {}">
      <app-icon name="arrow-left" [size]="20" />
      Equipo de la compañía
    </a>
    <h1 app-heading>{{ $name() || 'Equipo del voluntario' }}</h1>
    @if ($error(); as error) {
      <app-notice variant="warning">{{ error }}</app-notice>
    }
    @if ($equipment(); as equipment) {
      @if (!equipment.active && equipment.assignedCount) {
        <app-notice variant="warning" title="Voluntario retirado">Tiene {{ equipment.assignedCount }} {{ equipment.assignedCount === 1 ? 'pieza asignada' : 'piezas asignadas' }}. Pídele la devolución.</app-notice>
      }
      <div class="flex flex-wrap gap-2">
        @if (equipment.active) {
          <button app-button type="button" (click)="open('DELIVERY', equipment)">
            <app-icon name="arrow-right" [size]="20" />
            Entregar
          </button>
        }
        <button app-button type="button" variant="tonal" [disabled]="!equipment.assignedCount" (click)="open('RETURN', equipment)">
          <app-icon name="arrow-left" [size]="20" />
          Devolver
        </button>
        @if (equipment.active) {
          <button app-button type="button" variant="tonal" [disabled]="!equipment.assignedCount" (click)="open('EXCHANGE', equipment)">
            <app-icon name="arrow-left-right" [size]="20" />
            Cambiar
          </button>
        }
      </div>
      <app-person-equipment
        officer
        [equipment]="equipment"
        (editSizes)="$sizes.set({ firefighterId: $id(), name: $name(), current: equipment.sizes })"
        (openReceipt)="$receipt.set($event.id)"
        (openUnit)="openUnit($event)" />

      <app-section-label>Historial</app-section-label>
      @if ($movements(); as movements) {
        <ul class="bg-card border-border rounded-card material:border-0 material:shadow-xs flex flex-col border">
          @for (m of movements; track m.id; let first = $first) {
            <li class="flex flex-col px-4 py-2" [class.border-t]="!first" [class.border-border]="!first">
              <span class="text-body"><b>{{ movement(m) }}</b> · {{ m.item.name }}{{ m.serial ? ' · N° ' + m.serial : m.quantity > 1 ? ' · ' + m.quantity : '' }}</span>
              <span class="text-caption text-muted-foreground">{{ when(m.occurredAt) }}{{ m.by ? ' · ' + m.by : '' }}{{ m.note ? ' · ' + m.note : '' }}</span>
            </li>
          } @empty {
            <li class="text-body text-muted-foreground px-4 py-3">Sin movimientos.</li>
          }
        </ul>
      }
    } @else if (!$error()) {
      <app-list-skeleton rows="4" label="Cargando el equipo…" />
    }
    <app-delivery-sheet [target]="$delivery()" (saved)="delivered($event.id)" (dismiss)="$delivery.set(null)" />
    <app-equipment-sizes-sheet [target]="$sizes()" (saved)="sizesSaved($event)" (dismiss)="$sizes.set(null)" />
    <app-receipt-sheet [receiptId]="$receipt()" (signed)="reload()" (dismiss)="$receipt.set(null)" />
  `,
})
export class FirefighterEquipmentComponent {
  readonly #api = inject(EquipmentInventoryApi);
  readonly #router = inject(Router);

  readonly $id = input.required<string>({ alias: 'id' });
  /** `?name=` desde la tabla, para el título. */
  readonly $name = input<string>('', { alias: 'name' });
  /** `?company=` para volver a la misma compañía. */
  readonly $company = input<string>('', { alias: 'company' });
  protected readonly $equipment = signal<PersonEquipment | null>(null);
  protected readonly $movements = signal<readonly EquipmentMovement[] | null>(null);
  protected readonly $error = signal<string | null>(null);
  protected readonly $delivery = signal<DeliveryTarget | null>(null);
  protected readonly $sizes = signal<SizesTarget | null>(null);
  protected readonly $receipt = signal<string | null>(null);
  readonly #reload = signal(0);

  constructor() {
    combineLatest([toObservable(this.$id), toObservable(this.#reload)])
      .pipe(
        switchMap(([id]) => this.#load(id)),
        takeUntilDestroyed(),
      )
      .subscribe();
    const realtime = inject(RealtimeService);
    realtime
      .watch({ rooms: () => [realtime.tenantRoom()], types: ['equipment.updated'], pollMs: 300_000 })
      .pipe(skip(1), takeUntilDestroyed())
      .subscribe(() => this.reload());
  }

  protected reload() {
    this.#reload.update((n) => n + 1);
  }

  protected open(kind: ReceiptKind, equipment: PersonEquipment) {
    const companyId = this.$company();
    if (!companyId) return this.$error.set('Abre al voluntario desde la tabla de su compañía.');
    this.$delivery.set({ firefighterId: this.$id(), name: this.$name(), companyId, kind, equipment });
  }

  /** Recién registrada: se abre el acta para imprimir o firmar. */
  protected delivered(receiptId: string) {
    this.$delivery.set(null);
    this.reload();
    this.$receipt.set(receiptId);
  }

  protected sizesSaved(saved: PersonEquipment) {
    this.$sizes.set(null);
    this.$equipment.set(saved);
  }

  protected openUnit(u: EquipmentUnit) {
    void this.#router.navigate(['/company-equipment/units', u.unitId], { queryParams: { company: this.$company() || null } });
  }

  #load(id: string) {
    return this.#api.ofFirefighter(id).pipe(
      tap((equipment) => {
        this.$error.set(null);
        this.$equipment.set(equipment);
        this.#api.movementsOf(id).subscribe({ next: (list) => this.$movements.set(list), error: () => this.$movements.set([]) });
      }),
      catchError((error) => {
        const { code, status, details } = readApiError(error);
        this.$error.set(equipmentErrorText(code, status, details));
        return EMPTY;
      }),
    );
  }

  protected when = dateTimeText;
  protected movement = (m: EquipmentMovement) => MOVEMENT_LABEL[m.kind];
}
