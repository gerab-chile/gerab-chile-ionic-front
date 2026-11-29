import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, EMPTY, finalize, Observable, switchMap } from 'rxjs';
import { RealtimeService } from 'src/app/core/services/realtime';
import {
  activeShifts,
  guardClock,
  guardCount,
  guardHours,
  MyNightGuards,
  NightGuard,
  NightGuardActions,
  NightGuardApi,
  NightGuardCoverRequest,
  NightGuardReasonKind,
  NightGuardReasonSheetComponent,
  nightName,
} from 'src/app/shared/night-guard';
import { ButtonComponent, ChipComponent, IconComponent, SectionLabelComponent } from 'src/ui';

/** El celular no entra a las salas del cuerpo ni del cuartel: vuelve a pedir cada minuto y después de cada acción. */
const REFRESH_MS = 60_000;
/** Cuántas noches con cupo se ofrecen en el inicio; el resto, en «Guardias». */
const OPEN_NIGHTS = 3;
/** Cuántas de mis próximas noches se listan en el inicio. */
const LATER_NIGHTS = 3;

/**
 * «Mi guardia» en el inicio del voluntario (T-068 · contrato 42): mi próxima noche con quiénes van, «Pedir cobertura»
 * o «Ya no pido cobertura» en un toque, los pedidos que puedo tomar con «Yo cubro» y las noches con cupo con «Me anoto».
 * Sin guardia en mis cuarteles, la tarjeta no aparece.
 */
