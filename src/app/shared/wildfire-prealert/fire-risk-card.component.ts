import { booleanAttribute, ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { Observable } from 'rxjs';
import { ButtonComponent, ChipComponent, IconComponent, NoticeComponent, SectionLabelComponent, ToastService } from 'src/ui';
import {
  AvailabilityRequest,
  CommuneRisk,
  dayText,
  feedText,
  FireRiskLevel,
  peakText,
  prealertErrorText,
  PreventiveGuard,
  rangeText,
  RISK_CONDITION_LABELS,
  RISK_LEVEL_CHIPS,
  RISK_LEVEL_LABELS,
  RiskDay,
  whenText,
} from './wildfire-prealert';
import { WildfirePrealertApi } from './wildfire-prealert.api';
import { WildfirePrealertStore } from './wildfire-prealert.store';

type GuardCompany = PreventiveGuard['companies'][number];

/**
 * «Riesgo forestal» (contrato 55): el nivel de hoy y de mañana por comuna con la regla 30-30-30 y sus cifras. Con
 * `command` (la comandancia, `incidents:command`) suma la guardia preventiva del día: «Activar guardia preventiva»,
 * «Ahora no», «Pedir disponibilidad» y el conteo por compañía. Lee del `WildfirePrealertStore` de la pantalla. Sin
 * comunas ni guardias no se muestra; sin datos del clima dice desde cuándo, nunca «Normal».
 */
@Component({
  selector: 'app-fire-risk-card',
  imports: [ButtonComponent, ChipComponent, IconComponent, NoticeComponent, SectionLabelComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    @if ($visible()) {
      <section class="bg-card border-border rounded-card material:border-0 material:shadow-xs flex flex-col gap-3 border p-4 @2xl:col-span-2" aria-labelledby="fire-risk-title">
        <div class="flex flex-wrap items-center gap-2">
          <h2 id="fire-risk-title" class="grow"><app-section-label>Riesgo forestal</app-section-label></h2>
          @if (store.$risk()?.updatedAt; as updatedAt) {
            <span class="text-caption text-muted-foreground">Pronóstico de {{ when(updatedAt) }}</span>
          }
        </div>
        @if ($feed(); as feed) {
          <app-notice variant="warning" icon="cloud-off">{{ feed }}</app-notice>
        }
        @for (commune of store.$risk()?.communes ?? []; track commune.communeId) {
          <article class="bg-background rounded-tile flex flex-col gap-2 p-3" [attr.aria-label]="'Riesgo en ' + commune.name">
            <span class="text-body-lg font-bold">{{ commune.name }}</span>
            <div class="flex flex-wrap gap-2">
              @for (slot of slots; track slot.key) {
                @let day = commune[slot.key];
                @if (day) {
                  <app-chip [variant]="chips[day.level].variant">
                    <app-icon [name]="chips[day.level].icon" [size]="14" />{{ slot.label }}: {{ levels[day.level] }}{{ day.stale ? ' (sin actualizar)' : '' }}
                  </app-chip>
                } @else {
                  <app-chip><app-icon name="cloud-off" [size]="14" />{{ slot.label }}: sin datos</app-chip>
                }
              }
            </div>
            @if (worst(commune); as day) {
              @if (day.level !== 'NORMAL') {
                <p class="text-body">
                  {{ dayLabel(day.date) }} a las {{ day.peak.at.slice(11, 16) }}: {{ peak(day) }}.
                  <span class="text-muted-foreground">{{ conditionsText(day) }}</span>
                </p>
              }
            }
          </article>
        }

        @if (command()) {
          @for (guard of $openGuards(); track guard.id) {
            @let requested = requestedCompanies(guard);
            <article class="border-border rounded-tile flex flex-col gap-3 border p-3" [attr.aria-label]="'Guardia preventiva ' + dayLabel(guard.date)">
              <div class="flex flex-wrap items-center gap-2">
                <app-icon name="shield" [size]="20" />
                <span class="text-body-lg grow font-bold">Guardia preventiva {{ dayLabel(guard.date) }} · {{ range(guard.from, guard.to) }}</span>
                @if (guard.status === 'SUGGESTED') {
                  <app-chip variant="warning"><app-icon name="triangle-alert" [size]="14" />Sugerida</app-chip>
                } @else {
                  <app-chip variant="success"><app-icon name="circle-check" [size]="14" />{{ guard.inProgress ? 'En curso' : 'Activa' }}</app-chip>
                }
              </div>
              @if (guard.communes.length) {
                <p class="text-body text-muted-foreground">Riesgo {{ communesText(guard) }}.</p>
              }
              <ul class="flex flex-col gap-1.5" aria-label="Compañías de la guardia">
                @for (company of guard.companies; track company.companyId) {
                  <li class="text-body flex flex-wrap items-baseline gap-x-2">
                    <span class="font-bold">{{ company.name }}</span>
                    <span>mínimo {{ company.minimum }}</span>
                    @if (guard.status === 'ACTIVE') {
                      <span class="text-muted-foreground">· {{ companyCount(company) }}</span>
                      @if (company.missing) {
                        <span class="text-accent flex items-center gap-1 font-bold"><app-icon name="users" [size]="16" />faltan {{ company.missing }}</span>
                      }
                    } @else if (requested.has(company.companyId)) {
                      <span class="text-muted-foreground">· {{ answersText(company) }}</span>
                    }
                  </li>
                }
              </ul>
              <div class="flex flex-wrap gap-2">
                @if (guard.status === 'SUGGESTED') {
                  <button app-button type="button" [loading]="$busy() === 'activate:' + guard.id" [disabled]="!!$busy()" (click)="activate(guard)">
                    <app-icon name="shield-check" [size]="20" />Activar guardia preventiva
                  </button>
                }
                @if (!guard.inProgress && requested.size < guard.companies.length) {
                  <button app-button type="button" variant="tonal" [loading]="$busy() === 'ask:' + guard.id" [disabled]="!!$busy()" (click)="askAvailability(guard)">
                    <app-icon name="send" [size]="20" />Pedir disponibilidad
                  </button>
                }
                @if (guard.status === 'SUGGESTED') {
                  <button app-button type="button" variant="text" [loading]="$busy() === 'dismiss:' + guard.id" [disabled]="!!$busy()" (click)="dismiss(guard)">Ahora no</button>
                }
              </div>
            </article>
          }
        }
      </section>
    }
  `,
})
export class FireRiskCardComponent {
  protected readonly store = inject(WildfirePrealertStore);
  readonly #api = inject(WildfirePrealertApi);
  readonly #toast = inject(ToastService);

  /** La comandancia: ve y decide la guardia preventiva. */
  readonly command = input(false, { transform: booleanAttribute });

  protected readonly levels = RISK_LEVEL_LABELS;
  protected readonly chips = RISK_LEVEL_CHIPS;
  protected readonly slots = [
    { key: 'today' as const, label: 'Hoy' },
    { key: 'tomorrow' as const, label: 'Mañana' },
  ];
  protected readonly range = rangeText;
  protected readonly peak = peakText;
  protected readonly $busy = signal<string | null>(null);

  protected readonly $feed = computed(() => {
    const risk = this.store.$risk();
    return risk ? feedText(risk.status, risk.unavailableSince ?? risk.updatedAt, 'clima') : null;
  });
  /** Las guardias que siguen abiertas: las descartadas ya no piden nada. */
  protected readonly $openGuards = computed(() => this.store.$guards().filter((guard) => guard.status !== 'DISMISSED'));
  protected readonly $visible = computed(() => {
    const risk = this.store.$risk();
    if (!risk || risk.status === 'DISABLED') return this.command() && this.$openGuards().length > 0;
    return risk.communes.length > 0 || (this.command() && this.$openGuards().length > 0);
  });

  protected dayLabel(date: string): string {
    return dayText(date, this.store.$now());
  }

  protected when(iso: string): string {
    return whenText(iso, this.store.$now());
  }

  /** El día con más riesgo (mañana gana el empate: es el que pide decidir). */
  protected worst(commune: CommuneRisk): RiskDay | null {
    const order: FireRiskLevel[] = ['NORMAL', 'HIGH', 'EXTREME'];
    const { today, tomorrow } = commune;
    if (!today) return tomorrow;
    if (!tomorrow) return today;
    return order.indexOf(tomorrow.level) >= order.indexOf(today.level) ? tomorrow : today;
  }

  protected conditionsText(day: RiskDay): string {
    return `Cumple ${day.conditions.length} de 3: ${day.conditions.map((c) => RISK_CONDITION_LABELS[c].toLowerCase()).join(', ')}.`;
  }

  protected communesText(guard: PreventiveGuard): string {
    return guard.communes.map((c) => `${RISK_LEVEL_LABELS[c.level].toLowerCase()} en ${c.name}`).join(', ');
  }

  /** «4 en el cuartel · sí 6, no 1, sin responder 3». */
  protected companyCount(company: GuardCompany): string {
    return [company.atStation !== null ? `${company.atStation} en el cuartel` : null, this.answersText(company)].filter(Boolean).join(' · ');
  }

  protected answersText(company: GuardCompany): string {
    return `sí ${company.yes}, no ${company.no}, sin responder ${company.pending}`;
  }

  /** Las compañías de esta guardia a las que ya se pidió disponibilidad. */
  protected requestedCompanies(guard: PreventiveGuard): ReadonlySet<string> {
    return new Set(this.store.$requests().filter((r) => r.date === guard.date).map((r) => r.companyId));
  }

  protected activate(guard: PreventiveGuard) {
    this.#run(`activate:${guard.id}`, this.#api.activateGuard(guard, guard.companies.map((c) => ({ companyId: c.companyId, minimum: c.minimum }))), (saved) => {
      this.store.putGuard(saved as PreventiveGuard);
      this.#toast.show(`Guardia preventiva activa ${this.dayLabel(guard.date)}. Se avisó a los capitanes.`, 'success');
    });
  }

  protected dismiss(guard: PreventiveGuard) {
    this.#run(`dismiss:${guard.id}`, this.#api.dismissGuard(guard.id), (saved) => {
      this.store.putGuard(saved as PreventiveGuard);
      this.#toast.show('Guardia preventiva descartada.', 'success');
    });
  }

  /** Un pedido por cada compañía de la guardia que aún no lo tiene. */
  protected askAvailability(guard: PreventiveGuard) {
    const requested = this.requestedCompanies(guard);
    const pending = guard.companies.filter((c) => !requested.has(c.companyId));
    if (!pending.length || this.$busy()) return;
    this.$busy.set(`ask:${guard.id}`);
    let left = pending.length;
    let failed: unknown = null;
    for (const company of pending) {
      this.#api.requestAvailability({ date: guard.date, from: guard.from, to: guard.to, companyId: company.companyId, guardId: guard.id }).subscribe({
        next: (request: AvailabilityRequest) => this.store.putRequest(request),
        error: (error: unknown) => {
          failed = error;
          done();
        },
        complete: () => done(),
      });
    }
    const done = () => {
      if (--left > 0) return;
      this.$busy.set(null);
      this.store.refresh();
      if (failed) this.#toast.show(prealertErrorText(failed, 'No se pudo pedir la disponibilidad. Intenta de nuevo.'), 'error');
      else this.#toast.show(`Se pidió disponibilidad a ${pending.map((c) => c.name).join(', ')}.`, 'success');
    };
  }

  #run(key: string, call: Observable<unknown>, done: (result: unknown) => void) {
    if (this.$busy()) return;
    this.$busy.set(key);
    call.subscribe({
      next: (result) => {
        this.$busy.set(null);
        done(result);
      },
      error: (error: unknown) => {
        this.$busy.set(null);
        this.#toast.show(prealertErrorText(error), 'error');
        this.store.refresh();
      },
    });
  }
}
