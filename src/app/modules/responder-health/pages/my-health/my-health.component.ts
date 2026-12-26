import { ChangeDetectionStrategy, Component, inject, signal, viewChild } from '@angular/core';
import { registerPullToRefresh } from 'src/app/core/services/pull-to-refresh';
import { clockTime } from 'src/app/modules/dispatch/data-access/dispatch-labels';
import { decimal, MyRehabRecord, OUTCOME_LABELS, RehabOutcome, RehabVitalsReading, ResponderHealthApi, WellbeingOfferCardComponent } from 'src/app/shared/responder-health';
import { ChipComponent, EmptyStateComponent, HeadingComponent, ListSkeletonComponent, NoticeComponent, SectionLabelComponent } from 'src/ui';

/**
 * «Mi salud» (T-153 · contrato 70): los mensajes del cuerpo de los últimos 30 días y mis estadías en rehabilitación con
 * los signos que me tomaron. Es mío: después del cierre, solo yo y quien cuida la salud del cuerpo lo vemos.
 */
@Component({
  selector: 'app-my-health',
  imports: [ChipComponent, EmptyStateComponent, HeadingComponent, ListSkeletonComponent, NoticeComponent, SectionLabelComponent, WellbeingOfferCardComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-3.5' },
  template: `
    <h1 app-heading>Mi salud</h1>
    <app-wellbeing-offer-card />

    <app-section-label>Mis estadías en rehabilitación</app-section-label>
    @if ($error()) {
      <app-notice variant="warning">No pudimos cargar tus registros. Desliza hacia abajo para reintentar.</app-notice>
    } @else if ($records(); as records) {
      @for (record of records; track record.id) {
        <section class="bg-card border-border rounded-card flex flex-col gap-2 border p-4" [attr.aria-label]="title(record)">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h2 class="text-body-lg font-bold">{{ title(record) }}</h2>
            @if (record.outcome) {
              <app-chip [variant]="record.outcome === 'TO_EMS' ? 'warning' : 'neutral'">{{ outcome(record.outcome) }}</app-chip>
            } @else {
              <app-chip variant="info">En rehabilitación</app-chip>
            }
          </div>
          <p class="text-body text-muted-foreground">
            Entró a las <span class="font-mono">{{ clock(record.enteredAt) }}</span> tras {{ record.workMinutes }} min en la línea{{ record.exitedAt ? '; salió a las ' : '' }}@if (record.exitedAt) {<span class="font-mono">{{ clock(record.exitedAt) }}</span>}.{{ record.hydratedMl ? ' Hidratación: ' + record.hydratedMl + ' ml.' : '' }}
          </p>
          @for (reading of record.vitals; track reading.id) {
            <p class="text-body"><span class="font-mono">{{ reading.at ? clock(reading.at) : '' }}</span> · {{ readingText(reading) }}</p>
          } @empty {
            <p class="text-body text-muted-foreground">No te tomaron signos.</p>
          }
        </section>
      } @empty {
        <app-empty-state icon="heart-pulse" title="Sin estadías en rehabilitación" description="Cuando el mando te envíe a descansar en una emergencia, aquí quedan tus signos." />
      }
    } @else {
      <app-list-skeleton rows="2" label="Cargando tus registros…" />
    }
  `,
})
export class MyHealthComponent {
  readonly #api = inject(ResponderHealthApi);
  private readonly offers = viewChild(WellbeingOfferCardComponent);
  protected readonly $records = signal<readonly MyRehabRecord[] | null>(null);
  protected readonly $error = signal(false);

  constructor() {
    registerPullToRefresh(async () => {
      this.offers()?.reload();
      this.#load();
    });
    this.#load();
  }

  protected title(record: MyRehabRecord) {
    const day = new Date(record.enteredAt).toLocaleDateString('es-CL', { day: 'numeric', month: 'long' });
    return `${record.isDrill ? 'Simulacro S-' : 'Emergencia N° '}${record.incidentNumber} · ${day}`;
  }
  protected clock(iso: string) {
    return clockTime(iso);
  }
  protected outcome(outcome: RehabOutcome) {
    return OUTCOME_LABELS[outcome];
  }
  protected readingText(reading: RehabVitalsReading) {
    const parts: string[] = [];
    if (reading.pulseBpm != null) parts.push(`pulso ${reading.pulseBpm}`);
    if (reading.systolic != null && reading.diastolic != null) parts.push(`presión ${reading.systolic}/${reading.diastolic}`);
    if (reading.temperatureC != null) parts.push(`temp. ${decimal(reading.temperatureC)} °C`);
    if (reading.spo2 != null) parts.push(`sat. ${reading.spo2} %`);
    if (reading.respiratoryRate != null) parts.push(`resp. ${reading.respiratoryRate}`);
    const text = parts.join(' · ');
    return (text.charAt(0).toUpperCase() + text.slice(1) || 'Sin valores') + (reading.note ? ` · «${reading.note}»` : '');
  }

  #load() {
    this.$error.set(false);
    this.#api.myRehabRecords().subscribe({ next: (records) => this.$records.set(records), error: () => this.$error.set(true) });
  }
}
