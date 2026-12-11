import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { HeadingComponent } from 'src/ui';
import { clock, CompanyAvailability, companySummaryLine, PERSON_TAG_SHORT, PRESENCE_SOURCE_LABELS, StationPerson } from 'src/app/modules/kiosk/data-access';

const SUMMARY: Record<CompanyAvailability['summary'], string> = {
  READY_NOW: 'bg-success-muted text-success-muted-foreground border-success',
  DELAYED: 'bg-warning-muted text-warning border-warning',
  NO_DRIVER: 'bg-primary-muted text-primary-muted-foreground border-accent',
  NO_VEHICLES: 'bg-muted text-muted-foreground border-border',
};

/**
 * Columna de una compañía en la pantalla de disponibilidad (lienzo-central/08): si sale, quiénes están en el cuartel,
 * los 0-9 fuera, los 0-8 y quién no ha reportado desde el cambio de guardia.
 */
@Component({
  selector: 'app-company-column',
  imports: [HeadingComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'bg-card border-border rounded-card flex flex-col gap-3 border p-4', role: 'region', '[attr.aria-label]': "$company().companyNumber + 'ª Compañía'" },
  template: `
    @let company = $company();
    <header class="flex items-baseline gap-2.5">
      <h2 app-heading level="card-title" class="whitespace-nowrap">{{ company.companyNumber }}ª Cía</h2>
      <span class="text-caption text-muted-foreground">
        {{ company.station?.name ?? 'Sin cuartel' }}{{ company.station?.shared ? ', compartido' : '' }} · {{ company.vehicles.length }} {{ company.vehicles.length === 1 ? 'carro' : 'carros' }}
      </span>
    </header>
    <p class="text-body rounded-tile border px-3 py-2 font-bold" [class]="$summaryClass()">{{ $summary() }}</p>

    <section class="flex flex-col gap-1" [attr.aria-label]="'En el cuartel, ' + $atStation().length">
      <p class="text-body flex items-center gap-2 font-bold">
        <span class="bg-success size-2.5 rounded-full" aria-hidden="true"></span>
        <span class="grow">En el cuartel · 0-9</span>
        <span class="text-success font-mono">{{ $atStation().length }}</span>
      </p>
      @for (person of $atStation(); track person.firefighterId) {
        <p class="bg-success-muted rounded-field text-body flex min-h-10 items-center gap-2 px-2.5">
          <span class="min-w-0 grow truncate">{{ person.name }}</span>
          @for (tag of person.tags; track tag) {
            <span class="text-micro bg-card rounded-sm px-1.5 py-0.5 font-bold">{{ short[tag] }}</span>
          }
          <!-- Contrato 63: entró con «Llegué al cuartel» de la alerta, sin PIN ni código. -->
          @if (person.checkInMethod === 'ALERT') {
            <span class="text-micro bg-card rounded-sm px-1.5 py-0.5 font-bold" title="Informado por la alerta: marcó «Llegué al cuartel» en el celular">Por alerta</span>
          }
          <span class="text-caption text-muted-foreground font-mono">{{ time(person.since) }}</span>
          @if ($canCheckOut() && person.attendanceId) {
            <button
              type="button"
              class="text-caption text-accent min-h-touch -my-2 shrink-0 rounded-sm px-1.5 font-bold whitespace-nowrap underline-offset-2 hover:underline"
              [attr.aria-label]="'Marcar salida de ' + person.name"
              (click)="$checkOut.emit(person)">
              Marcar salida
            </button>
          }
        </p>
      } @empty {
        <p class="text-caption text-muted-foreground px-2.5">Nadie en el cuartel.</p>
      }
    </section>

    <section class="flex flex-col gap-1" [attr.aria-label]="'0-9 fuera del cuartel, ' + $away().length">
      <p class="text-body flex items-center gap-2 font-bold">
        <span class="bg-info size-2.5 rounded-full" aria-hidden="true"></span>
        <span class="grow">0-9 fuera del cuartel</span>
        <span class="text-info font-mono">{{ $away().length }}</span>
      </p>
      @for (person of $away(); track person.firefighterId) {
        <p class="bg-info-muted rounded-field text-body flex min-h-10 items-center gap-2 px-2.5">
          <span class="grow truncate">{{ person.name }}</span>
          @for (tag of person.tags; track tag) {
            <span class="text-micro bg-card rounded-sm px-1.5 py-0.5 font-bold">{{ short[tag] }}</span>
          }
          <span class="text-caption text-muted-foreground">{{ source(person) }} · {{ time(person.since) }}</span>
        </p>
      } @empty {
        <p class="text-caption text-muted-foreground px-2.5">Sin 0-9 fuera del cuartel.</p>
      }
    </section>

    <footer class="border-border mt-auto flex flex-col gap-1 border-t pt-3">
      <p class="text-body flex items-center gap-2">
        <span class="bg-warning size-2.5 rounded-full" aria-hidden="true"></span>
        <span class="grow">0-8 no disponibles</span>
        <span class="text-warning font-mono">{{ $offDuty().length }}</span>
      </p>
      <p class="text-caption text-muted-foreground">{{ names($offDuty()) || 'Nadie reportado 0-8' }}</p>
      @if ($noReport().length) {
        <p class="text-caption text-warning">Sin reporte hoy: {{ names($noReport()) }}</p>
      }
    </footer>
  `,
})
export class CompanyColumnComponent {
  readonly $company = input.required<CompanyAvailability>({ alias: 'company' });
  /** «Marcar salida» para quien olvidó marcarla (availability:register). */
  readonly $canCheckOut = input(false, { alias: 'canCheckOut' });
  readonly $checkOut = output<StationPerson>({ alias: 'checkOut' });

  protected readonly short = PERSON_TAG_SHORT;
  protected readonly time = clock;
  protected readonly $summaryClass = computed(() => SUMMARY[this.$company().summary]);
  protected readonly $summary = computed(() => {
    const company = this.$company();
    return companySummaryLine(company.summary, company.readyVehicles, company.vehicles.filter((v) => v.status !== 'OUT_OF_SERVICE').length);
  });
  protected readonly $atStation = computed(() => this.#by('AT_STATION'));
  protected readonly $away = computed(() => this.#by('ON_DUTY_AWAY'));
  protected readonly $offDuty = computed(() => this.#by('OFF_DUTY'));
  protected readonly $noReport = computed(() => this.#by('NO_REPORT'));

  protected source(person: StationPerson): string {
    const label = person.source ? PRESENCE_SOURCE_LABELS[person.source] : '';
    return label.charAt(0).toUpperCase() + label.slice(1);
  }

  protected names(people: readonly StationPerson[]): string {
    return people.map((p) => p.name).join(', ');
  }

  #by(state: StationPerson['state']): StationPerson[] {
    return this.$company()
      .people.filter((p) => p.state === state)
      .sort((a, b) => (b.since ?? '').localeCompare(a.since ?? ''));
  }
}
