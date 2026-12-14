import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, input, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, EMPTY, exhaustMap, merge, Subject, tap } from 'rxjs';
import { RealtimeService } from 'src/app/core/services/realtime';
import { readApiError } from 'src/app/core/utils';
import { ButtonComponent, ChipComponent, IconComponent, NoticeComponent, SectionLabelComponent, ToastService } from 'src/ui';
import {
  clockText,
  CREW_MODE_LABELS,
  crewCountText,
  CrewForecast,
  crewForecastErrorText,
  CrewForecastVehicle,
  CrewSuggestion,
  departureText,
  driverLine,
  needsAttention,
  personDetail,
  suggestionButtonText,
  timeline,
} from './crew-forecast';
import { CrewForecastApi } from './crew-forecast.api';

type Decision = 'DISPATCH' | 'DISMISS';
/** Los ids de un intento: si se reintenta sin señal, van los mismos (el backend no despacha dos veces). */
type PendingDecision = Readonly<{ id: string; dispatchId: string | null }>;

/**
 * «Dotación prevista» (contrato 66, T-149) para la central, el oficial y la tablet de mando: por cada carro despachado
 * que no ha salido, quién viene (maquinista arriba, el resto abajo) en una línea de tiempo desde el despacho, la salida
 * prevista con su cuenta regresiva y, solo para la central, el aviso de reemplazo con «Despachar» o «Descartar».
 *
 * La cuenta regresiva corre en el front con el reloj corregido por `serverTime`; se vuelve a pedir con cada
 * `crew-forecast.updated` (60 s de respaldo). Nada bloquea: un carro sin maquinista puede salir igual.
 */
