import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { CodeComponent, SectionLabelComponent, SegmentedComponent, SegmentedOption, SKELETONS} from 'src/ui';
import { Availability, availabilityCode, AvailabilityStatus } from 'src/app/modules/alerts/data-access';

const CHANNEL: Record<string, string> = { KIOSK: 'marcador', RADIO: 'radio', PHONE: 'teléfono', WHATSAPP: 'WhatsApp', APP: 'app' };

/**
 * Mi disponibilidad: 0-9 (disponible) o 0-8 (no disponible), vigente hasta el cambio de guardia.
 * Elegir la otra opción abre la hoja «Disponibilidad» (*-05) para decir hasta cuándo; nada se reporta sin confirmar.
 */
@Component({
  selector: 'app-availability-card',
  imports: [...SKELETONS, SectionLabelComponent, CodeComponent, SegmentedComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'bg-card border-border rounded-card flex flex-col gap-3 border p-4 material:border-0 material:shadow-xs' },
  template: `
    @let current = $availability();
    <div class="flex items-center gap-2">
      <app-section-label class="grow">Mi disponibilidad</app-section-label>
      @if (current?.reportedAt) {
        <span class="text-micro text-muted-foreground">Reportado {{ time(current!.reportedAt!) }} · {{ channelLabel(current!.source) }}</span>
      }
    </div>

    @if (current) {
      <div class="flex items-center gap-3.5">
        <span class="rounded-lg px-3 py-1" [class]="$available() ? 'bg-success-muted' : 'bg-muted'">
          <app-code size="xl" [tone]="$available() ? 'success' : 'muted'">{{ current.status ? code(current.status) : '—' }}</app-code>
        </span>
        <div class="flex flex-col gap-0.5">
          <b class="text-body-lg">{{ current.status === null ? 'Sin reporte' : $available() ? 'Disponible' : 'No disponible' }}</b>
          <span class="text-caption text-muted-foreground">
            @if (current.atStation; as atStation) {
              En el cuartel desde las {{ time(atStation.since) }} · {{ atStation.name }}
            } @else if (current.validUntil) {
              Vigente hasta las {{ time(current.validUntil) }} (cambio de guardia)
            } @else {
              Reporta si puedes acudir hasta el cambio de guardia ({{ current.shiftChangeTime }})
            }
          </span>
        </div>
      </div>

      <!-- Se recrea con cada objeto nuevo: al cancelar la hoja, el selector vuelve a lo reportado. -->
      @for (reported of [current]; track reported) {
        <app-segmented label="Reportar disponibilidad" [options]="options" [value]="reported.status ?? $none" (valueChange)="$changed.emit($event)" />
      }
    } @else {
      <div class="flex flex-col gap-3" role="status">
        <span class="sr-only">Cargando tu disponibilidad…</span>
        <app-skeleton size="xs" class="w-1/2" />
        <app-skeleton size="sm" shape="pill" />
      </div>
    }
  `,
})
export class AvailabilityCardComponent {
  readonly $availability = input.required<Availability | null>({ alias: 'availability' });
  /** Se eligió la otra opción: la página abre la hoja para confirmar. */
  readonly $changed = output<AvailabilityStatus>({ alias: 'changed' });

  protected readonly code = availabilityCode;
  protected readonly $available = computed(() => this.$availability()?.status === 'ON_DUTY');
  /** Sin reporte: ninguna opción marcada. */
  protected readonly $none = '' as AvailabilityStatus;
  protected readonly options: SegmentedOption<AvailabilityStatus>[] = [
    { value: 'ON_DUTY', label: `${availabilityCode('ON_DUTY')} Disponible`, tone: 'success' },
    { value: 'OFF_DUTY', label: `${availabilityCode('OFF_DUTY')} No disponible` },
  ];

  protected time(iso: string): string {
    return new Date(iso).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', hour12: false });
  }

  protected channelLabel(source: string | null): string {
    return CHANNEL[source ?? ''] ?? 'app';
  }
}
