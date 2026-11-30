import { bannerDetail, ContingencyBanner } from 'src/app/shared/contingency';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { catchError, EMPTY, finalize, merge, switchMap } from 'rxjs';
import { RealtimeService } from 'src/app/core/services/realtime';
import { readApiError } from 'src/app/core/utils';
import {
  ButtonComponent,
  CentralHeaderComponent,
  ChipComponent,
  HeadingComponent,
  IconComponent,
  InputComponent,
  NoticeComponent,
  PinPadComponent,
  QrCodeComponent,
  SectionLabelComponent,
  SegmentedComponent,
  SegmentedOption,
  TplStationScreenComponent,
  ContingencyBannerComponent,
} from 'src/ui';
import {
  CheckInResult,
  clock,
  KioskApi,
  KioskBoard,
  KioskCode,
  KioskDeviceStore,
  kioskQrValue,
  guardPending,
  presenceLine,
  PresenceState,
  PRESENCE_STATE_LABELS,
  StationPerson,
} from '../../data-access';
import { CapacityListComponent, PersonTileComponent } from '../../ui';

const REFRESH_MS = 5000;
const RESULT_MS = 3000;
/** Sin teclear, el PIN de la persona elegida se cierra solo. */
const IDLE_MS = 30_000;
const ORDER: Record<PresenceState, number> = { AT_STATION: 0, ON_DUTY_AWAY: 1, NO_REPORT: 2, OFF_DUTY: 3 };

/**
 * Marcador del cuartel (T-043 · lienzo-central/07 · contrato 09). La persona toca su nombre (o lo busca) y escribe su
 * PIN: el PIN no necesita ser único. También se marca desde el celular, con el QR o con el código. Quien entra queda 0-9 «en el cuartel». Personas por compañía y capacidad de salida por carro, consultadas cada 5 s hasta T-036.
 */