@Component({
  selector: 'app-incident-crew-forecast',
  imports: [ButtonComponent, ChipComponent, IconComponent, NoticeComponent, SectionLabelComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    @if ($vehicles().length) {
      <section class="bg-card border-border rounded-card flex flex-col gap-3 border p-3" [class.border-l-4]="$attention()" [class.border-l-alarm]="$attention()" aria-labelledby="crew-forecast-title">
        <div class="flex flex-wrap items-center gap-2">
          <app-icon name="users" [size]="20" class="shrink-0" />
          <app-section-label id="crew-forecast-title">Dotación prevista · {{ $vehicles().length }} {{ $vehicles().length === 1 ? 'carro' : 'carros' }}</app-section-label>
        </div>

        @for (vehicle of $suggested(); track vehicle.dispatchId) {
          <div class="bg-warning-muted border-alarm rounded-card flex flex-col gap-2 border p-3" role="alert">
            <p class="text-body text-foreground">{{ vehicle.suggestion!.text }}</p>
            @if ($editable()) {
              <div class="flex flex-wrap gap-2">
                <button app-button type="button" variant="alarm" [loading]="$busy() === vehicle.suggestion!.id + 'DISPATCH'" [disabled]="!!$busy()" (click)="decide(vehicle, vehicle.suggestion!, 'DISPATCH')">
                  <app-icon name="truck" [size]="18" />{{ dispatchText(vehicle.suggestion!) }}
                </button>
                <button app-button type="button" variant="outline" [loading]="$busy() === vehicle.suggestion!.id + 'DISMISS'" [disabled]="!!$busy()" (click)="decide(vehicle, vehicle.suggestion!, 'DISMISS')">Descartar</button>
              </div>
            }
          </div>
        }
        @if ($decided(); as decided) {
          <app-notice [variant]="decided.dispatched ? 'success' : 'info'" [icon]="decided.dispatched ? 'circle-check' : 'info'">{{ decided.text }}</app-notice>
        }

        @for (row of $rows(); track row.vehicle.dispatchId) {
          <article class="border-border flex flex-col gap-2 border-t pt-3" [attr.aria-label]="row.vehicle.code + ' · ' + row.departure">
            <div class="flex flex-wrap items-start gap-x-3 gap-y-1">
              <div class="flex min-w-0 grow flex-col">
                <span class="text-card-title font-mono font-bold">{{ row.vehicle.code }}</span>
                <span class="text-caption text-muted-foreground">{{ row.company }}</span>
              </div>
              <div class="flex flex-col items-end gap-1">
                <span class="text-card-title font-mono font-bold" [class]="row.departureClass">{{ row.departure }}</span>
                @if (row.vehicle.guardIncomplete) {
                  <app-chip variant="warning"><app-icon name="moon" [size]="14" />Guardia incompleta</app-chip>
                }
              </div>
            </div>

            @if (row.vehicle.status !== 'DEPARTED') {
              <div class="flex flex-col gap-1">
                <div class="text-caption text-muted-foreground relative mx-3 h-4 font-mono" aria-hidden="true">
                  @for (tick of row.timeline.ticks; track tick) {
                    <span class="absolute -translate-x-1/2" [style.left.%]="(tick / row.timeline.minutes) * 100">{{ tick }}</span>
                  }
                  <span class="absolute -right-3">{{ row.timeline.minutes }} min</span>
                </div>
                <div class="bg-background border-border h-18 rounded-lg border px-3" role="img" [attr.aria-label]="row.timelineLabel">
                  <div class="relative h-full">
                  @if (row.timeline.wait < 100) {
                    <div class="border-alarm absolute inset-y-0 border-l-2 border-dashed" [style.left.%]="row.timeline.wait" title="Espera antes de sugerir un reemplazo"></div>
                  }
                  <div class="bg-foreground absolute inset-y-0 w-0.5 opacity-60" [style.left.%]="row.timeline.now"></div>
                  @for (mark of row.timeline.marks; track mark.id) {
                    <span
                      class="text-caption absolute flex size-6 -translate-x-1/2 items-center justify-center rounded-full border-2 font-mono font-bold"
                      [class]="markClass(mark)"
                      [style.left.%]="mark.left"
                      [title]="mark.label">
                      {{ mark.letter }}
                    </span>
                  }
                  </div>
                </div>
              </div>
            }

            <p class="text-caption text-muted-foreground">{{ row.count }} · {{ modeLabels[row.vehicle.mode] }}</p>
            @if (row.vehicle.status !== 'DEPARTED') {
              <p class="text-caption flex items-center gap-1 font-bold" [class]="row.driverClass">
                <app-icon [name]="row.driver.tone === 'success' ? 'circle-check' : 'triangle-alert'" [size]="16" />{{ row.driver.text }}
              </p>
            }
            @if (row.vehicle.people.length) {
              <button app-button type="button" variant="text" class="self-start" [attr.aria-expanded]="$open().has(row.vehicle.dispatchId)" (click)="toggle(row.vehicle.dispatchId)">
                <app-icon [name]="$open().has(row.vehicle.dispatchId) ? 'chevron-up' : 'chevron-down'" [size]="18" />{{ $open().has(row.vehicle.dispatchId) ? 'Ocultar' : 'Ver' }} quiénes vienen ({{ row.vehicle.people.length }})
              </button>
              @if ($open().has(row.vehicle.dispatchId)) {
                <ul class="flex flex-col" [attr.aria-label]="'Quiénes vienen a ' + row.vehicle.code">
                  @for (person of row.vehicle.people; track person.firefighterId) {
                    <li class="border-border flex items-start gap-2 border-t py-1.5" [class.text-muted-foreground]="!person.counts">
                      <span class="text-caption mt-0.5 font-mono font-bold">{{ person.role === 'DRIVER' ? 'M' : 'V' }}</span>
                      <div class="flex min-w-0 flex-col">
                        <span class="text-body font-bold">{{ person.name }}</span>
                        <span class="text-caption text-muted-foreground">{{ detail(person) }}</span>
                      </div>
                    </li>
                  }
                </ul>
              }
            }
          </article>
        }

        <div class="text-caption text-muted-foreground flex flex-wrap items-center gap-x-4 gap-y-1">
          <span class="flex items-center gap-1.5"><span class="bg-alarm size-3 rounded-full" aria-hidden="true"></span>M · Maquinista</span>
          <span class="flex items-center gap-1.5"><span class="bg-info size-3 rounded-full" aria-hidden="true"></span>V · En camino</span>
          <span class="flex items-center gap-1.5"><span class="bg-success size-3 rounded-full" aria-hidden="true"></span>V · Ya en el cuartel</span>
          <span class="flex items-center gap-1.5"><span class="border-alarm h-3 border-l-2 border-dashed" aria-hidden="true"></span>Espera {{ $data()!.waitMinutes }} min</span>
        </div>
        <p class="text-caption text-muted-foreground">{{ $data()!.sourcesText }}</p>
        @if ($data()!.people.unassigned.length; as unassigned) {
          <p class="text-caption text-muted-foreground">{{ unassigned === 1 ? '1 persona viene' : unassigned + ' personas vienen' }} a un cuartel sin carro pendiente.</p>
        }
      </section>
    }
  `,
})
export class IncidentCrewForecastComponent {
  readonly #api = inject(CrewForecastApi);
  readonly #toast = inject(ToastService);
  readonly #reload = new Subject<void>();

  readonly $incidentId = input.required<string>({ alias: 'incidentId' });
  /** Con la emergencia cerrada (o sin `dispatch-center:operate`), solo se lee. */
  readonly $editable = input(true, { alias: 'editable' });

  protected readonly $data = signal<CrewForecast | null>(null);
  protected readonly $busy = signal<string | null>(null);
  protected readonly $open = signal<ReadonlySet<string>>(new Set());
  protected readonly $decided = signal<Readonly<{ text: string; dispatched: boolean }> | null>(null);
  protected readonly modeLabels = CREW_MODE_LABELS;
  /** Diferencia entre el reloj del backend y el del equipo (ms). */
  readonly #skew = signal(0);
  readonly #tick = signal(Date.now());
  readonly #id = signal<string | null>(null);
  readonly #pending = new Map<string, PendingDecision>();

  protected readonly $now = computed(() => this.#tick() + this.#skew());
  protected readonly $vehicles = computed(() => this.$data()?.vehicles ?? []);
  protected readonly $suggested = computed(() => this.$vehicles().filter((vehicle) => !!vehicle.suggestion));
  protected readonly $attention = computed(() => this.$vehicles().some(needsAttention));
  protected readonly $rows = computed(() => {
    const now = this.$now();
    const wait = this.$data()?.waitMinutes ?? 6;
    return this.$vehicles().map((vehicle) => {
      const line = timeline(vehicle, wait, now);
      const driver = driverLine(vehicle, now);
      const departure = departureText(vehicle, now);
      return {
        vehicle,
        company: [vehicle.company ? `${vehicle.company.number}.ª Cía` : null, vehicle.station.name].filter(Boolean).join(' · '),
        departure,
        departureClass: vehicle.status === 'DEPARTED' || vehicle.status === 'READY' ? 'text-success' : needsAttention(vehicle) ? 'text-warning' : 'text-foreground',
        timeline: line,
        timelineLabel: `${vehicle.code}: ${line.marks.map((mark) => mark.label).join('; ') || 'nadie viene todavía'}`,
        count: crewCountText(vehicle),
        driver,
        driverClass: driver.tone === 'success' ? 'text-success' : driver.tone === 'critical' ? 'text-destructive' : 'text-warning',
      };
    });
  });

  constructor() {
    const realtime = inject(RealtimeService);
    const ticks = realtime.watch({ rooms: () => [this.#id() ? `incident:${this.#id()}` : ''], types: ['crew-forecast.updated'], pollMs: 60_000 });
    merge(ticks, this.#reload)
      .pipe(
        exhaustMap(() => {
          const id = this.#id();
          if (!id) return EMPTY;
          return this.#api.forecast(id).pipe(
            tap((data) => this.#apply(data)),
            // Sin permiso o sin señal: queda como estaba.
            catchError(() => EMPTY),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe();
    // La cuenta regresiva: un segundo, solo mientras hay algo que contar.
    const timer = setInterval(() => {
      if (this.$vehicles().some((vehicle) => vehicle.status !== 'DEPARTED')) this.#tick.set(Date.now());
    }, 1000);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
    effect(() => {
      const id = this.$incidentId();
      untracked(() => {
        this.#id.set(id);
        this.$data.set(null);
        this.$decided.set(null);
        this.$open.set(new Set());
        this.#pending.clear();
        this.#reload.next();
      });
    });
  }

  protected decide(vehicle: CrewForecastVehicle, suggestion: CrewSuggestion, decision: Decision) {
    if (this.$busy()) return;
    const key = suggestion.id + decision;
    let pending = this.#pending.get(key);
    if (!pending) {
      pending = { id: crypto.randomUUID(), dispatchId: decision === 'DISPATCH' ? crypto.randomUUID() : null };
      this.#pending.set(key, pending);
    }
    this.$busy.set(key);
    this.#api
      .decide(this.#id()!, suggestion.id, decision === 'DISPATCH' ? { id: pending.id, decision, dispatchId: pending.dispatchId } : { id: pending.id, decision })
      .subscribe({
        next: (result) => {
          this.#pending.delete(key);
          this.$busy.set(null);
          this.#apply(result.forecast);
          const company = suggestion.vehicle.company ? ` de la ${suggestion.vehicle.company.number}.ª Cía` : '';
          const at = clockText(result.decidedAt);
          this.$decided.set(
            decision === 'DISPATCH'
              ? { dispatched: true, text: `${suggestion.vehicle.code}${company} despachado como reemplazo de ${vehicle.code} a las ${at}. ${vehicle.code} sigue despachado. Queda en la bitácora.` }
              : { dispatched: false, text: `Sugerencia descartada a las ${at}. ${vehicle.code} saldrá cuando junte su dotación. Queda en la bitácora.` },
          );
          this.#toast.show(decision === 'DISPATCH' ? `${suggestion.vehicle.code} despachado.` : 'Sugerencia descartada.', 'success');
        },
        error: (error: unknown) => {
          this.$busy.set(null);
          const { status } = readApiError(error);
          // Sin señal se reintenta con los mismos ids; cualquier otra respuesta los descarta.
          if (status !== 0 && status !== -1) this.#pending.delete(key);
          this.#toast.show(crewForecastErrorText(error, 'No se pudo registrar. Inténtalo de nuevo.'), 'error');
          this.#reload.next();
        },
      });
  }

  protected toggle(dispatchId: string) {
    this.$open.update((ids) => {
      const next = new Set(ids);
      if (next.has(dispatchId)) next.delete(dispatchId);
      else next.add(dispatchId);
      return next;
    });
  }

  protected dispatchText(suggestion: CrewSuggestion) {
    return suggestionButtonText(suggestion);
  }

  protected detail(person: CrewForecastVehicle['people'][number]) {
    return personDetail(person);
  }

  protected markClass(mark: ReturnType<typeof timeline>['marks'][number]): string {
    const place = mark.driver ? 'top-1.5' : 'bottom-1.5';
    if (!mark.counts) return `${place} bg-muted text-muted-foreground border-dashed border-inactive`;
    if (mark.driver) return `${place} bg-alarm text-alarm-foreground ${mark.here ? 'border-foreground' : 'border-card'}`;
    return `${place} ${mark.here ? 'bg-success border-foreground' : 'bg-info border-card'} text-card`;
  }

  #apply(data: CrewForecast) {
    // Un 304 entrega el mismo cuerpo de antes: su `serverTime` es viejo y no sirve para corregir el reloj.
    if (data !== this.$data()) {
      const skew = new Date(data.serverTime).getTime() - Date.now();
      if (Number.isFinite(skew) && Math.abs(skew) < 3_600_000) this.#skew.set(skew);
    }
    this.$data.set(data);
    this.#tick.set(Date.now());
  }
}
