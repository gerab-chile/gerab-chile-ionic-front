import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { ButtonComponent, CheckboxComponent } from 'src/ui';
import { clockTime, DispatchDetail, IncidentEvent } from '../../../data-access';

export type EventInput = Readonly<{ text: string; important: boolean; reportedByVehicleId: string | null }>;

const ORIGIN: Record<string, string> = { DISPATCH_CENTER: 'central', VEHICLE_TABLET: 'tablet', OFFICER: 'oficial', SYSTEM: 'automático' };

/**
 * Bitácora de la emergencia (escritorio-01): lo más nuevo arriba, con estilo por categoría (crítico, hito, automático,
 * nota), quién informa y quién registra. Abajo, «Registrar lo informado por radio» con «Informa» y «Dato crítico».
 * «Toma de datos» y «Radio» llegan con M7 y M6.
 */
@Component({
  selector: 'app-event-log',
  imports: [ButtonComponent, CheckboxComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'bg-card border-border rounded-card flex min-h-80 flex-col border' },
  template: `
    <div class="border-border flex gap-5 border-b px-4 pt-3" role="tablist" aria-label="Registro de la emergencia">
      <span class="text-body border-accent border-b-2 pb-2 font-bold" role="tab" aria-selected="true">Bitácora</span>
      <span class="text-body text-inactive pb-2" role="tab" aria-selected="false" aria-disabled="true" title="Próximamente">Toma de datos</span>
      <span class="text-body text-inactive pb-2" role="tab" aria-selected="false" aria-disabled="true" title="Próximamente">Radio</span>
    </div>

    <ol class="flex min-h-0 grow flex-col gap-2 overflow-y-auto px-4 py-3" aria-live="polite" aria-label="Bitácora">
      @for (event of $events(); track event.id) {
        <li class="flex items-start gap-3 rounded-lg border px-3 py-2.5" [class]="boxOf(event)">
          <span class="text-body text-muted-foreground shrink-0 pt-px font-mono">{{ time(event.occurredAt) }}</span>
          <span class="flex min-w-0 flex-col gap-0.5">
            <span class="text-body" [class.font-bold]="event.category === 'CRITICAL'">
              @if (event.category === 'CRITICAL') {
                CRÍTICO ·
              }
              @if (event.amendsEventId) {
                <span class="text-muted-foreground">Corrección ·</span>
              }
              {{ event.text }}
            </span>
            <span class="text-caption text-muted-foreground">{{ metaOf(event) }}</span>
          </span>
        </li>
      } @empty {
        <li class="text-body text-muted-foreground">Sin registros todavía.</li>
      }
    </ol>

    <form class="bg-muted border-border flex flex-col gap-2 border-t px-4 py-3" (submit)="$event.preventDefault(); submit()">
      <label class="sr-only" for="event-text">Registrar lo informado por radio en la emergencia {{ $incidentNumber() }}</label>
      <input
        id="event-text"
        class="rounded-field bg-card text-body-lg focus:border-foreground min-h-12 w-full border-2 border-accent px-3.5 placeholder:text-muted-foreground focus:ring-0"
        autocomplete="off"
        [placeholder]="'Registrar lo informado por radio en emergencia ' + $incidentNumber() + '…'"
        [value]="$text()"
        [disabled]="!$canRecord()"
        (input)="$text.set($any($event.target).value)" />
      <div class="flex flex-wrap items-center gap-3">
        <label class="text-body text-muted-foreground flex items-center gap-2" for="event-reporter">
          Informa
          <select id="event-reporter" class="rounded-field bg-card text-body min-h-11 border px-2 font-mono" [value]="$reporter()" (change)="$reporter.set($any($event.target).value)">
            <option value="">—</option>
            @for (dispatch of $dispatches(); track dispatch.vehicleId) {
              <option [value]="dispatch.vehicleId">{{ dispatch.vehicleCode }}</option>
            }
          </select>
        </label>
        <app-checkbox [(checked)]="$important"><span class="text-warning font-bold">Dato crítico</span></app-checkbox>
        <span class="grow"></span>
        <button app-button variant="inverse" type="submit" [loading]="$sending()" [disabled]="!$text().trim() || !$canRecord()">Registrar</button>
      </div>
    </form>
  `,
})
export class EventLogComponent {
  readonly $events = input.required<readonly IncidentEvent[]>({ alias: 'events' });
  readonly $dispatches = input<readonly DispatchDetail[]>([], { alias: 'dispatches' });
  readonly $incidentNumber = input.required<number>({ alias: 'incidentNumber' });
  readonly $sending = input<boolean>(false, { alias: 'sending' });
  readonly $canRecord = input<boolean>(true, { alias: 'canRecord' });
  readonly $record = output<EventInput>({ alias: 'record' });

  protected readonly time = clockTime;
  protected readonly $text = signal('');
  protected readonly $reporter = signal('');
  protected readonly $important = signal(false);
  protected readonly $hasText = computed(() => this.$text().trim().length > 0);

  /** La página llama a esto cuando el registro quedó guardado. */
  clear() {
    this.$text.set('');
    this.$important.set(false);
  }

  protected submit() {
    const text = this.$text().trim();
    if (!text || this.$sending()) return;
    this.$record.emit({ text, important: this.$important(), reportedByVehicleId: this.$reporter() || null });
  }

  protected boxOf(event: IncidentEvent): string {
    if (event.category === 'CRITICAL') return 'bg-warning-muted border-warning';
    if (event.category === 'MILESTONE') return 'bg-success-muted border-success/40';
    return 'bg-background border-border';
  }

  /** «informa J-1 · registra Op. María Soto (central)». */
  protected metaOf(event: IncidentEvent): string {
    const parts: string[] = [];
    if (event.reportedBy) parts.push(`informa ${event.reportedBy.vehicleCode}`);
    if (event.radioCode) parts.push(`${event.radioCode.code} ${event.radioCode.name}`);
    const origin = ORIGIN[event.origin] ?? event.origin;
    parts.push(event.author ? `registra ${event.author.name} (${origin})` : origin);
    return parts.join(' · ');
  }
}
