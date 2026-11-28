import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { ChipComponent, IconComponent, SectionLabelComponent } from 'src/ui';
import { SpecialtyCoverageRow, VehicleRow } from '../../../../data-access';

/**
 * «Recursos sugeridos»: los carros que propone el backend (marcados los del material mínimo) y, plegados, el resto de
 * la flota con su estado. Se puede marcar cualquiera: uno ocupado, fuera de servicio o sin maquinista se despacha con
 * aviso. Los plegados que la central marca quedan a la vista, así «Dar la alarma» no se aleja.
 */
@Component({
  selector: 'app-suggested-vehicles-card',
  imports: [ChipComponent, IconComponent, SectionLabelComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'bg-card border-border rounded-card flex flex-col gap-1 border p-4', role: 'group', 'aria-label': 'Recursos sugeridos' },
  template: `
    <div class="flex items-center gap-2 pb-1">
      <app-section-label class="grow">Recursos sugeridos</app-section-label>
      @if ($ruleCode()) {
        <span class="text-caption text-muted-foreground">Regla del tipo <span class="font-mono">{{ $ruleCode() }}</span></span>
      }
    </div>
    <!-- Contrato 40: en contingencia se sugieren menos carros; se pueden marcar igual. -->
    @if ($contingency()) {
      <p class="text-body text-warning flex items-start gap-2 pb-1" role="status">
        <app-icon name="triangle-alert" [size]="18" class="mt-0.5 shrink-0" />
        {{ $contingency() }} Puedes marcar más carros si hacen falta.
      </p>
    }

    @for (row of $visible(); track row.vehicleId; let first = $first) {
      <label class="min-h-touch relative flex cursor-pointer items-center gap-3 py-2" [class.border-t]="!first" [class.border-border]="!first">
        <input type="checkbox" class="peer sr-only" [checked]="$selected().includes(row.vehicleId)" (change)="$toggleVehicle.emit(row.vehicleId)" />
        <span
          class="border-muted-foreground peer-checked:border-success peer-checked:bg-success text-background peer-focus-visible:outline-foreground flex size-6 shrink-0 items-center justify-center rounded-md border-2 peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2"
          aria-hidden="true">
          @if ($selected().includes(row.vehicleId)) {
            <app-icon name="check" [size]="16" [strokeWidth]="3" />
          }
        </span>
        <span class="text-body-lg w-14 shrink-0 font-mono">{{ row.code }}</span>
        <span class="text-body flex min-w-0 grow flex-wrap items-center gap-x-2 gap-y-1">
          {{ row.description }}
          @if (row.specialtyReason) {
            <app-chip variant="info">{{ row.specialtyReason }}</app-chip>
          }
          @if (row.contingencyReason) {
            <app-chip variant="warning">{{ row.contingencyReason }}</app-chip>
          }
          @if (row.crew; as crew) {
            <app-chip [variant]="crew.tone" dot>{{ crew.label }}</app-chip>
          }
          @if (row.status) {
            <app-chip variant="warning">{{ row.status }}</app-chip>
          }
        </span>
        <span class="text-body text-muted-foreground shrink-0 text-right font-mono">{{ row.detail }}</span>
      </label>
    } @empty {
      <p class="text-body text-muted-foreground py-2">Marca los hechos o elige la clave para sugerir carros.</p>
    }

    @for (specialty of $specialties(); track specialty.id) {
      @if (!specialty.codes.length) {
        <p class="text-body text-warning flex items-center gap-2 py-1" role="status">
          <app-icon name="triangle-alert" [size]="18" />
          {{ specialty.available ? 'Ningún carro marcado tiene ' + specialty.name + '.' : 'Sin carro de ' + specialty.name + ' disponible.' }}
        </p>
      }
    }
    @if ($missing()) {
      <p class="text-body text-warning flex items-center gap-2 py-1" role="status">
        <app-icon name="triangle-alert" [size]="18" />
        No alcanza el material mínimo: falta {{ $missing() }}.
      </p>
    }
    @if ($stationsWithoutLocation()) {
      <p class="text-caption text-muted-foreground">
        {{ $stationsWithoutLocation() === 1 ? '1 cuartel no tiene' : $stationsWithoutLocation() + ' cuarteles no tienen' }} ubicación: las distancias pueden estar incompletas.
      </p>
    }

    @if ($hiddenCount()) {
      <button type="button" class="text-body text-accent min-h-touch self-start font-bold" (click)="$showAll.set(true)">Ver otros carros ({{ $hiddenCount() }})</button>
    } @else if ($showAll()) {
      <button type="button" class="text-body text-accent min-h-touch self-start font-bold" (click)="$showAll.set(false)">Ocultar otros carros</button>
    }
  `,
})
export class SuggestedVehiclesCardComponent {
  readonly $rows = input.required<readonly VehicleRow[]>({ alias: 'rows' });
  /** ids marcados para despachar. */
  readonly $selected = input.required<readonly string[]>({ alias: 'selected' });
  /** Clave cuyo material mínimo armó la sugerencia. */
  readonly $ruleCode = input<string | null>(null, { alias: 'ruleCode' });
  /** «1 portaescala» (ya en palabras). */
  readonly $missing = input<string | null>(null, { alias: 'missing' });
  /** El texto de la contingencia («Contingencia grado 2: 1 carro en prioridad media»). */
  readonly $contingency = input<string | null>(null, { alias: 'contingency' });
  readonly $stationsWithoutLocation = input<number>(0, { alias: 'stationsWithoutLocation' });
  /** Contrato 16 · las especialidades que necesita la clave, con el carro marcado que la cubre. */
  readonly $specialties = input<readonly SpecialtyCoverageRow[]>([], { alias: 'specialties' });
  readonly $toggleVehicle = output<string>({ alias: 'toggleVehicle' });

  protected readonly $showAll = signal(false);
  protected readonly $visible = computed(() => (this.$showAll() ? this.$rows() : this.$rows().filter((row) => row.suggested || this.$selected().includes(row.vehicleId))));
  protected readonly $hiddenCount = computed(() => this.$rows().length - this.$visible().length);
}
