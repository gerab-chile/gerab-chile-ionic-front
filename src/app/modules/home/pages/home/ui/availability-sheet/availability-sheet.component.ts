import { ChangeDetectionStrategy, Component, computed, effect, input, output, signal } from '@angular/core';
import { ButtonComponent, ChoiceChipComponent, FormSheetComponent, IconComponent, SectionLabelComponent } from 'src/ui';
import { Availability, AVAILABILITY_REASON_LABELS, availabilityCode, AvailabilityReason, AvailabilityStatus } from 'src/app/modules/alerts/data-access';

export type AvailabilityReport = Readonly<{ status: AvailabilityStatus; reason: AvailabilityReason | null; note: string | null }>;

/**
 * Hoja «Disponibilidad» (docs/diseno/pantallas/celular/*-05-reportar-disponibilidad.jpg): 0-9 o 0-8 y, con 0-8, un
 * motivo opcional. Vence en el cambio de guardia del cuerpo (contrato 08); después se vuelve a quedar «sin reporte».
 */
@Component({
  selector: 'app-availability-sheet',
  imports: [FormSheetComponent, ButtonComponent, ChoiceChipComponent, IconComponent, SectionLabelComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    <app-form-sheet [open]="$open()" title="Disponibilidad" (dismiss)="$dismiss.emit()">
      <div class="grid grid-cols-2 gap-2.5" role="radiogroup" aria-label="Disponibilidad">
        @for (option of options; track option.status) {
          <button
            type="button"
            role="radio"
            class="rounded-tile flex flex-col gap-1.5 border p-3.5 text-left focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-foreground"
            [class]="$status() === option.status ? option.selected : 'bg-card border-border'"
            [attr.aria-checked]="$status() === option.status"
            (click)="$status.set(option.status)">
            <span class="flex items-center">
              <span class="text-status-code grow font-mono" [class]="option.tone">{{ code(option.status) }}</span>
              @if ($status() === option.status) {
                <span class="text-background flex size-6 items-center justify-center rounded-full" [class]="option.check">
                  <app-icon name="check" [size]="15" [strokeWidth]="3" />
                </span>
              } @else {
                <span class="border-inactive size-6 rounded-full border-2" aria-hidden="true"></span>
              }
            </span>
            <b class="text-body-lg">{{ option.title }}</b>
            <span class="text-caption text-muted-foreground">{{ option.description }}</span>
          </button>
        }
      </div>

      <p class="text-body text-muted-foreground">Vale hasta el cambio de guardia de las {{ $shiftChange() }}: después vuelves a quedar «sin reporte».</p>

      @if ($status() === 'OFF_DUTY') {
        <div class="flex flex-col gap-2">
          <app-section-label>Motivo (opcional)</app-section-label>
          <div class="flex flex-wrap gap-2">
            @for (reason of reasons; track reason) {
              <button app-choice-chip [selected]="$reason() === reason" (click)="$reason.set($reason() === reason ? null : reason)">{{ reasonLabels[reason] }}</button>
            }
          </div>
        </div>
      }

      <p class="text-caption text-muted-foreground flex items-start gap-2">
        <app-icon name="info" [size]="18" />
        La central y tu compañía verán tu estado en la pantalla de disponibilidad.
      </p>

      <ng-container sheetActions>
        <button app-button variant="outline" type="button" (click)="$dismiss.emit()">Cancelar</button>
        <button app-button [variant]="$status() === 'ON_DUTY' ? 'success' : 'primary'" type="button" [loading]="$saving()" (click)="report()">
          {{ $buttonLabel() }}
        </button>
      </ng-container>
    </app-form-sheet>
  `,
})
export class AvailabilitySheetComponent {
  readonly $open = input<boolean>(false, { alias: 'open' });
  readonly $current = input<Availability | null>(null, { alias: 'current' });
  /** Opción con la que se abre (la que se tocó en la tarjeta). */
  readonly $initial = input<AvailabilityStatus>('ON_DUTY', { alias: 'initial' });
  readonly $saving = input<boolean>(false, { alias: 'saving' });
  readonly $dismiss = output<void>({ alias: 'dismiss' });
  readonly $report = output<AvailabilityReport>({ alias: 'report' });

  protected readonly code = availabilityCode;
  protected readonly reasonLabels = AVAILABILITY_REASON_LABELS;
  protected readonly reasons = Object.keys(AVAILABILITY_REASON_LABELS) as AvailabilityReason[];
  protected readonly options = [
    { status: 'ON_DUTY' as const, title: 'Disponible', description: 'Puedes acudir si hay una alarma.', selected: 'bg-success-muted border-success border-2', tone: 'text-success', check: 'bg-success' },
    { status: 'OFF_DUTY' as const, title: 'No disponible', description: 'No te contamos para las salidas.', selected: 'bg-muted border-foreground border-2', tone: 'text-muted-foreground', check: 'bg-foreground' },
  ];
  protected readonly $status = signal<AvailabilityStatus>('ON_DUTY');
  protected readonly $reason = signal<AvailabilityReason | null>(null);
  protected readonly $shiftChange = computed(() => this.$current()?.shiftChangeTime ?? '08:00');
  protected readonly $buttonLabel = computed(() => `Reportar ${availabilityCode(this.$status())} hasta las ${this.$shiftChange()}`);

  constructor() {
    // Cada vez que se abre parte de cero, con la opción que se tocó.
    effect(() => {
      if (!this.$open()) return;
      this.$status.set(this.$initial());
      this.$reason.set(null);
    });
  }

  protected report() {
    this.$report.emit({ status: this.$status(), reason: this.$status() === 'OFF_DUTY' ? this.$reason() : null, note: null });
  }
}
