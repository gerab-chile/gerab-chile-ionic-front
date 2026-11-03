import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { CodeComponent, SectionLabelComponent, SegmentedComponent, SegmentedOption } from 'src/ui';
import { availabilityLabel, AvailabilityStatus } from '../../data-access';

/** Mi disponibilidad: 0-9 (disponible) o 0-8 (no disponible), vigente hasta el cambio de guardia. */
@Component({
  selector: 'app-availability-card',
  imports: [SectionLabelComponent, CodeComponent, SegmentedComponent, DatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'bg-card border-border rounded-card flex flex-col gap-3 border p-4 material:border-0 material:shadow-xs' },
  template: `
    <div class="flex items-center gap-2">
      <app-section-label class="grow">Mi disponibilidad</app-section-label>
      <span class="text-micro text-muted-foreground">Reportado {{ $reportedAt() | date: 'HH:mm' }} · app</span>
    </div>

    <div class="flex items-center gap-3.5">
      <span class="rounded-lg px-3 py-1" [class]="$available() ? 'bg-success-muted' : 'bg-muted'">
        <app-code size="xl" [tone]="$available() ? 'success' : 'muted'">{{ $label() }}</app-code>
      </span>
      <div class="flex flex-col gap-0.5">
        <b class="text-body-lg">{{ $available() ? 'Disponible' : 'No disponible' }}</b>
        <span class="text-caption text-muted-foreground">Vigente hasta las 08:00 (cambio de guardia)</span>
      </div>
    </div>

    <app-segmented label="Reportar disponibilidad" [options]="options" [value]="$value()" (valueChange)="$changed.emit($event)" />
  `,
})
export class AvailabilityCardComponent {
  readonly $value = input.required<AvailabilityStatus>({ alias: 'value' });
  readonly $reportedAt = input.required<Date>({ alias: 'reportedAt' });
  readonly $changed = output<AvailabilityStatus>({ alias: 'changed' });

  protected readonly $available = computed(() => this.$value() === 'ON_DUTY');
  protected readonly $label = computed(() => availabilityLabel(this.$value()));
  protected readonly options: SegmentedOption<AvailabilityStatus>[] = [
    { value: 'ON_DUTY', label: `${availabilityLabel('ON_DUTY')} Disponible`, tone: 'success' },
    { value: 'OFF_DUTY', label: `${availabilityLabel('OFF_DUTY')} No disponible` },
  ];
}