@Component({
  selector: 'app-kiosk-board',
  imports: [ContingencyBannerComponent, 
    TplStationScreenComponent,
    CentralHeaderComponent,
    ButtonComponent,
    InputComponent,
    ChipComponent,
    HeadingComponent,
    IconComponent,
    NoticeComponent,
    SectionLabelComponent,
    SegmentedComponent,
    PinPadComponent,
    PersonTileComponent,
    CapacityListComponent,
    QrCodeComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './kiosk-board.component.html',
})
export class KioskBoardComponent {
  readonly #api = inject(KioskApi);
  readonly #device = inject(KioskDeviceStore);
  readonly #router = inject(Router);
  readonly #destroyRef = inject(DestroyRef);
  private readonly pad = viewChild(PinPadComponent);

  readonly $pairing = this.#device.$pairing;
  readonly $board = signal<KioskBoard | null>(null);

  protected contingencyDetail(contingency: ContingencyBanner): string {
    return bannerDetail(contingency);
  }
  readonly $loadError = signal(false);
  readonly $now = signal(Date.now());

  readonly $subtitle = computed(() => {
    const station = this.$pairing()?.station;
    if (!station) return null;
    const numbers = station.companyNumbers.map((n) => `${n}ª`);
    const shared = numbers.length > 1 ? ` · compartido por la ${new Intl.ListFormat('es', { type: 'conjunction' }).format(numbers)} Compañía` : '';
    return `${station.name} · Marcador${shared}`;
  });

  // ---------- Personas ----------
  readonly $company = signal<string>('ALL');
  readonly $companyOptions = computed<SegmentedOption[]>(() => {
    const numbers = this.$pairing()?.station.companyNumbers ?? [];
    return numbers.length > 1 ? [{ value: 'ALL', label: 'Todas' }, ...numbers.map((n) => ({ value: String(n), label: `${n}ª Compañía` }))] : [];
  });
  /** Buscador por nombre o apellido (sin tildes). Nunca por RUT: el marcador es público. */
  readonly $query = signal('');
  readonly #matches = computed(() => {
    const words = normalize(this.$query()).split(/\s+/).filter(Boolean);
    return [...(this.$board()?.people ?? [])]
      .filter((p) => words.every((word) => normalize(p.name).split(/\s+/).some((part) => part.startsWith(word))))
      .sort((a, b) => ORDER[a.state] - ORDER[b.state] || a.companyNumber - b.companyNumber || a.name.localeCompare(b.name));
  });
  readonly $people = computed(() => {
    const company = this.$company();
    return this.#matches().filter((p) => !p.support && (company === 'ALL' || String(p.companyNumber) === company));
  });
  /** De otras compañías (apoyo): quienes ya entraron a este cuartel. Para entrar por primera vez, marcan con el celular. */
  readonly $others = computed(() => this.#matches().filter((p) => p.support));
  /** «3 · 1ª en el cuartel», «2 · 0-9 fuera». */
  readonly $stats = computed(() => {
    const board = this.$board();
    if (!board) return [];
    const at = board.station.companyNumbers.map((n) => ({
      value: board.people.filter((p) => !p.support && p.companyNumber === n && p.state === 'AT_STATION').length,
      label: `${n}ª en el cuartel`,
      variant: 'success' as const,
    }));
    const support = board.people.filter((p) => p.support).length;
    return [
      ...at,
      ...(support ? [{ value: support, label: 'de apoyo', variant: 'success' as const }] : []),
      { value: board.totals.onDutyAway, label: '0-9 fuera', variant: 'info' as const },
    ];
  });
  /**
   * «Guardia nocturna del cuartel · 3 de 5» (contrato 42): el cupo y quiénes de la guardia todavía no llegan. Con la
   * guardia completa y todos presentes, la tarjeta queda en verde.
   */
  readonly $guard = computed(() => {
    const board = this.$board();
    const guard = board?.nightGuard;
    if (!board || !guard || guard.status === 'NOT_REQUIRED') return null;
    const pending = board.people.filter((p) => guardPending(p)).map((p) => `${p.name} (${p.companyNumber}ª)`);
    const lines = [
      ...(pending.length ? [`Falta: ${pending.join(', ')}.`] : []),
      ...(guard.status === 'SHORT' && guard.missing.length ? [`Cupo: ${guard.missing.join(' · ')}.`] : []),
      ...(guard.status === 'SHORT' ? ['Se avisa al capitán y al teniente de cada compañía.'] : []),
    ];
    return {
      title: `Guardia nocturna del cuartel · ${guard.filled} de ${guard.total}`,
      variant: guard.status === 'SHORT' || pending.length ? ('warning' as const) : ('success' as const),
      lines: lines.length ? lines : [`Completa, de ${clock(guard.startsAt)} a ${clock(guard.endsAt)}.`],
    };
  });
  /**
   * La citación en curso en este cuartel (contrato 45): «Sesión de compañía · 14 presentes de 22 · quórum 12». Marcar
   * en el marcador cuenta como presente. El quórum va con texto, nunca solo con color.
   */
  readonly $meeting = computed(() => {
    const meeting = this.$board()?.meeting;
    if (!meeting) return null;
    const quorum = meeting.quorum;
    return {
      title: `${meeting.title} · ${meeting.present} presentes de ${meeting.invited}`,
      variant: !quorum || quorum.reached ? ('success' as const) : ('warning' as const),
      line: quorum
        ? `Quórum ${quorum.required}: ${quorum.reached ? 'se alcanza' : quorum.basis === 'PRESENT' ? `faltan ${Math.max(quorum.required - meeting.present, 0)}` : 'todavía no se alcanza'}. Marca tu entrada para quedar presente.`
        : 'Marca tu entrada para quedar presente.',
    };
  });
  readonly legend = (['AT_STATION', 'ON_DUTY_AWAY', 'OFF_DUTY', 'NO_REPORT'] as const).map((state) => ({ state, label: PRESENCE_STATE_LABELS[state] }));

  // ---------- Marcar ----------
  readonly $selected = signal<{ firefighterId: string; name: string; companyNumber: number; line: string } | null>(null);
  readonly $marking = signal(false);
  #idleTimer: ReturnType<typeof setTimeout> | undefined;
  readonly $result = signal<CheckInResult | null>(null);
  readonly $pinError = signal<string | null>(null);
  #resultTimer: ReturnType<typeof setTimeout> | undefined;

  // ---------- Código para el celular ----------
  readonly $code = signal<KioskCode | null>(null);
  readonly $codeSeconds = computed(() => {
    const code = this.$code();
    return code ? Math.max(0, Math.ceil((new Date(code.expiresAt).getTime() - this.$now()) / 1000)) : 0;
  });

  constructor() {
    // Contrato 17: el cuartel avisa marcas, carros y alarmas (con el token del marcador); sin conexión, cada 5 s.
    const realtime = inject(RealtimeService);
    realtime.useDevice(() => this.#device.$pairing()?.kioskToken ?? null);
    const ticks = realtime.watch({ rooms: () => [this.$pairing()?.station ? `station:${this.$pairing()!.station.id}` : ''], pollMs: REFRESH_MS });
    // Revocado desde la administración: la consulta responde KIOSK_REVOKED y vuelve a vincular.
    merge(ticks, realtime.kioskRevoked$)
      .pipe(
        switchMap(() =>
          this.#api.board().pipe(
            catchError((error) => {
              this.#handleError(error);
              this.$loadError.set(true);
              return EMPTY;
            }),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((board) => {
        this.$loadError.set(false);
        this.$board.set(board);
      });

    const tick = setInterval(() => {
      this.$now.set(Date.now());
      if (!this.$codeSeconds()) this.#refreshCode();
    }, 1000);
    this.#destroyRef.onDestroy(() => {
      clearInterval(tick);
      clearTimeout(this.#resultTimer);
      clearTimeout(this.#idleTimer);
    });
    this.#refreshCode();
  }

  choose(person: StationPerson) {
    this.$result.set(null);
    this.$pinError.set(null);
    this.pad()?.clear();
    this.$selected.set({
      firefighterId: person.firefighterId,
      name: person.name,
      companyNumber: person.companyNumber,
      line: presenceLine(person),
    });
    this.#touch();
  }

  cancel() {
    clearTimeout(this.#idleTimer);
    this.$selected.set(null);
    this.$pinError.set(null);
  }

  /** Cada tecla del PIN reinicia la espera. */
  typed() {
    this.#touch();
  }

  #touch() {
    clearTimeout(this.#idleTimer);
    this.#idleTimer = setTimeout(() => this.cancel(), IDLE_MS);
  }

  mark(pin: string) {
    const selected = this.$selected();
    if (!selected) return;
    this.$pinError.set(null);
    this.$marking.set(true);
    this.#api
      .checkIn(crypto.randomUUID(), selected.firefighterId, pin)
      .pipe(finalize(() => this.$marking.set(false)))
      .subscribe({
        next: (result) => {
          clearTimeout(this.#idleTimer);
          this.$selected.set(null);
          this.$query.set('');
          this.$result.set(result);
          clearTimeout(this.#resultTimer);
          this.#resultTimer = setTimeout(() => this.$result.set(null), RESULT_MS);
          this.#api.board().subscribe({ next: (board) => this.$board.set(board), error: () => undefined });
        },
        error: (error) => {
          this.pad()?.clear();
          this.#touch();
          this.#handleError(error);
        },
      });
  }

  /** «Código 4F-K4»: el corto, con guion, para escribirlo en el celular. */
  protected readonly qrValue = kioskQrValue;
  readonly $shortCode = computed(() => {
    const code = this.$code()?.shortCode ?? '';
    return code.length === 4 ? `${code.slice(0, 2)}-${code.slice(2)}` : code;
  });

  /** «Hola, Pablo»: el nombre de la tarjeta (el resultado trae el corto, «P. Rojas»). */
  greeting(result: CheckInResult): string {
    const person = this.$board()?.people.find((p) => p.firefighterId === result.firefighter.id);
    return person?.name.split(/\s+/)[0] ?? result.firefighter.name;
  }

  readonly clock = clock;

  #refreshCode() {
    this.#api.code().subscribe({ next: (code) => this.$code.set(code), error: () => this.$code.set(null) });
  }

  #handleError(error: unknown) {
    const { code, details } = readApiError(error);
    const lockedUntil = typeof details['lockedUntil'] === 'string' ? clock(details['lockedUntil']) : null;
    if (code === 'KIOSK_REVOKED' || code === 'KIOSK_TOKEN_INVALID' || (error instanceof Error && error.message === 'KIOSK_NOT_PAIRED')) {
      this.#device.clear();
      this.#router.navigate(['/kiosk/pair'], { replaceUrl: true });
    } else if (code === 'INVALID_PIN') {
      const left = Number(details['remainingAttempts']) || 0;
      this.$pinError.set(left ? `PIN incorrecto. Te ${left === 1 ? 'queda 1 intento' : `quedan ${left} intentos`}.` : 'PIN incorrecto.');
    } else if (code === 'PIN_LOCKED' && details['scope'] === 'KIOSK') {
      this.$pinError.set(`Demasiados PIN incorrectos en este marcador. Marca con el celular${lockedUntil ? ` o vuelve a intentarlo a las ${lockedUntil}` : ''}.`);
    } else if (code === 'PIN_LOCKED') {
      this.$pinError.set(`Demasiados intentos con este nombre.${lockedUntil ? ` Vuelve a intentarlo a las ${lockedUntil}` : ' Vuelve a intentarlo en unos minutos'} o marca con el celular.`);
    } else if (code === 'PIN_NOT_SET') {
      this.$pinError.set('Todavía no tienes PIN. Márcate con el celular o crea tu PIN en «Mi perfil».');
    } else if (code === 'FIREFIGHTER_NOT_FOUND') {
      this.$pinError.set('No encontramos a este voluntario. Avisa a tu oficial.');
    } else if (this.$marking()) {
      this.$pinError.set('No hay conexión. Vuelve a marcar en un momento.');
    }
  }
}

function normalize(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
}
