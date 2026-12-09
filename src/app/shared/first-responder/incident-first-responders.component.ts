import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, EMPTY, exhaustMap, merge, Subject, tap } from 'rxjs';
import { RealtimeService } from 'src/app/core/services/realtime';
import { readApiError } from 'src/app/core/utils';
import { ButtonComponent, ChipComponent, ConfirmService, IconComponent, SectionLabelComponent, ToastService } from 'src/ui';
import {
  CALL_STATUS_LABELS,
  CLOSE_REASON_LABELS,
  FIRST_RESPONDER_RANGES,
  firstResponderErrorText,
  FirstResponderPerson,
  IncidentFirstResponders,
  metersText,
  personDetail,
  RESPONSE_LABELS,
} from './first-responder';
import { FirstResponderApi } from './first-responder.api';

/** «Avisar a más» sin radio: 500 m más, hasta 3.000 m (lo mismo que hace el backend). */
const MORE_METERS = 500;

/**
 * «Primeros respondedores» de una emergencia (contrato 60) para la central, el oficial y la tablet de mando: quién va, a
 * qué distancia y en cuántos minutos a pie, si lleva DEA y cuándo llegó; «Avisar a primeros respondedores», «Avisar a
 * más» (+500 m) y «Cancelar». Solo salen los nombres de quienes respondieron. Se pide con cada
 * `first-responder.updated` de la sala de la emergencia (60 s de respaldo). Su punto y su recorrido van al mapa por el
 * contrato 57, con «PR».
 *
 * Si el cuerpo no lo tiene encendido, «Avisar» lo dice una vez y se oculta.
 */
