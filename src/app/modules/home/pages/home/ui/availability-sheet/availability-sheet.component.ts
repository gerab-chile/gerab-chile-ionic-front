import { ChangeDetectionStrategy, Component, computed, effect, input, output, signal } from '@angular/core';
import { ButtonComponent, ChoiceChipComponent, FormSheetComponent, IconComponent, SectionLabelComponent } from 'src/ui';
import { Availability, availabilityCode, AvailabilityStatus } from 'src/app/modules/alerts/data-access';

export type AvailabilityReport = Readonly<{ status: AvailabilityStatus; until: string | null; reason: string | null }>;

type Until = 'SHIFT' | 'FOUR_HOURS' | 'TOMORROW';

const REASONS = ['Trabajo', 'Fuera de la ciudad', 'Enfermo', 'Otro'] as const;

/**
 * Hoja «Disponibilidad» (docs/diseno/pantallas/celular/*-05-reportar-disponibilidad.jpg): 0-9 o 0-8, hasta cuándo y,
 * con 0-8, un motivo opcional. Por defecto vence en el cambio de guardia; después se vuelve a quedar «sin reporte».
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

      <div class="flex flex-col gap-2">
        <app-section-label>¿Hasta cuándo?</app-section-label>
        <div class="flex flex-wrap gap-2">
          <button app-choice-chip [selected]="$until() === 'SHIFT'" (click)="$until.set('SHIFT')">Hasta las {{ $shiftChange() }}</button>
          <button app-choice-chip [selected]="$until() === 'FOUR_HOURS'" (click)="$until.set('FOUR_HOURS')">4 horas</button>
          <button app-choice-chip [selected]="$until() === 'TOMORROW'" (click)="$until.set('TOMORROW')">Hasta mañana</button>
        </div>
        <p class="text-caption text-muted-foreground">{{ $shiftChange() }} es el cambio de guardia: después vuelves a quedar «sin reporte».</p>
      </div>

      @if ($status() === 'OFF_DUTY') {
        <div class="flex flex-col gap-2">
          <app-section-label>Motivo (opcional)</app-section-label>
          <div class="flex flex-wrap gap-2">
            @for (reason of reasons; track reason) {
              <button app-choice-chip [selected]="$reason() === reason" (click)="$reason.set($reason() === reason ? null : reason)">{{ reason }}</button>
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
  protected readonly reasons = REASONS;
  protected readonly options = [
    { status: 'ON_DUTY' as const, title: 'Disponible', description: 'Puedes acudir si hay una alarma.', selected: 'bg-success-muted border-success border-2', tone: 'text-success', check: 'bg-success' },
    { status: 'OFF_DUTY' as const, title: 'No disponible', description: 'No te contamos para las salidas.', selected: 'bg-muted border-foreground border-2', tone: 'text-muted-foreground', check: 'bg-foreground' },
  ];
  protected readonly $status = signal<AvailabilityStatus>('ON_DUTY');
  protected readonly $until = signal<Until>('SHIFT');
  protected readonly $reason = signal<string | null>(null);
  protected readonly $shiftChange = computed(() => this.$current()?.shiftChange ?? '08:00');
  protected readonly $buttonLabel = computed(() => {
    const until = this.$until() === 'SHIFT' ? `hasta las ${this.$shiftChange()}` : this.$until() === 'FOUR_HOURS' ? 'por 4 horas' : 'hasta mañana';
    return `Reportar ${availabilityCode(this.$status())} ${until}`;
  });

  constructor() {
    // Cada vez que se abre parte de cero, con la opción que se tocó.
    effect(() => {
      if (!this.$open()) return;
      this.$status.set(this.$initial());
      this.$until.set('SHIFT');
      this.$reason.set(null);
    });
  }

  protected report() {
    this.$report.emit({ status: this.$status(), until: this.#untilIso(), reason: this.$status() === 'OFF_DUTY' ? this.$reason() : null });
  }

  /** null = el backend usa el próximo cambio de guardia. «Hasta mañana» = el cambio de guardia de mañana. */
  #untilIso(): string | null {
    if (this.$until() === 'SHIFT') return null;
    if (this.$until() === 'FOUR_HOURS') return new Date(Date.now() + 4 * 3600_000).toISOString();
    const [h, m] = this.$shiftChange().split(':').map(Number);
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    tomorrow.setHours(h, m, 0, 0);
    return tomorrow.toISOString();
  }
}
