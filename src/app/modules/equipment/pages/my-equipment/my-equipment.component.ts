import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { catchError, EMPTY, firstValueFrom, skip, tap } from 'rxjs';
import { registerPullToRefresh } from 'src/app/core/services/pull-to-refresh';
import { RealtimeService } from 'src/app/core/services/realtime';
import { readApiError } from 'src/app/core/utils';
import {
  EquipmentInventoryApi,
  EquipmentReportSheetComponent,
  equipmentErrorText,
  EquipmentSizesSheetComponent,
  PersonEquipment,
  PersonEquipmentComponent,
  ReceiptSheetComponent,
  ReportTarget,
  SizesTarget,
} from 'src/app/shared/equipment';
import { HeadingComponent, IconComponent, ListSkeletonComponent, NoticeComponent } from 'src/ui';

/**
 * «Mi equipo» del celular (T-078 · contrato 50): lo que me falta del equipo básico, mis piezas con su vencimiento y su
 * próxima inspección, lo entregado por cantidad, mis tallas y mis actas («Firmar con PIN» si quedó por firmar). Cada
 * pieza tiene «Reportar un problema». Se actualiza con `equipment.updated` y al deslizar.
 */
@Component({
  selector: 'app-my-equipment',
  imports: [EquipmentReportSheetComponent, EquipmentSizesSheetComponent, HeadingComponent, IconComponent, ListSkeletonComponent, NoticeComponent, PersonEquipmentComponent, ReceiptSheetComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-3.5' },
  template: `
    <h1 app-heading>Mi equipo</h1>
    @if ($error(); as error) {
      <app-notice variant="warning">{{ error }}</app-notice>
    }
    @if ($equipment(); as equipment) {
      @if ($toSign(); as count) {
        <button type="button" class="bg-warning-muted rounded-card min-h-touch flex items-center gap-3 p-4 text-left" (click)="openFirstToSign()">
          <app-icon name="pen-line" [size]="20" class="text-warning" />
          <span class="text-body grow"><b>{{ count === 1 ? 'Tienes 1 acta por firmar' : 'Tienes ' + count + ' actas por firmar' }}</b> · Revisa lo que recibiste y firma con tu PIN.</span>
          <app-icon name="chevron-right" [size]="18" />
        </button>
      }
      <app-person-equipment
        self
        [equipment]="equipment"
        (report)="$report.set($event)"
        (editSizes)="$sizes.set({ firefighterId: null, current: equipment.sizes })"
        (openReceipt)="$receipt.set($event.id)" />
    } @else if (!$error()) {
      <app-list-skeleton rows="4" label="Cargando tu equipo…" />
    }
    <app-equipment-report-sheet [target]="$report()" (saved)="$report.set(null); reload()" (dismiss)="$report.set(null)" />
    <app-equipment-sizes-sheet [target]="$sizes()" (saved)="sizesSaved($event)" (dismiss)="$sizes.set(null)" />
    <app-receipt-sheet [receiptId]="$receipt()" (signed)="reload()" (dismiss)="$receipt.set(null)" />
  `,
})
export class MyEquipmentComponent {
  readonly #api = inject(EquipmentInventoryApi);
  readonly #realtime = inject(RealtimeService);

  protected readonly $equipment = signal<PersonEquipment | null>(null);
  protected readonly $error = signal<string | null>(null);
  protected readonly $report = signal<ReportTarget | null>(null);
  protected readonly $sizes = signal<SizesTarget | null>(null);
  /** `?receipt=` desde el push «Revisa y firma tu acta». */
  protected readonly $receipt = signal<string | null>(inject(ActivatedRoute).snapshot.queryParamMap.get('receipt'));
  protected readonly $toSign = computed(() => this.$equipment()?.receipts.filter((r) => !r.signed).length ?? 0);

  constructor() {
    this.reload();
    registerPullToRefresh(() => firstValueFrom(this.#load(), { defaultValue: null }));
    this.#realtime
      .watch({ rooms: () => [this.#realtime.tenantRoom()], types: ['equipment.updated'], pollMs: 300_000 })
      .pipe(skip(1), takeUntilDestroyed())
      .subscribe(() => this.reload());
  }

  protected reload() {
    this.#load().subscribe();
  }

  protected openFirstToSign() {
    const receipt = this.$equipment()?.receipts.find((r) => !r.signed);
    if (receipt) this.$receipt.set(receipt.id);
  }

  protected sizesSaved(saved: PersonEquipment) {
    this.$sizes.set(null);
    this.$equipment.set(saved);
  }

  #load() {
    return this.#api.mine().pipe(
      tap((equipment) => {
        this.$error.set(null);
        this.$equipment.set(equipment);
      }),
      catchError((error) => {
        const { code, status, details } = readApiError(error);
        this.$error.set(equipmentErrorText(code, status, details));
        return EMPTY;
      }),
    );
  }
}