@Component({
  selector: 'app-incident-first-responders',
  imports: [ButtonComponent, ChipComponent, IconComponent, SectionLabelComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    @if ($data(); as data) {
      @if (data.callId) {
        <section class="bg-card border-border rounded-card flex flex-col gap-2 border p-3" [class.border-l-4]="data.status !== 'CLOSED'" [class.border-l-info]="data.status !== 'CLOSED'" aria-labelledby="first-responders-title" aria-live="polite">
          <div class="flex flex-wrap items-center gap-2">
            <app-icon name="heart-pulse" [size]="20" class="text-info shrink-0" />
            <app-section-label id="first-responders-title">Primeros respondedores · {{ $goingCount() }} {{ data.status === 'CLOSED' ? ($goingCount() === 1 ? 'fue' : 'fueron') : $goingCount() === 1 ? 'va' : 'van' }}</app-section-label>
            <span class="grow"></span>
            <app-chip [variant]="data.status === 'CLOSED' ? 'neutral' : data.status === 'ENOUGH' ? 'success' : 'info'">{{ statusLabels[data.status!] }}</app-chip>
          </div>
          <p class="text-caption text-muted-foreground">{{ $summary() }}</p>
          @if ($people().length) {
            <ul class="flex flex-col" aria-label="Quiénes respondieron">
              @for (person of $people(); track person.firefighterId) {
                <li class="border-border flex items-start gap-2 border-t py-1.5">
                  <app-icon [name]="icon(person)" [size]="20" class="mt-0.5 shrink-0" [class]="person.response === 'NOT_AVAILABLE' || person.leftAt ? 'text-muted-foreground' : 'text-info'" />
                  <div class="flex min-w-0 flex-col">
                    <span class="text-body"><b>{{ person.name }}</b> · {{ responseLabels[person.response] }}</span>
                    <span class="text-caption text-muted-foreground">{{ detail(person) }}</span>
                  </div>
                </li>
              }
            </ul>
          } @else if (data.status !== 'CLOSED') {
            <p class="text-body text-muted-foreground" role="status">Nadie ha respondido todavía.</p>
          }
          @if ($editable() && data.status !== 'CLOSED') {
            <div class="flex flex-wrap gap-2">
              @if ($canMore()) {
                <button app-button type="button" variant="tonal" [loading]="$busy() === 'notify'" (click)="notify()"><app-icon name="radio-tower" [size]="18" />Avisar a más · {{ meters($nextRadius()) }}</button>
              }
              <button app-button type="button" variant="text" [loading]="$busy() === 'cancel'" (click)="cancel()"><app-icon name="x" [size]="18" />Cancelar aviso</button>
            </div>
          }
        </section>
      } @else if ($editable() && !$disabled()) {
        <button app-button type="button" variant="outline" class="self-start" [loading]="$busy() === 'notify'" (click)="notify()">
          <app-icon name="heart-pulse" [size]="20" />Avisar a primeros respondedores
        </button>
      }
    }
  `,
})
export class IncidentFirstRespondersComponent {
  readonly #api = inject(FirstResponderApi);
  readonly #toast = inject(ToastService);
  readonly #confirm = inject(ConfirmService);
  readonly #reload = new Subject<void>();

  readonly $incidentId = input.required<string>({ alias: 'incidentId' });
  /** Con la emergencia cerrada, solo se lee. */
  readonly $editable = input(true, { alias: 'editable' });

  protected readonly $data = signal<IncidentFirstResponders | null>(null);
  protected readonly $busy = signal<'notify' | 'cancel' | null>(null);
  /** El cuerpo no lo tiene encendido (409 FIRST_RESPONDER_DISABLED): no se ofrece de nuevo. */
  protected readonly $disabled = signal(false);
  protected readonly statusLabels = CALL_STATUS_LABELS;
  protected readonly responseLabels = RESPONSE_LABELS;
  /** Un id por intento de «Avisar»: si se reintenta sin señal, el backend no manda dos rondas. */
  #notifyId: string | null = null;
  /** El id ya recibido (el input no existe todavía en el constructor). */
  readonly #id = signal<string | null>(null);

  /** Los que van primero; los que no pueden, al final. */
  protected readonly $people = computed(() =>
    [...(this.$data()?.people ?? [])].sort((a, b) => rank(a) - rank(b) || (a.distanceM ?? 1e9) - (b.distanceM ?? 1e9) || a.respondedAt.localeCompare(b.respondedAt)),
  );
  protected readonly $goingCount = computed(() => (this.$data()?.people ?? []).filter((person) => person.response !== 'NOT_AVAILABLE' && !person.leftAt).length);
  protected readonly $nextRadius = computed(() => Math.min((this.$data()?.radiusMeters ?? 1000) + MORE_METERS, FIRST_RESPONDER_RANGES.radiusMeters[1]));
  protected readonly $canMore = computed(() => (this.$data()?.radiusMeters ?? 0) < FIRST_RESPONDER_RANGES.radiusMeters[1]);
  /** «1.000 m · 8 avisados · bastan 2 · automático por la clave · desde 14:30» o el cierre. */
  protected readonly $summary = computed(() => {
    const data = this.$data();
    if (!data?.callId) return '';
    const clock = (iso: string) => new Date(iso).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', hour12: false });
    const parts = [
      data.radiusMeters ? metersText(data.radiusMeters) : null,
      `${data.notified} ${data.notified === 1 ? 'avisado' : 'avisados'}`,
      data.rounds > 1 ? `${data.rounds} rondas` : null,
      data.enough ? `bastan ${data.enough}` : null,
      data.origin === 'AUTO' ? 'automático por la clave' : 'avisado a mano',
      data.openedAt ? `desde ${clock(data.openedAt)}` : null,
    ];
    if (data.status === 'CLOSED') parts.push(`${data.closeReason ? CLOSE_REASON_LABELS[data.closeReason] : 'cerrado'}${data.closedAt ? ' ' + clock(data.closedAt) : ''}`);
    return parts.filter(Boolean).join(' · ');
  });

  constructor() {
    const realtime = inject(RealtimeService);
    const ticks = realtime.watch({ rooms: () => [this.#id() ? `incident:${this.#id()}` : ''], types: ['first-responder.updated'], pollMs: 60_000 });
    merge(ticks, this.#reload)
      .pipe(
        exhaustMap(() => {
          const id = this.#id();
          if (!id) return EMPTY;
          return this.#api.incident(id).pipe(
            tap((data) => this.$data.set(data)),
            // Sin permiso o sin señal: queda como estaba.
            catchError(() => EMPTY),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe();
    // Otra emergencia en la misma pantalla (la central): se limpia y se vuelve a pedir.
    effect(() => {
      const id = this.$incidentId();
      untracked(() => {
        this.#id.set(id);
        this.$data.set(null);
        this.$disabled.set(false);
        this.#notifyId = null;
        this.#reload.next();
      });
    });
  }

  protected notify() {
    if (this.$busy()) return;
    const data = this.$data();
    const more = !!data?.callId;
    this.#notifyId ??= crypto.randomUUID();
    this.$busy.set('notify');
    this.#api.notify(this.#id()!, this.#notifyId, more ? this.$nextRadius() : null).subscribe({
      next: (next) => {
        this.#notifyId = null;
        this.$busy.set(null);
        this.$data.set(next);
        this.#toast.show(more ? `Avisamos a más primeros respondedores, hasta ${metersText(next.radiusMeters ?? this.$nextRadius())}.` : 'Avisamos a los primeros respondedores cercanos.', 'success');
      },
      error: (error: unknown) => {
        this.$busy.set(null);
        const { status, code } = readApiError(error);
        if (status !== 0 && status !== -1) this.#notifyId = null;
        if (code === 'FIRST_RESPONDER_DISABLED') this.$disabled.set(true);
        this.#toast.show(firstResponderErrorText(error, 'No se pudo avisar. Inténtalo de nuevo.'), 'error');
        this.#reload.next();
      },
    });
  }

  protected async cancel() {
    const confirmed = await this.#confirm.ask({
      title: 'Cancelar el aviso',
      message: 'A los que no respondieron se les cierra la pantalla, y los que van dejan de compartir su ubicación. Úsalo si fue un error o ya no hace falta.',
      confirmText: 'Cancelar aviso',
      destructive: true,
    });
    if (!confirmed) return;
    this.$busy.set('cancel');
    this.#api.cancel(this.#id()!).subscribe({
      next: (next) => {
        this.$busy.set(null);
        this.$data.set(next);
        this.#toast.show('Aviso a primeros respondedores cancelado.', 'success');
      },
      error: (error: unknown) => {
        this.$busy.set(null);
        this.#toast.show(firstResponderErrorText(error, 'No se pudo cancelar. Inténtalo de nuevo.'), 'error');
        this.#reload.next();
      },
    });
  }

  protected icon(person: FirstResponderPerson): string {
    if (person.response === 'NOT_AVAILABLE') return 'ban';
    if (person.leftAt) return 'log-out';
    if (person.arrivedAt) return 'map-pin-check';
    return person.withAed ? 'heart-pulse' : 'footprints';
  }

  protected detail(person: FirstResponderPerson) {
    return personDetail(person);
  }

  protected meters(value: number) {
    return metersText(value);
  }
}

function rank(person: FirstResponderPerson): number {
  if (person.response === 'NOT_AVAILABLE') return 3;
  if (person.leftAt) return 2;
  return person.arrivedAt ? 0 : 1;
}
