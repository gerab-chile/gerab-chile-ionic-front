import { booleanAttribute, ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { ButtonComponent, ChipComponent, EmptyStateComponent, IconComponent, SectionLabelComponent } from 'src/ui';
import {
  dayText,
  EQUIPMENT_STATUS_TAG,
  EquipmentQuantity,
  EquipmentUnit,
  INSPECTION_TAG,
  inspectionText,
  quantityText,
  PersonEquipment,
  RECEIPT_KIND_LABEL,
  ReceiptSummary,
  REPORT_KIND_LABEL,
  unitDetailText,
  unitExpiryText,
} from './equipment';

const ORDER: Record<string, number> = { EXPIRED: 0, EXPIRING: 1, VALID: 2, NO_EXPIRY: 3 };
const INSPECTION_ORDER: Record<string, number> = { OVERDUE: 0, DUE_SOON: 1, OK: 2, NOT_REQUIRED: 3 };

/** Lo que se reporta: una pieza por serie o algo entregado por cantidad. */
export type ReportTarget = Readonly<{ unitId: string | null; itemId: string | null; name: string }>;

/**
 * El equipo de una persona (contrato 50): arriba lo que le falta del equipo básico; después cada pieza con su talla y
 * N° de serie, «Vence en 40 días» o «Vencida hace 3 meses», la próxima inspección y su estado con texto e ícono; lo
 * entregado por cantidad, las tallas y las actas («por firmar» primero). En «Mi equipo» (`self`) se reporta un problema;
 * el oficial (`officer`) abre la ficha de cada pieza.
 */
@Component({
  selector: 'app-person-equipment',
  imports: [ButtonComponent, ChipComponent, EmptyStateComponent, IconComponent, SectionLabelComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-3' },
  template: `
    @let equipment = $equipment();
    @if (equipment.missingBasic.length) {
      <section class="bg-warning-muted rounded-card flex flex-col gap-1.5 p-4" aria-labelledby="missing-equipment">
        <span id="missing-equipment" class="text-body inline-flex items-center gap-2 font-bold">
          <app-icon name="circle-alert" [size]="18" class="text-warning" />
          {{ $self() ? 'Te falta' : 'Le falta' }} del equipo básico: {{ missing() }}
        </span>
        <span class="text-caption text-muted-foreground">{{ $self() ? 'Pídelo a tu compañía.' : 'Entrégalo con «Entregar».' }}</span>
      </section>
    }

    <div class="flex items-center gap-2">
      <app-section-label class="grow">{{ $self() ? 'Mi equipo' : 'Equipo asignado' }} · {{ equipment.items.length + equipment.quantities.length }}</app-section-label>
    </div>

    @for (u of $items(); track u.unitId) {
      <article class="bg-card border-border rounded-card material:border-0 material:shadow-xs flex flex-col gap-2 border p-4" [attr.aria-label]="u.item.name">
        <div class="flex flex-wrap items-start gap-2">
          <div class="flex min-w-0 grow basis-52 flex-col gap-0.5">
            <b class="text-body">{{ u.item.name }}</b>
            <span class="text-caption text-muted-foreground">{{ detail(u) }}</span>
            <span class="text-caption">{{ expiry(u) }}{{ u.expiresOnOverridden ? ' (corregido a mano)' : '' }}</span>
            @if (inspection(u); as text) {
              <span class="text-caption" [class.text-warning]="u.inspection === 'OVERDUE'" [class.text-muted-foreground]="u.inspection !== 'OVERDUE'">{{ text }}</span>
            }
            @if (u.assignedOn) {
              <span class="text-caption text-muted-foreground">Recibida el {{ day(u.assignedOn) }}</span>
            }
            @if (u.openReport; as report) {
              <span class="text-caption text-info inline-flex items-center gap-1"><app-icon name="flag" [size]="14" />{{ $self() ? 'Reportaste' : 'Reportó' }}: {{ reportKind(report.kind) }} · {{ day(report.createdAt) }}</span>
            }
          </div>
        </div>
        <div class="flex flex-wrap gap-1">
          <app-chip [variant]="status(u).tone"><app-icon [name]="status(u).icon" [size]="14" />{{ status(u).label }}</app-chip>
          @if (u.inspection === 'OVERDUE' || u.inspection === 'DUE_SOON') {
            <app-chip [variant]="inspectionTag(u).tone"><app-icon [name]="inspectionTag(u).icon" [size]="14" />{{ inspectionTag(u).label }}</app-chip>
          }
        </div>
        <div class="flex flex-wrap gap-2">
          @if ($self() && !u.openReport) {
            <button app-button type="button" variant="text" (click)="report.emit({ unitId: u.unitId, itemId: null, name: u.item.name })">
              <app-icon name="flag" [size]="18" />
              Reportar un problema
            </button>
          }
          @if ($officer()) {
            <button app-button type="button" variant="text" (click)="openUnit.emit(u)">
              <app-icon name="search" [size]="18" />
              Ver ficha de la pieza
            </button>
          }
        </div>
      </article>
    }
    @for (q of equipment.quantities; track q.itemId) {
      <article class="bg-card border-border rounded-card material:border-0 material:shadow-xs flex flex-wrap items-center gap-2 border p-4" [attr.aria-label]="q.name">
        <div class="flex min-w-0 grow basis-52 flex-col gap-0.5">
          <b class="text-body">{{ q.name }}</b>
          <span class="text-caption text-muted-foreground">{{ amount(q.quantity, q.unit) }} · recibido el {{ day(q.assignedOn) }}</span>
          @if (q.openReport; as report) {
            <span class="text-caption text-info inline-flex items-center gap-1"><app-icon name="flag" [size]="14" />{{ $self() ? 'Reportaste' : 'Reportó' }}: {{ reportKind(report.kind) }} · {{ day(report.createdAt) }}</span>
          }
        </div>
        @if ($self() && !q.openReport) {
          <button app-button type="button" variant="text" (click)="reportQuantity(q)">
            <app-icon name="flag" [size]="18" />
            Reportar un problema
          </button>
        }
      </article>
    }
    @if (!equipment.items.length && !equipment.quantities.length) {
      <app-empty-state icon="hard-hat" [title]="$self() ? 'No tienes equipo asignado' : 'Sin equipo asignado'" [description]="$self() ? 'Cuando tu compañía te entregue equipo, aparece aquí con su vencimiento.' : 'Entrégale su equipo con «Entregar».'" />
    }

    <div class="flex flex-wrap items-center gap-2">
      <app-section-label class="grow">{{ $self() ? 'Mis tallas' : 'Tallas' }}</app-section-label>
      <button app-button type="button" variant="text" (click)="editSizes.emit()">
        <app-icon name="ruler" [size]="18" />
        {{ equipment.sizes.length ? 'Cambiar tallas' : 'Agregar tallas' }}
      </button>
    </div>
    @if (equipment.sizes.length) {
      <div class="flex flex-wrap gap-2">
        @for (s of equipment.sizes; track s.sizeSetId) {
          <app-chip>{{ s.sizeSet }}: <b class="font-mono">{{ s.size }}</b></app-chip>
        }
      </div>
    } @else {
      <p class="text-caption text-muted-foreground">Sin tallas registradas. Con ellas, la compañía entrega la talla correcta.</p>
    }

    @if (equipment.receipts.length) {
      <app-section-label>{{ $self() ? 'Mis actas' : 'Actas' }}</app-section-label>
      <ul class="bg-card border-border rounded-card material:border-0 material:shadow-xs flex flex-col border">
        @for (r of $receipts(); track r.id; let first = $first) {
          <li [class.border-t]="!first" class="border-border">
            <button type="button" class="min-h-touch hover:bg-muted flex w-full items-center gap-3 px-4 py-2 text-left" (click)="openReceipt.emit(r)">
              <span class="flex min-w-0 grow flex-col">
                <span class="text-body"><b>{{ kind(r) }}</b> · Acta <span class="font-mono">{{ r.number }}</span></span>
                <span class="text-caption text-muted-foreground">{{ day(r.at) }} · {{ r.lines }} {{ r.lines === 1 ? 'línea' : 'líneas' }}</span>
              </span>
              @if (r.signed) {
                <app-chip variant="success"><app-icon name="check" [size]="14" />Firmada</app-chip>
              } @else {
                <app-chip variant="warning"><app-icon name="pen-line" [size]="14" />Por firmar</app-chip>
              }
              <app-icon name="chevron-right" [size]="18" class="text-muted-foreground" />
            </button>
          </li>
        }
      </ul>
    }
  `,
})
export class PersonEquipmentComponent {
  readonly $equipment = input.required<PersonEquipment>({ alias: 'equipment' });
  readonly $self = input(false, { alias: 'self', transform: booleanAttribute });
  readonly $officer = input(false, { alias: 'officer', transform: booleanAttribute });
  readonly report = output<ReportTarget>();
  readonly editSizes = output<void>();
  readonly openReceipt = output<ReceiptSummary>();
  readonly openUnit = output<EquipmentUnit>();

  /** Vencidas y por vencer primero; después las de inspección atrasada. */
  protected readonly $items = computed(() =>
    [...this.$equipment().items].sort(
      (a, b) => (ORDER[a.status] ?? 9) - (ORDER[b.status] ?? 9) || (INSPECTION_ORDER[a.inspection] ?? 9) - (INSPECTION_ORDER[b.inspection] ?? 9) || a.item.name.localeCompare(b.item.name, 'es'),
    ),
  );
  /** Las por firmar primero, después las más nuevas. */
  protected readonly $receipts = computed(() => [...this.$equipment().receipts].sort((a, b) => Number(a.signed) - Number(b.signed) || b.at.localeCompare(a.at)));

  protected reportQuantity(q: EquipmentQuantity) {
    this.report.emit({ unitId: null, itemId: q.itemId, name: q.name });
  }

  protected missing = () => this.$equipment().missingBasic.map((m) => m.name).join(', ');
  protected day = dayText;
  protected amount = quantityText;
  protected detail = unitDetailText;
  protected expiry = unitExpiryText;
  protected inspection = inspectionText;
  protected status = (u: EquipmentUnit) => EQUIPMENT_STATUS_TAG[u.status];
  protected inspectionTag = (u: EquipmentUnit) => INSPECTION_TAG[u.inspection];
  protected reportKind = (kind: keyof typeof REPORT_KIND_LABEL) => REPORT_KIND_LABEL[kind];
  protected kind = (r: ReceiptSummary) => RECEIPT_KIND_LABEL[r.kind];
}
