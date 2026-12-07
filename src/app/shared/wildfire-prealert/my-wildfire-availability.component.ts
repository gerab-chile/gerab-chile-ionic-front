import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, EMPTY, exhaustMap } from 'rxjs';
import { RealtimeService } from 'src/app/core/services/realtime';
import { ButtonComponent, ChipComponent, IconComponent, ToastService } from 'src/ui';
import { ANSWER_LABELS, AvailabilityAnswer, dayText, MyAvailabilityRequest, prealertErrorText, rangeText, timeText } from './wildfire-prealert';
import { WildfirePrealertApi } from './wildfire-prealert.api';

/**
 * «Mañana hay riesgo extremo. ¿Puedes estar disponible de 12:00 a 20:00?» en el inicio del voluntario (contrato 55), con
 * «Sí, puedo» y «No puedo» en un toque. La respuesta se puede cambiar hasta la hora de inicio. Sin pedidos abiertos no se
 * muestra nada. También responde el push (`answer`), con las mismas reglas.
 */
@Component({
  selector: 'app-my-wildfire-availability',
  imports: [ButtonComponent, ChipComponent, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    @for (request of $open(); track request.id) {
      <section class="bg-card border-warning rounded-card flex flex-col gap-3 border-2 p-4 @2xl:col-span-2" [attr.aria-labelledby]="'wf-req-' + request.id">
        <div class="flex items-start gap-3">
          <span class="bg-warning text-background rounded-tile flex size-10 shrink-0 items-center justify-center"><app-icon name="flame" [size]="22" /></span>
          <div class="flex grow flex-col gap-1">
            <h2 class="text-body-lg font-bold" [id]="'wf-req-' + request.id">{{ request.text }}</h2>
            <p class="text-body text-muted-foreground">{{ request.companyName }} · {{ day(request.date) }} de {{ range(request.from, request.to) }}</p>
          </div>
        </div>
        @if (request.answer; as answer) {
          <p class="text-body flex flex-wrap items-center gap-2">
            <app-chip [variant]="answer === 'YES' ? 'success' : 'neutral'">
              <app-icon [name]="answer === 'YES' ? 'circle-check' : 'x'" [size]="14" />Respondiste «{{ labels[answer] }}»
            </app-chip>
            @if (request.answeredAt) {
              <span class="text-caption text-muted-foreground">a las {{ time(request.answeredAt) }}. Puedes cambiarla hasta las {{ request.from.slice(0, 5) }}.</span>
            }
          </p>
        }
        <div class="grid grid-cols-2 gap-2">
          <button app-button type="button" size="lg" [variant]="request.answer === 'YES' ? 'primary' : 'tonal'" [attr.aria-pressed]="request.answer === 'YES'" [loading]="$busy() === request.id + 'YES'" [disabled]="!!$busy()" (click)="answer(request, 'YES')">
            <app-icon name="circle-check" [size]="20" />Sí, puedo
          </button>
          <button app-button type="button" size="lg" [variant]="request.answer === 'NO' ? 'primary' : 'tonal'" [attr.aria-pressed]="request.answer === 'NO'" [loading]="$busy() === request.id + 'NO'" [disabled]="!!$busy()" (click)="answer(request, 'NO')">
            <app-icon name="x" [size]="20" />No puedo
          </button>
        </div>
      </section>
    }
  `,
})
export class MyWildfireAvailabilityComponent {
  readonly #api = inject(WildfirePrealertApi);
  readonly #toast = inject(ToastService);
  readonly #realtime = inject(RealtimeService);

  protected readonly labels = ANSWER_LABELS;
  protected readonly range = rangeText;
  protected readonly time = timeText;
  protected readonly $busy = signal<string | null>(null);
  readonly #requests = signal<readonly MyAvailabilityRequest[]>([]);
  protected readonly $open = computed(() => this.#requests().filter((request) => request.open));

  constructor() {
    this.#realtime
      .watch({ rooms: () => [this.#realtime.tenantRoom()], types: ['wildfire-prealert.updated'], pollMs: 120_000 })
      .pipe(
        exhaustMap(() => this.#api.myRequests().pipe(catchError(() => EMPTY))),
        takeUntilDestroyed(),
      )
      .subscribe((requests) => this.#requests.set(requests));
  }

  /** Al deslizar hacia abajo. */
  reload() {
    this.#api.myRequests().subscribe({ next: (requests) => this.#requests.set(requests), error: () => undefined });
  }

  protected day(date: string): string {
    return dayText(date);
  }

  protected answer(request: MyAvailabilityRequest, answer: AvailabilityAnswer) {
    if (this.$busy() || request.answer === answer) return;
    this.$busy.set(request.id + answer);
    this.#api.answer(request.id, answer).subscribe({
      next: (saved) => {
        this.$busy.set(null);
        this.#requests.update((list) => list.map((r) => (r.id === saved.id ? saved : r)));
        this.#toast.show(answer === 'YES' ? 'Gracias. Quedaste disponible para la guardia preventiva.' : 'Listo. Avisaste que no puedes.', 'success');
      },
      error: (error: unknown) => {
        this.$busy.set(null);
        this.#toast.show(prealertErrorText(error, 'No se pudo guardar tu respuesta. Intenta de nuevo.'), 'error');
        this.reload();
      },
    });
  }
}
