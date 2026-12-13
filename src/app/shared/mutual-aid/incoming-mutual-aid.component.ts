import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, EMPTY, exhaustMap, merge, Subject, tap } from 'rxjs';
import { VehicleListItemResponseDto } from 'src/app/core/api/operations/models';
import { AlarmToneService } from 'src/app/core/services/alarm-tone';
import { RealtimeService } from 'src/app/core/services/realtime';
import { readApiError } from 'src/app/core/utils';
import { ButtonComponent, ChipComponent, ChoiceChipComponent, FieldComponent, FormSheetComponent, IconComponent, InputComponent, NoticeComponent, SectionLabelComponent, ToastService } from 'src/ui';
import { CAPABILITY_OPTIONS, incidentNumberText, isSearchRequest, MATCH_LABELS, MAX_ANSWER_PEOPLE, mutualAidErrorText, MutualAidRequest, neededCount, requestedCapabilities, requestMeta, SearchCapability, VEHICLE_TYPE_LABELS } from './mutual-aid';
import { MutualAidApi } from './mutual-aid.api';

type Vehicle = Readonly<VehicleListItemResponseDto>;
type Answer = Readonly<{
  request: MutualAidRequest;
  vehicleIds: ReadonlySet<string>;
  reason: string;
  rejecting: boolean;
  /** Contrato 62, búsqueda: cuántas personas van, con qué capacidades y en cuánto llegan. */
  people: number;
  capabilities: ReadonlySet<SearchCapability>;
  eta: string;
}>;

/**
 * Los pedidos de apoyo que llegan de otro cuerpo (contrato 61) en la central de B, arriba como las emergencias: el cuerpo,
 * la clave en su numeración (con la de origen), la dirección, la distancia y lo que pide. «Responder» elige los carros
 * disponibles (acepta, o en parte si son menos) o rechaza con un motivo. Al aceptar se crea la emergencia de apoyo, que
 * se abre en el tablero. Suena al llegar uno nuevo.
 */