@Component({
  selector: 'app-home-night-guard',
  imports: [ButtonComponent, ChipComponent, IconComponent, NightGuardReasonSheetComponent, RouterLink, SectionLabelComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    @if ($visible()) {
      <section class="bg-card border-border rounded-card material:border-0 material:shadow-xs flex flex-col gap-3 border p-4 @2xl:col-span-2" aria-labelledby="night-guard-title">
        <div class="flex items-center gap-2">
          <app-icon name="moon" [size]="20" class="text-muted-foreground" />
          <app-section-label class="grow" id="night-guard-title">Mi guardia</app-section-label>
          <a app-button variant="text" routerLink="/night-guards">Ver guardias</a>
        </div>

        @if ($next(); as night) {
          <div class="flex flex-col gap-1">
            <b class="text-body-lg">{{ title(night) }}</b>
            <span class="text-body inline-flex flex-wrap items-center gap-2">
              <app-chip dot [variant]="night.status === 'SHORT' ? 'warning' : 'success'">{{ night.status === 'SHORT' ? 'Incompleta' : 'Completa' }}</app-chip>
              <span class="text-muted-foreground">{{ count(night) }}</span>
            </span>
            <span class="text-caption text-muted-foreground">Van: {{ names(night) }}</span>
          </div>
          @if (night.me?.status === 'COVER_REQUESTED') {
            <p class="text-body text-warning" role="status">Pediste cobertura. Sigues en la guardia hasta que alguien la tome.</p>
          }
          <div class="flex flex-wrap gap-2">
            @if (night.me?.canRequestCover && night.me?.shiftId) {
              <button app-button type="button" variant="tonal" (click)="ask('COVER_REQUESTED', night)">
                <app-icon name="hand-helping" [size]="20" />
                Pedir cobertura
              </button>
            }
            @if (night.me?.canWithdrawCover && night.me?.shiftId) {
              <button app-button type="button" variant="tonal" [loading]="$busy() === night.me!.shiftId" (click)="withdraw(night)">Ya no pido cobertura</button>
            }
            @if (night.me?.canRelease && night.me?.shiftId) {
              <button app-button type="button" variant="text" (click)="ask('RELEASED', night)">Soltar</button>
            }
          </div>
        }

        @if ($later().length) {
          <ul class="flex flex-col gap-1" aria-label="Mis próximas guardias">
            <li class="text-caption text-muted-foreground font-bold">También tienes guardia</li>
            @for (night of $later(); track night.id) {
              <li class="text-body flex items-center gap-2">
                <span class="min-w-0 grow">{{ night.label }}</span>
                <span class="text-caption text-muted-foreground font-mono whitespace-nowrap">{{ night.filled }} de {{ night.total }}</span>
                @if (night.me?.status === 'COVER_REQUESTED') {
                  <app-chip variant="warning">Pide cobertura</app-chip>
                }
              </li>
            }
            @if ($moreLater()) {
              <li class="text-caption text-muted-foreground">Y {{ $moreLater() }} más en «Ver guardias».</li>
            }
          </ul>
        }

        @for (request of $requests(); track request.shiftId) {
          <div class="bg-warning-muted rounded-field flex flex-wrap items-center gap-3 px-3 py-2" role="status">
            <span class="flex min-w-0 grow flex-col">
              <b class="text-body">{{ request.shortName }} ({{ request.companyNumber }}ª) pide cobertura</b>
              <span class="text-caption">{{ nightOf(request) }} · {{ request.stationName }}{{ request.reason ? ' · ' + request.reason : '' }}</span>
            </span>
            <button app-button type="button" variant="primary" [loading]="$busy() === request.shiftId" (click)="cover(request)">Yo cubro</button>
          </div>
        }

        @if ($open().length) {
          <ul class="flex flex-col gap-2" aria-label="Noches con cupo">
            <li class="text-caption text-muted-foreground font-bold">Noches con cupo</li>
            @for (night of $open(); track night.id) {
              <li class="flex items-center gap-3">
                <span class="flex min-w-0 grow flex-col">
                  <span class="text-body">{{ title(night) }}</span>
                  <span class="text-caption text-muted-foreground">{{ count(night) }}</span>
                </span>
                <button app-button type="button" variant="outline" [loading]="$busy() === night.id" (click)="join(night)">Me anoto</button>
              </li>
            }
          </ul>
        }
      </section>

      <app-night-guard-reason-sheet [kind]="$reasonFor()?.kind ?? null" [night]="$reasonFor() ? title($reasonFor()!.night) : ''" [busy]="!!$busy()" (send)="sendReason($event)" (dismiss)="$reasonFor.set(null)" />
    }
  `,
})
export class HomeNightGuardComponent {
  readonly #api = inject(NightGuardApi);
  readonly #actions = inject(NightGuardActions);

  readonly $data = signal<MyNightGuards | null>(null);
  /** Mi noche más cercana (la de hoy, si tengo). */
  protected readonly $next = computed(() => this.$data()?.shifts[0] ?? null);
  protected readonly $later = computed(() => this.$data()?.shifts.slice(1, 1 + LATER_NIGHTS) ?? []);
  /** Las que no caben: «y 8 más en Guardias». */
  protected readonly $moreLater = computed(() => Math.max(0, (this.$data()?.shifts.length ?? 0) - 1 - LATER_NIGHTS));
  protected readonly $requests = computed(() => this.$data()?.coverRequests ?? []);
  protected readonly $open = computed(() => (this.$data()?.openNights ?? []).filter((night) => night.me?.canJoin).slice(0, OPEN_NIGHTS));
  protected readonly $visible = computed(() => !!this.$next() || this.$requests().length > 0 || this.$open().length > 0);
  /** El turno o la noche que está enviando. */
  protected readonly $busy = signal<string | null>(null);
  protected readonly $reasonFor = signal<{ kind: NightGuardReasonKind; night: NightGuard } | null>(null);

  constructor() {
    inject(RealtimeService)
      .watch({ rooms: () => [], pollMs: REFRESH_MS })
      .pipe(
        switchMap(() => this.#api.mine().pipe(catchError(() => EMPTY))),
        takeUntilDestroyed(),
      )
      .subscribe((data) => this.$data.set(data));
  }

  /** Deslizar hacia abajo en el inicio. */
  reload() {
    this.#api.mine().subscribe({ next: (data) => this.$data.set(data), error: () => undefined });
  }

  protected title(night: NightGuard): string {
    return `${nightName(night)} · ${night.stationName} · ${guardHours(night)}`;
  }

  protected count(night: NightGuard): string {
    return guardCount(night);
  }

  protected names(night: NightGuard): string {
    return activeShifts(night).map((s) => `${s.shortName} (${s.companyNumber}ª)`).join(', ') || 'nadie todavía';
  }

  protected nightOf(request: NightGuardCoverRequest): string {
    return `${nightName(request)}, desde las ${guardClock(request.startsAt)}`;
  }

  protected ask(kind: NightGuardReasonKind, night: NightGuard) {
    this.$reasonFor.set({ kind, night });
  }

  protected sendReason(reason: string | null) {
    const target = this.$reasonFor();
    const shiftId = target?.night.me?.shiftId;
    if (!target || !shiftId) return;
    this.#do(shiftId, this.#actions.change(shiftId, target.kind, reason), () => this.$reasonFor.set(null));
  }

  protected withdraw(night: NightGuard) {
    const shiftId = night.me?.shiftId;
    if (shiftId) this.#do(shiftId, this.#actions.change(shiftId, 'SCHEDULED'));
  }

  protected cover(request: NightGuardCoverRequest) {
    this.#do(request.shiftId, this.#actions.cover(request.shiftId, request.shortName));
  }

  protected join(night: NightGuard) {
    this.#do(night.id, this.#actions.join(night.id, this.title(night)));
  }

  #do(key: string, action: Observable<boolean>, done?: () => void) {
    if (this.$busy()) return;
    this.$busy.set(key);
    action.pipe(finalize(() => this.$busy.set(null))).subscribe((ok) => {
      if (ok) done?.();
      this.reload();
    });
  }
}
