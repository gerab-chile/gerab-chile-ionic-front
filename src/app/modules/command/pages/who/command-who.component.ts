import { ChangeDetectionStrategy, Component, computed, inject, input, signal, viewChild } from '@angular/core';
import { rxResource, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { debounceTime, distinctUntilChanged } from 'rxjs';
import { RealtimeService } from 'src/app/core/services/realtime';
import { readApiError } from 'src/app/core/utils';
import { clockTime } from 'src/app/modules/dispatch/data-access/dispatch-labels';
import {
  ButtonComponent,
  ChipComponent,
  FieldComponent,
  FormSheetComponent,
  HeadingComponent,
  IconComponent,
  InputComponent,
  NoticeComponent,
  PinPadComponent,
  SKELETONS,
  ToastService,
  TplTabletUnitComponent,
  UnitHeaderComponent,
} from 'src/ui';
import { CommandDeviceStore, CommandTabletApi, CommandTabletOfficer } from '../../data-access';

/** Por qué se cerró la sesión anterior (401 COMMAND_SESSION_ENDED o al salir), dicho a quien llega. */
const ENDED_TEXT: Record<string, string> = {
  INACTIVE: 'La sesión se cerró tras 30 minutos sin uso.',
  EXPIRED: 'La sesión venció.',
  REPLACED: 'Otro oficial entró en esta tablet.',
  LOGGED_OUT: 'La sesión se cerró.',
};

/**
 * «¿Quién eres?» en la tablet de mando (contrato 37, decisión 2): arriba quien está a cargo y quienes están en la
 * emergencia, un buscador para el resto, y al tocar un nombre el teclado del PIN queda listo. Después de transferir el
 * mando llega con quien recibe ya elegido («Entrega la tablet a …»).
 */
@Component({
  selector: 'app-command-who',
  imports: [...SKELETONS, ButtonComponent, ChipComponent, FieldComponent, FormSheetComponent, HeadingComponent, IconComponent, InputComponent, NoticeComponent, PinPadComponent, TplTabletUnitComponent, UnitHeaderComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-tpl-tablet-unit>
      <app-unit-header tplHeader [tenantName]="device.$pairing()?.tenantName ?? 'el cuerpo'" code="Mando" [title]="device.$pairing()?.name ?? 'Tablet de mando'" [detail]="device.$pairing()?.tenantName ?? null" />
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div class="flex flex-col gap-1">
          <h1 app-heading level="alarm-title">¿Quién eres?</h1>
          <p class="text-body-lg text-muted-foreground">Elige tu nombre y escribe tu PIN de servicio, el mismo de Mi perfil.</p>
        </div>
        <button app-button type="button" variant="outline" (click)="back()">
          <app-icon name="arrow-left" [size]="20" />
          Emergencias
        </button>
      </div>
      @if ($ended(); as ended) {
        <app-notice variant="info">{{ ended }}</app-notice>
      }
      <app-field label="Buscar a otra persona" for="command-who-search" hint="Nombre o apellido">
        <input app-input id="command-who-search" type="search" inputmode="search" enterkeyhint="search" autocomplete="off" [value]="$search()" (input)="$search.set($any($event.target).value)" />
      </app-field>
      @if (officers.error()) {
        <app-notice variant="critical">No hay conexión. Para entrar se necesita señal: el PIN lo revisa el sistema.</app-notice>
      }
      <ul class="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        @for (officer of officers.value() ?? []; track officer.firefighterId) {
          <li>
            <button type="button" class="bg-card border-border rounded-card hover:bg-muted min-h-touch flex w-full flex-col items-start gap-1 border p-4 text-left" (click)="pick(officer)">
              <span class="text-card-title font-bold">{{ officer.name }}</span>
              <span class="text-body text-muted-foreground">{{ detail(officer) }}</span>
              <span class="flex flex-wrap gap-2">
                @if (officer.isCommander) {
                  <app-chip variant="success" dot>A cargo</app-chip>
                }
                @if (officer.inIncident && !officer.isCommander) {
                  <app-chip variant="info" dot>En la emergencia</app-chip>
                }
                @if (!officer.hasServicePin) {
                  <app-chip variant="warning" dot>Sin PIN</app-chip>
                }
              </span>
            </button>
          </li>
        } @empty {
          <li class="sm:col-span-2 xl:col-span-3">
            @if (officers.isLoading()) {
              <app-list-skeleton [rows]="3" label="Cargando los oficiales…" />
            } @else if (!officers.error()) {
              <p class="text-body-lg text-muted-foreground">{{ $query() ? 'Nadie con ese nombre puede mandar en una emergencia.' : 'No hay oficiales para mostrar.' }}</p>
            }
          </li>
        }
      </ul>
    </app-tpl-tablet-unit>

    <app-form-sheet [open]="!!$picked()" [title]="$sheetTitle()" [description]="$picked()?.hasServicePin === false ? null : 'Tu PIN de servicio, de 4 dígitos.'" (dismiss)="close()">
      @if ($picked(); as picked) {
        @if (picked.hasServicePin) {
          <p class="text-body-lg self-center font-bold">PIN de {{ picked.name }}</p>
          <app-pin-pad action="Entrar" [busy]="$saving()" (entered)="enter($event)" (typed)="$error.set(null)" (dismiss)="close()" />
        } @else {
          <app-notice variant="warning">{{ picked.name }} todavía no tiene PIN. Puede crearlo en la app, en Mi perfil.</app-notice>
        }
      }
      @if ($error()) {
        <app-notice variant="critical">{{ $error() }}</app-notice>
      }
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="close()">Elegir a otra persona</button>
      </ng-container>
    </app-form-sheet>
  `,
})
export class CommandWhoComponent {
  readonly #api = inject(CommandTabletApi);
  readonly #router = inject(Router);
  readonly #toast = inject(ToastService);
  readonly #realtime = inject(RealtimeService);
  protected readonly device = inject(CommandDeviceStore);
  private readonly pinPad = viewChild(PinPadComponent);

  readonly incidentId = input.required<string>();

  readonly #state = (this.#router.getCurrentNavigation()?.extras.state ?? history.state ?? {}) as { ended?: string; handTo?: string; handName?: string };
  protected readonly $ended = signal<string | null>(this.#state.ended ? (ENDED_TEXT[this.#state.ended] ?? null) : null);
  protected readonly $search = signal('');
  protected readonly $query = toSignal(toObservable(computed(() => this.$search().trim())).pipe(debounceTime(250), distinctUntilChanged()), { initialValue: '' });
  protected readonly officers = rxResource({
    params: () => ({ incidentId: this.incidentId(), search: this.$query().length >= 2 ? this.$query() : '' }),
    stream: ({ params }) => this.#api.officers(params.incidentId, params.search || undefined),
  });
  protected readonly $picked = signal<CommandTabletOfficer | null>(null);
  protected readonly $saving = signal(false);
  protected readonly $error = signal<string | null>(null);
  /** «Entrega la tablet a …» después de transferir el mando. */
  readonly #handTo = signal(this.#state.handTo ?? null);
  protected readonly $sheetTitle = computed(() => (this.$picked() && this.$picked()!.firefighterId === this.#handTo() ? `Entrega la tablet a ${this.$picked()!.name}` : '¿Eres tú?'));

  constructor() {
    // Quien recibe el mando llega ya elegido, con el PIN listo.
    const handTo = this.#handTo();
    if (handTo) this.$picked.set({ firefighterId: handTo, name: this.#state.handName ?? 'quien recibe', hasServicePin: true, inIncident: true, isCommander: true, rank: null, companyNumber: null });
  }

  protected detail(officer: CommandTabletOfficer): string {
    return [officer.rank, officer.companyNumber ? `${officer.companyNumber}ª Compañía` : null].filter(Boolean).join(' · ') || 'Oficial';
  }

  protected pick(officer: CommandTabletOfficer) {
    this.$error.set(null);
    this.$picked.set(officer);
  }

  protected close() {
    this.$picked.set(null);
    this.$error.set(null);
    this.#handTo.set(null);
  }

  protected enter(pin: string) {
    const officer = this.$picked();
    if (!officer || this.$saving()) return;
    this.$saving.set(true);
    this.$error.set(null);
    this.#api.openSession({ id: crypto.randomUUID(), firefighterId: officer.firefighterId, pin, incidentId: this.incidentId() }).subscribe({
      next: (opened) => {
        this.$saving.set(false);
        this.device.saveSession({
          sessionId: opened.sessionId,
          sessionToken: opened.sessionToken,
          incidentId: opened.incident.id,
          incidentNumber: opened.incident.number,
          isDrill: opened.incident.isDrill,
          officer: opened.officer,
          startedAt: opened.startedAt,
        });
        // La sala de la emergencia se abre con la sesión: un ticket nuevo.
        this.#realtime.reconnect();
        if (opened.handedOver) this.#toast.show(`${opened.officer.name} recibió ${opened.kiosk.name}.`, 'success');
        void this.#router.navigate(['/command', opened.incident.id], { replaceUrl: true });
      },
      error: (error) => {
        this.$saving.set(false);
        this.pinPad()?.clear();
        const { code, details } = readApiError(error);
        if (code === 'INCIDENT_CLOSED') {
          this.#toast.show('Esa emergencia ya cerró.', 'warning');
          return void this.#router.navigate(['/command'], { replaceUrl: true, state: { stay: true } });
        }
        this.$error.set(pinError(code, details));
      },
    });
  }

  protected back() {
    void this.#router.navigate(['/command'], { state: { stay: true } });
  }
}

function pinError(code: string | null, details: Record<string, unknown>): string {
  switch (code) {
    case 'INVALID_PIN': {
      const left = Number(details['remainingAttempts']);
      return Number.isFinite(left) ? `PIN incorrecto. Te quedan ${left} intentos.` : 'PIN incorrecto.';
    }
    case 'PIN_LOCKED': {
      const until = typeof details['lockedUntil'] === 'string' ? clockTime(details['lockedUntil']) : null;
      return `Demasiados intentos. Vuelve a probar ${until ? 'a las ' + until : 'en unos minutos'}.`;
    }
    case 'PIN_NOT_SET':
      return 'Todavía no tienes PIN. Créalo en la app, en Mi perfil.';
    case 'NOT_AN_OFFICER':
      return 'Tu cargo no permite mandar en una emergencia.';
    case 'COMMAND_TABLET_DISABLED':
      return 'El cuerpo no tiene activa la tablet de mando. Se activa en Configuración › Mando.';
    default:
      return 'No hay conexión. Para entrar se necesita señal: el PIN lo revisa el sistema.';
  }
}