@Component({
  selector: 'app-incoming-mutual-aid',
  imports: [ButtonComponent, ChipComponent, ChoiceChipComponent, FieldComponent, FormSheetComponent, IconComponent, InputComponent, NoticeComponent, SectionLabelComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    @for (request of $requests(); track request.id) {
      <section class="bg-card border-alarm rounded-card flex flex-col gap-1.5 border-2 p-3" [attr.aria-labelledby]="'incoming-' + request.id" role="alert">
        <div class="flex flex-wrap items-center gap-2">
          <app-icon name="handshake" [size]="20" class="text-alarm shrink-0" />
          <span class="text-body grow font-bold" [id]="'incoming-' + request.id">{{ request.tenant.name }} pide apoyo</span>
          @if (request.urgent) {
            <app-chip variant="critical">Urgente</app-chip>
          }
          @if (request.incident.drill) {
            <app-chip variant="warning">Simulacro</app-chip>
          }
        </div>
        @if (search(request)) {
          <span class="text-body flex items-center gap-1.5 font-bold"><app-icon name="user-search" [size]="18" />Búsqueda de persona</span>
        }
        <span class="text-body">{{ request.incident.type.text }}</span>
        <span class="text-caption text-muted-foreground">{{ matchLabels[request.incident.type.matchedBy] }} · su emergencia {{ number(request) }}</span>
        @if (request.incident.addressLabel) {
          <span class="text-body">{{ request.incident.addressLabel }}{{ request.incident.communeName ? ', ' + request.incident.communeName : '' }}</span>
        }
        <span class="text-body"><b>Piden:</b> {{ request.needsText }}</span>
        @if (request.note) {
          <span class="text-body">«{{ request.note }}»</span>
        }
        <span class="text-caption text-muted-foreground">{{ meta(request) }}</span>
        <div class="flex flex-wrap gap-2">
          <button app-button type="button" variant="alarm" (click)="open(request)"><app-icon [name]="search(request) ? 'users' : 'truck'" [size]="18" />Responder</button>
          @if (request.centralPhone) {
            <a app-button variant="text" [href]="'tel:' + request.centralPhone"><app-icon name="phone" [size]="18" />Llamar a su central</a>
          }
        </div>
      </section>
    }

    <app-form-sheet [open]="!!$answer()" [title]="'Apoyo a ' + ($answer()?.request?.tenant?.name ?? '')" [description]="$answer()?.request?.needsText ?? null" [autofocus]="false" (dismiss)="$answer.set(null)">
      @if ($answer(); as answer) {
        @if (!answer.rejecting && search(answer.request)) {
          <app-field label="Personas que van" for="incoming-people" [hint]="'Pidieron ' + needed(answer.request) + '. Hasta ' + maxPeople + '.'">
            <input app-input mono id="incoming-people" type="number" inputmode="numeric" enterkeyhint="next" min="1" [max]="maxPeople" [value]="answer.people || ''" (input)="setPeople($any($event.target).value)" />
          </app-field>
          <app-section-label>Con qué capacidades</app-section-label>
          <div class="flex flex-wrap gap-2" role="group" aria-label="Capacidades que van">
            @for (option of capabilityOptions; track option.key) {
              <button app-choice-chip [selected]="answer.capabilities.has(option.key)" (click)="toggleCapability(option.key)">{{ option.label }}</button>
            }
          </div>
          <app-field label="Llegan en (minutos, opcional)" for="incoming-eta" hint="Lo ve la central que pidió.">
            <input app-input mono id="incoming-eta" type="number" inputmode="numeric" enterkeyhint="done" min="0" max="720" [value]="answer.eta" (input)="patch({ eta: $any($event.target).value })" />
          </app-field>
          @if ($available().length) {
            <app-section-label>Carros que van (opcional) · {{ answer.vehicleIds.size }}</app-section-label>
            <div class="flex flex-wrap gap-2" role="group" aria-label="Carros que van">
              @for (vehicle of $available(); track vehicle.id) {
                <button app-choice-chip [selected]="answer.vehicleIds.has(vehicle.id)" (click)="toggle(vehicle.id)">
                  <span class="font-mono">{{ vehicle.code }}</span> · {{ typeLabels[vehicle.type] }}
                </button>
              }
            </div>
          }
          @if (partialSearch(answer)) {
            <p class="text-caption text-muted-foreground">Mandas menos personas o capacidades de lo pedido: queda «aceptado en parte».</p>
          }
          <p class="text-caption text-muted-foreground">Al aceptar se crea una búsqueda de apoyo en tu cuerpo: tu gente entra con su QR y su app, y ve los sectores de la búsqueda que pidió.</p>
        } @else if (!answer.rejecting) {
          <app-section-label>Carros que van · {{ answer.vehicleIds.size }} de {{ needed(answer.request) }} pedidos</app-section-label>
          <div class="flex flex-wrap gap-2" role="group" aria-label="Carros que van">
            @for (vehicle of $available(); track vehicle.id) {
              <button app-choice-chip [selected]="answer.vehicleIds.has(vehicle.id)" (click)="toggle(vehicle.id)">
                <span class="font-mono">{{ vehicle.code }}</span> · {{ typeLabels[vehicle.type] }}
              </button>
            } @empty {
              <p class="text-body text-muted-foreground">No hay carros disponibles. Puedes rechazar con un motivo.</p>
            }
          </div>
          @if (answer.vehicleIds.size && answer.vehicleIds.size < needed(answer.request)) {
            <p class="text-caption text-muted-foreground">Mandas menos de lo pedido: queda «aceptado en parte».</p>
          }
          <p class="text-caption text-muted-foreground">Al aceptar se crea una emergencia de apoyo en tu cuerpo, con su alarma, el despacho de estos carros y su parte.</p>
        } @else {
          <app-field label="Motivo" for="incoming-reason" hint="Lo ve la central que pidió.">
            <input app-input id="incoming-reason" maxlength="300" enterkeyhint="send" placeholder="Por ejemplo: sin carros disponibles" [value]="answer.reason" (input)="patch({ reason: $any($event.target).value })" />
          </app-field>
        }
        @if ($error(); as error) {
          <app-notice variant="warning">{{ error }}</app-notice>
        }
      }
      <ng-container sheetActions>
        @if ($answer()?.rejecting) {
          <button app-button type="button" variant="outline" (click)="patch({ rejecting: false })">Volver</button>
          <button app-button type="button" variant="destructive" [loading]="$busy()" (click)="send('REJECT')">Rechazar</button>
        } @else {
          <button app-button type="button" variant="outline" (click)="patch({ rejecting: true })">Rechazar…</button>
          <button app-button type="button" variant="primary" [disabled]="!$canAccept()" [loading]="$busy()" (click)="send('ACCEPT')">
            <app-icon name="check" [size]="18" />{{ $acceptText() }}
          </button>
        }
      </ng-container>
    </app-form-sheet>
  `,
})
export class IncomingMutualAidComponent {
  readonly #api = inject(MutualAidApi);
  readonly #toast = inject(ToastService);
  readonly #tone = inject(AlarmToneService);
  readonly #reload = new Subject<void>();

  /** La flota del cuerpo (la del tablero). */
  readonly $fleet = input<readonly Vehicle[] | null>(null, { alias: 'fleet' });
  /** Al aceptar: la emergencia de apoyo recién creada. */
  readonly openIncident = output<string>();

  protected readonly $requests = signal<readonly MutualAidRequest[]>([]);
  protected readonly $answer = signal<Answer | null>(null);
  protected readonly $busy = signal(false);
  protected readonly $error = signal<string | null>(null);
  protected readonly matchLabels = MATCH_LABELS;
  protected readonly typeLabels = VEHICLE_TYPE_LABELS;
  protected readonly capabilityOptions = CAPABILITY_OPTIONS;
  protected readonly maxPeople = MAX_ANSWER_PEOPLE;
  protected readonly $canAccept = computed(() => {
    const answer = this.$answer();
    if (!answer) return false;
    return isSearchRequest(answer.request) ? answer.people >= 1 && answer.people <= MAX_ANSWER_PEOPLE : answer.vehicleIds.size > 0;
  });
  protected readonly $acceptText = computed(() => {
    const answer = this.$answer();
    if (!answer) return 'Aceptar';
    if (isSearchRequest(answer.request)) return `Aceptar con ${answer.people} ${answer.people === 1 ? 'persona' : 'personas'}`;
    return `Aceptar con ${answer.vehicleIds.size} ${answer.vehicleIds.size === 1 ? 'carro' : 'carros'}`;
  });
  /** Disponibles y sin despacho, los del tipo pedido primero. */
  protected readonly $available = computed(() => {
    const wanted = new Set(this.$answer()?.request.needs.map((need) => need.vehicleType).filter(Boolean));
    return (this.$fleet() ?? [])
      .filter((vehicle) => vehicle.status === 'AVAILABLE' && !vehicle.currentDispatch)
      .sort((a, b) => Number(wanted.has(b.type)) - Number(wanted.has(a.type)) || a.code.localeCompare(b.code, 'es', { numeric: true }));
  });

  /** Ya sonaron (para no volver a sonar con cada refresco). */
  readonly #heard = new Set<string>();
  #first = true;
  /** Un id por respuesta: si se reintenta sin señal, no se crean dos emergencias. */
  #answerId: string | null = null;

  constructor() {
    const realtime = inject(RealtimeService);
    const ticks = realtime.watch({ rooms: () => [realtime.tenantRoom()], types: ['mutual-aid.updated'], pollMs: 30_000 });
    merge(ticks, this.#reload)
      .pipe(
        exhaustMap(() =>
          this.#api.requests('INCOMING', 'REQUESTED').pipe(
            tap((list) => this.#received(list.items)),
            // Sin permiso o sin señal: queda como estaba.
            catchError(() => EMPTY),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe();
  }

  #received(items: readonly MutualAidRequest[]) {
    const fresh = items.filter((item) => !this.#heard.has(item.id));
    for (const item of items) this.#heard.add(item.id);
    // Al abrir la central no suena lo que ya estaba; lo que llega después, sí.
    if (fresh.length && !this.#first) void this.#tone.play('TRIPLE', { repeat: false });
    this.#first = false;
    this.$requests.set(items);
    // El pedido que se estaba respondiendo se canceló.
    const answering = this.$answer();
    if (answering && !items.some((item) => item.id === answering.request.id) && !this.$busy()) {
      this.$answer.set(null);
      this.#toast.show(`${answering.request.tenant.name} canceló el pedido.`, 'warning');
    }
  }

  protected open(request: MutualAidRequest) {
    this.#answerId = null;
    this.$error.set(null);
    const search = isSearchRequest(request);
    this.$answer.set({ request, vehicleIds: new Set(), reason: '', rejecting: false, people: search ? neededCount(request) : 0, capabilities: new Set(search ? requestedCapabilities(request) : []), eta: '' });
  }

  protected patch(patch: Partial<Answer>) {
    this.$answer.update((answer) => answer && { ...answer, ...patch });
  }

  protected toggle(id: string) {
    this.$answer.update((answer) => {
      if (!answer) return answer;
      const ids = new Set(answer.vehicleIds);
      if (ids.has(id)) ids.delete(id);
      else ids.add(id);
      return { ...answer, vehicleIds: ids };
    });
  }

  protected setPeople(value: string) {
    const people = Math.floor(Number(value));
    this.patch({ people: Number.isFinite(people) ? Math.max(0, people) : 0 });
  }

  protected toggleCapability(capability: SearchCapability) {
    this.$answer.update((answer) => {
      if (!answer) return answer;
      const capabilities = new Set(answer.capabilities);
      if (capabilities.has(capability)) capabilities.delete(capability);
      else capabilities.add(capability);
      return { ...answer, capabilities };
    });
  }

  /** Menos personas que las pedidas, o falta una capacidad pedida. */
  protected partialSearch(answer: Answer): boolean {
    return answer.people > 0 && (answer.people < neededCount(answer.request) || requestedCapabilities(answer.request).some((capability) => !answer.capabilities.has(capability)));
  }

  protected send(decision: 'ACCEPT' | 'REJECT') {
    const answer = this.$answer();
    if (!answer || this.$busy() || (decision === 'ACCEPT' && !this.$canAccept())) return;
    this.#answerId ??= crypto.randomUUID();
    this.$busy.set(true);
    this.$error.set(null);
    const search = isSearchRequest(answer.request);
    const eta = answer.eta.trim() === '' ? null : Math.max(0, Math.min(720, Math.round(Number(answer.eta))));
    const body =
      decision === 'REJECT'
        ? { id: this.#answerId, decision, reason: answer.reason.trim() || null }
        : search
          ? { id: this.#answerId, decision, people: answer.people, capabilities: [...answer.capabilities], etaMinutes: Number.isFinite(eta) ? eta : null, vehicleIds: [...answer.vehicleIds] }
          : { id: this.#answerId, decision, vehicleIds: [...answer.vehicleIds] };
    this.#api.answer(answer.request.id, body).subscribe({
      next: (result) => {
        this.#answerId = null;
        this.$busy.set(false);
        this.$answer.set(null);
        this.$requests.update((list) => list.filter((item) => item.id !== answer.request.id));
        if (decision === 'REJECT') return this.#toast.show(`Rechazaste el pedido de ${answer.request.tenant.name}.`, 'success');
        this.#toast.show(
          search
            ? `Apoyo aceptado${result.status === 'PARTIAL' ? ' en parte' : ''}: se creó la búsqueda de apoyo. Tu gente entra con su QR.`
            : `Apoyo aceptado${result.status === 'PARTIAL' ? ' en parte' : ''}: se creó la emergencia de apoyo y se despacharon los carros.`,
          'success',
        );
        if (result.supportIncidentId) this.openIncident.emit(result.supportIncidentId);
      },
      error: (error: unknown) => {
        this.$busy.set(false);
        const { status, code, details } = readApiError(error);
        if (status !== 0 && status !== -1) this.#answerId = null;
        if (code === 'VEHICLE_NOT_AVAILABLE' && Array.isArray(details['vehicleIds'])) {
          const busy = new Set(details['vehicleIds'] as string[]);
          const codes = (this.$fleet() ?? []).filter((vehicle) => busy.has(vehicle.id)).map((vehicle) => vehicle.code);
          this.patch({ vehicleIds: new Set([...answer.vehicleIds].filter((id) => !busy.has(id))) });
          return this.$error.set(`${codes.join(', ') || 'Un carro'} ya no está disponible. Elige otro.`);
        }
        this.$error.set(mutualAidErrorText(error, 'No se pudo responder. Inténtalo de nuevo.'));
        if (code === 'MUTUAL_AID_CLOSED') this.#reload.next();
      },
    });
  }

  protected number(request: MutualAidRequest) {
    return incidentNumberText(request.incident);
  }
  protected meta(request: MutualAidRequest) {
    return requestMeta(request);
  }
  protected needed(request: MutualAidRequest) {
    return neededCount(request);
  }
  protected search(request: MutualAidRequest) {
    return isSearchRequest(request);
  }
}
