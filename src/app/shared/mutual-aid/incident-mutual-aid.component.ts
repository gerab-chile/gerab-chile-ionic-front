import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, input, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, EMPTY, exhaustMap, merge, of, Subject, tap } from 'rxjs';
import { RealtimeService } from 'src/app/core/services/realtime';
import { readApiError } from 'src/app/core/utils';
import {
  ButtonComponent,
  ChipComponent,
  ChoiceChipComponent,
  ConfirmService,
  FieldComponent,
  FormSheetComponent,
  IconComponent,
  InputComponent,
  NoticeComponent,
  SectionLabelComponent,
  ToastService,
  ToggleComponent,
} from 'src/ui';
import {
  answerText,
  CAPABILITY_OPTIONS,
  IncidentMutualAid,
  MAX_NEED_COUNT,
  MAX_SEARCH_PEOPLE,
  MutualAidAgreement,
  mutualAidErrorText,
  MutualAidRequest,
  MutualAidUnit,
  MutualAidView,
  NEED_OPTIONS,
  NeedKey,
  needsBody,
  REQUEST_STATUS,
  requestIsOpen,
  requestMeta,
  SearchCapability,
  searchNeedsBody,
  searchSummaryText,
  shouldCall,
  supportTitle,
  UNIT_STATUS,
  unitDetail,
  unitIsActive,
} from './mutual-aid';
import { MutualAidApi } from './mutual-aid.api';
import { MutualAidViewComponent } from './mutual-aid-view.component';

type Draft = Readonly<{
  tenantId: string | null;
  needs: ReadonlyMap<NeedKey, number>;
  /** Contrato 62, búsqueda: personas por capacidad. */
  people: ReadonlyMap<SearchCapability, number>;
  note: string;
  urgent: boolean;
}>;

/**
 * «Apoyo de otros cuerpos» de una emergencia (contrato 61, T-066) para la central, el oficial y la tablet de mando.
 *
 * - En el cuerpo que pide (A): «Pedir apoyo a otro cuerpo» (solo con convenio activo), el seguimiento de cada pedido y de
 *   cada carro del otro cuerpo, «Sin respuesta · llamar a la central» a los 3 minutos, «Liberar» y «Cancelar pedido».
 *   Los carros aparecen solos además como unidades externas (contrato 53).
 * - En el cuerpo que apoya (B), si la emergencia es de apoyo: la franja «Apoyo a Cuerpo A · Emergencia N° 211» y lo que
 *   ve de la emergencia de A.
 *
 * En una búsqueda (`search`, contrato 62) se piden personas por capacidad, y cada pedido muestra a la gente de B en
 * terreno; sus equipos aparecen en el tablero de la búsqueda.
 *
 * Se pide con cada `mutual-aid.updated` de la sala de la emergencia (30 s de respaldo).
 */
@Component({
  selector: 'app-incident-mutual-aid',
  imports: [ButtonComponent, ChipComponent, ChoiceChipComponent, FieldComponent, FormSheetComponent, IconComponent, InputComponent, MutualAidViewComponent, NoticeComponent, SectionLabelComponent, ToggleComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    @if ($support(); as support) {
      <section class="bg-card border-border rounded-card border-l-info flex flex-col gap-2 border border-l-4 p-3" aria-labelledby="mutual-aid-support-title">
        <div class="flex flex-wrap items-center gap-2">
          <app-icon name="handshake" [size]="20" class="text-info shrink-0" />
          <app-section-label id="mutual-aid-support-title">{{ title(support) }}</app-section-label>
          <span class="grow"></span>
          <app-chip [variant]="statusMeta[support.status].variant">{{ statusMeta[support.status].label }}</app-chip>
        </div>
        <p class="text-body">{{ support.typeText }}</p>
        <button app-button type="button" variant="tonal" class="self-start" [loading]="$viewBusy()" (click)="openView(support.requestId)">
          <app-icon name="eye" [size]="18" />Ver la emergencia de {{ support.fromTenantName }}
        </button>
      </section>
    } @else if ($requests().length || $canRequest()) {
      <section class="bg-card border-border rounded-card flex flex-col gap-2 border p-3" [class.border-l-4]="$openCount() > 0" [class.border-l-info]="$openCount() > 0" aria-labelledby="mutual-aid-title" aria-live="polite">
        <div class="flex flex-wrap items-center gap-2">
          <app-icon name="handshake" [size]="20" class="text-info shrink-0" />
          <app-section-label id="mutual-aid-title">Apoyo de otros cuerpos{{ $headline() }}</app-section-label>
        </div>
        @for (request of $requests(); track request.id) {
          @let status = statusMeta[request.status];
          <article class="border-border flex flex-col gap-1.5 border-t pt-2">
            <div class="flex flex-wrap items-center gap-2">
              <span class="text-body grow font-bold">{{ request.tenant.name }}</span>
              <app-chip [variant]="status.variant"><app-icon [name]="status.icon" [size]="14" />{{ status.label }}</app-chip>
            </div>
            <span class="text-body">{{ request.needsText }}</span>
            <span class="text-caption text-muted-foreground">{{ meta(request) }}</span>
            @if (answer(request); as answerLine) {
              <span class="text-caption text-muted-foreground">{{ answerLine }}</span>
            }
            @if (summary(request); as summaryLine) {
              <span class="text-body flex items-center gap-1.5"><app-icon name="users" [size]="16" class="shrink-0" />{{ summaryLine }}</span>
            }
            @if (request.radioChannel || request.commanderName) {
              <span class="text-caption text-muted-foreground">{{ contact(request) }}</span>
            }
            @if (call(request)) {
              <app-notice variant="warning" icon="phone-call" [title]="'Sin respuesta · llamar a la central de ' + request.tenant.name">
                @if (request.centralPhone) {
                  <a class="text-accent font-mono font-bold underline" [href]="'tel:' + request.centralPhone">{{ request.centralPhone }}</a>
                } @else {
                  No tiene teléfono registrado en el convenio.
                }
              </app-notice>
            }
            @if (request.vehicles.length) {
              <ul class="flex flex-col" [attr.aria-label]="'Carros de ' + request.tenant.name">
                @for (unit of request.vehicles; track unit.id) {
                  @let unitStatus = unitMeta[unit.status];
                  <li class="flex items-start gap-2 py-1">
                    <app-icon [name]="unit.releasedAt ? 'log-out' : unitStatus.icon" [size]="20" class="mt-0.5 shrink-0" [class]="active(unit) ? 'text-info' : 'text-muted-foreground'" />
                    <div class="flex min-w-0 grow flex-col">
                      <span class="text-body"><b class="font-mono">{{ unit.code }}</b> · {{ unit.releasedAt ? 'Liberado' : unitStatus.label }}</span>
                      <span class="text-caption text-muted-foreground">{{ detail(unit) }}</span>
                      @if (unit.crew?.length) {
                        <span class="text-caption text-muted-foreground">{{ unit.crew!.join(', ') }}</span>
                      }
                    </div>
                    @if ($editable() && active(unit) && requestOpen(request)) {
                      <button app-button type="button" variant="text" [loading]="$busy() === 'release:' + unit.id" (click)="release(request, unit)">Liberar</button>
                    }
                  </li>
                }
              </ul>
            }
            @if ($editable() && requestOpen(request)) {
              <button app-button type="button" variant="text" class="self-start" [loading]="$busy() === 'cancel:' + request.id" (click)="cancel(request)"><app-icon name="x" [size]="18" />Cancelar pedido</button>
            }
          </article>
        }
        @if ($canRequest()) {
          <button app-button type="button" variant="outline" class="self-start" (click)="openRequest()">
            <app-icon name="handshake" [size]="20" />{{ $requests().length ? 'Pedir más apoyo' : $search() ? 'Pedir apoyo de búsqueda a otro cuerpo' : 'Pedir apoyo a otro cuerpo' }}
          </button>
        }
      </section>
    }

    <app-form-sheet
      [open]="!!$draft()"
      [title]="$search() ? 'Pedir apoyo de búsqueda' : 'Pedir apoyo a otro cuerpo'"
      [description]="$search() ? 'Llega como alarma a su central. Su gente entra con su QR y ve tus sectores; sus equipos aparecen en tu tablero.' : 'Llega como alarma a su central, con la clave en su numeración.'"
      [autofocus]="false"
      (dismiss)="$draft.set(null)">
      @if ($draft(); as draft) {
        <app-section-label>Cuerpo</app-section-label>
        <div class="flex flex-wrap gap-2" role="group" aria-label="Cuerpo al que se pide">
          @for (agreement of $active(); track agreement.id) {
            <button app-choice-chip [selected]="draft.tenantId === agreement.tenant.id" (click)="patch({ tenantId: agreement.tenant.id })">{{ agreement.tenant.name }}</button>
          }
        </div>
        @if ($search()) {
          <app-section-label>Personas que necesitas · {{ $draftCount() }}</app-section-label>
          <ul class="flex flex-col" aria-label="Personas por capacidad">
            @for (option of capabilityOptions; track option.key) {
              @let people = draft.people.get(option.key) ?? 0;
              <li class="border-border flex items-center gap-2 border-t py-1">
                <label class="text-body min-w-0 grow" [class.font-bold]="people > 0" [for]="'mutual-aid-people-' + option.key">{{ option.label }}</label>
                <button app-button type="button" variant="text" [attr.aria-label]="'Una persona menos: ' + option.label" [disabled]="people === 0" (click)="stepPeople(option.key, -1)"><app-icon name="minus" [size]="18" /></button>
                <span class="w-20 shrink-0"><input app-input mono class="text-center" type="number" inputmode="numeric" enterkeyhint="next" min="0" [max]="maxPeople" [id]="'mutual-aid-people-' + option.key" [value]="people" (input)="setPeople(option.key, $any($event.target).value)" /></span>
                <button app-button type="button" variant="text" [attr.aria-label]="'Una persona más: ' + option.label" [disabled]="people >= maxPeople" (click)="stepPeople(option.key, 1)"><app-icon name="plus" [size]="18" /></button>
              </li>
            }
          </ul>
        } @else {
        <app-section-label>Qué necesitas · {{ $draftCount() }}</app-section-label>
        <ul class="flex flex-col" aria-label="Qué necesitas">
          @for (option of needOptions; track option.key) {
            @let count = draft.needs.get(option.key) ?? 0;
            <li class="border-border flex items-center gap-2 border-t py-1">
              <span class="text-body grow" [class.font-bold]="count > 0">{{ option.label }}</span>
              <button app-button type="button" variant="text" [attr.aria-label]="'Uno menos: ' + option.label" [disabled]="count === 0" (click)="step(option.key, -1)"><app-icon name="minus" [size]="18" /></button>
              <span class="text-body-lg w-6 text-center font-mono" aria-live="polite">{{ count }}</span>
              <button app-button type="button" variant="text" [attr.aria-label]="'Uno más: ' + option.label" [disabled]="count >= maxCount" (click)="step(option.key, 1)"><app-icon name="plus" [size]="18" /></button>
            </li>
          }
        </ul>
        }
        <app-field label="Mensaje (opcional)" for="mutual-aid-note" [hint]="$search() ? 'Sin punto de encuentro, se juntan en el puesto de mando de la búsqueda.' : 'Por ejemplo: entrar por el camino a Niebla, esperar en la cancha.'">
          <textarea app-input id="mutual-aid-note" rows="2" maxlength="300" [value]="draft.note" (input)="patch({ note: $any($event.target).value })"></textarea>
        </app-field>
        <div class="flex items-center justify-between gap-3">
          <span class="text-body">Urgente (suena como alarma)</span>
          <app-toggle ariaLabel="Urgente" [checked]="draft.urgent" (changed)="patch({ urgent: $event })" />
        </div>
        @if ($error(); as error) {
          <app-notice variant="warning">{{ error }}</app-notice>
        }
      }
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$draft.set(null)">Cancelar</button>
        <button app-button type="button" variant="primary" [disabled]="!$draftValid()" [loading]="$busy() === 'request'" (click)="request()"><app-icon name="send" [size]="18" />Pedir apoyo</button>
      </ng-container>
    </app-form-sheet>

    <app-form-sheet [open]="!!$view()" [title]="'Emergencia de ' + ($view()?.fromTenant?.name ?? 'el otro cuerpo')" [autofocus]="false" (dismiss)="closeView()">
      @if ($view(); as view) {
        <app-mutual-aid-view [view]="view" />
      }
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="closeView()">Cerrar</button>
      </ng-container>
    </app-form-sheet>
  `,
})
export class IncidentMutualAidComponent {
  readonly #api = inject(MutualAidApi);
  readonly #toast = inject(ToastService);
  readonly #confirm = inject(ConfirmService);
  readonly #reload = new Subject<void>();

  readonly $incidentId = input.required<string>({ alias: 'incidentId' });
  /** Con la emergencia cerrada, solo se lee. */
  readonly $editable = input(true, { alias: 'editable' });
  /** La emergencia es de apoyo a otro cuerpo (`mutualAid` de `GET /incidents/{id}`). */
  readonly $support = input<IncidentMutualAid | null | undefined>(null, { alias: 'support' });
  /** Contrato 62: la emergencia es una búsqueda de personas (se piden personas por capacidad, `kind: SEARCH`). */
  readonly $search = input(false, { alias: 'search' });

  protected readonly $requests = signal<readonly MutualAidRequest[]>([]);
  /** Los convenios activos (vacío sin permiso para leerlos: solo se sigue lo ya pedido). */
  protected readonly $agreements = signal<readonly MutualAidAgreement[]>([]);
  protected readonly $active = computed(() => this.$agreements().filter((agreement) => agreement.status === 'ACTIVE'));
  protected readonly $canRequest = computed(() => this.$editable() && this.$active().length > 0);
  protected readonly $busy = signal<string | null>(null);
  protected readonly $draft = signal<Draft | null>(null);
  protected readonly $error = signal<string | null>(null);
  protected readonly $view = signal<MutualAidView | null>(null);
  protected readonly $viewBusy = signal(false);
  protected readonly $now = signal(Date.now());
  protected readonly statusMeta = REQUEST_STATUS;
  protected readonly unitMeta = UNIT_STATUS;
  protected readonly needOptions = NEED_OPTIONS;
  protected readonly maxCount = MAX_NEED_COUNT;
  protected readonly capabilityOptions = CAPABILITY_OPTIONS;
  protected readonly maxPeople = MAX_SEARCH_PEOPLE;

  protected readonly $openCount = computed(() => this.$requests().filter(requestIsOpen).length);
  protected readonly $activeUnits = computed(() => this.$requests().reduce((sum, request) => sum + request.vehicles.filter(unitIsActive).length, 0));
  protected readonly $draftCount = computed(() => {
    const draft = this.$draft();
    return [...((this.$search() ? draft?.people.values() : draft?.needs.values()) ?? [])].reduce((sum, count) => sum + count, 0);
  });
  /** « · 2 carros» o, en una búsqueda, « · 12 en terreno». */
  protected readonly $headline = computed(() => {
    if (this.$search()) {
      const inField = this.$requests().reduce((sum, request) => sum + (request.search && !request.search.endedAt ? request.search.inField : 0), 0);
      return inField ? ` · ${inField} en terreno` : '';
    }
    const units = this.$activeUnits();
    return units ? ` · ${units} ${units === 1 ? 'carro' : 'carros'}` : '';
  });
  protected readonly $draftValid = computed(() => !!this.$draft()?.tenantId && this.$draftCount() > 0);

  /** El id ya recibido (el input no existe todavía en el constructor). */
  readonly #id = signal<string | null>(null);
  /** Un id por intento de «Pedir apoyo»: si se reintenta sin señal, el backend no crea dos pedidos. */
  #requestId: string | null = null;
  #viewRequestId: string | null = null;

  constructor() {
    const realtime = inject(RealtimeService);
    const ticks = realtime.watch({ rooms: () => [this.#id() ? `incident:${this.#id()}` : ''], types: ['mutual-aid.updated'], pollMs: 30_000 });
    merge(ticks, this.#reload)
      .pipe(
        exhaustMap(() => {
          const id = this.#id();
          if (!id || this.$support()) return EMPTY;
          return this.#api.incidentRequests(id).pipe(
            tap((requests) => this.$requests.set(requests)),
            // Sin permiso o sin señal: queda como estaba.
            catchError(() => EMPTY),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe();
    // La vista de B abierta se refresca con cada aviso.
    ticks.pipe(takeUntilDestroyed()).subscribe(() => {
      if (this.#viewRequestId && this.$view()) this.#loadView(this.#viewRequestId, false);
    });
    this.#api
      .agreements()
      .pipe(
        catchError(() => of([])),
        takeUntilDestroyed(),
      )
      .subscribe((agreements) => this.$agreements.set(agreements));
    // Otra emergencia en la misma pantalla (la central): se limpia y se vuelve a pedir.
    effect(() => {
      const id = this.$incidentId();
      untracked(() => {
        this.#id.set(id);
        this.$requests.set([]);
        this.$draft.set(null);
        this.#requestId = null;
        this.#reload.next();
      });
    });
    // «Sin respuesta · llamar» aparece con la hora.
    const timer = setInterval(() => this.$now.set(Date.now()), 20_000);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  // ---------- Pedir ----------
  protected openRequest() {
    const active = this.$active();
    this.$error.set(null);
    this.#requestId = null;
    this.$draft.set({ tenantId: active.length === 1 ? active[0].tenant.id : null, needs: new Map([['PUMP', 1]]), people: new Map([['FOOT', 10]]), note: '', urgent: true });
  }

  protected patch(patch: Partial<Draft>) {
    this.$draft.update((draft) => draft && { ...draft, ...patch });
  }

  protected step(key: NeedKey, delta: number) {
    this.$draft.update((draft) => {
      if (!draft) return draft;
      const needs = new Map(draft.needs);
      needs.set(key, Math.max(0, Math.min(MAX_NEED_COUNT, (needs.get(key) ?? 0) + delta)));
      return { ...draft, needs };
    });
  }

  protected stepPeople(key: SearchCapability, delta: number) {
    const current = this.$draft()?.people.get(key) ?? 0;
    this.setPeople(key, String(current + delta));
  }

  protected setPeople(key: SearchCapability, value: string) {
    const people = Math.floor(Number(value));
    this.$draft.update((draft) => {
      if (!draft) return draft;
      const map = new Map(draft.people);
      map.set(key, Number.isFinite(people) ? Math.max(0, Math.min(MAX_SEARCH_PEOPLE, people)) : 0);
      return { ...draft, people: map };
    });
  }

  protected request() {
    const draft = this.$draft();
    const incidentId = this.#id();
    if (!draft?.tenantId || !incidentId || !this.$draftValid() || this.$busy()) return;
    this.#requestId ??= crypto.randomUUID();
    this.$busy.set('request');
    this.$error.set(null);
    const search = this.$search();
    const needs = search ? searchNeedsBody(draft.people) : needsBody(draft.needs);
    this.#api.request(incidentId, { id: this.#requestId, tenantId: draft.tenantId, ...(search ? { kind: 'SEARCH' as const } : {}), needs, note: draft.note.trim() || null, urgent: draft.urgent }).subscribe({
      next: (request) => {
        this.#requestId = null;
        this.$busy.set(null);
        this.$draft.set(null);
        this.$requests.update((list) => [request, ...list.filter((item) => item.id !== request.id)]);
        this.#toast.show(`Pedimos apoyo a ${request.tenant.name}. Les llega como alarma.`, 'success');
      },
      error: (error: unknown) => {
        this.$busy.set(null);
        const { status } = readApiError(error);
        if (status !== 0 && status !== -1) this.#requestId = null;
        this.$error.set(mutualAidErrorText(error, 'No se pudo pedir el apoyo. Inténtalo de nuevo.'));
      },
    });
  }

  // ---------- Seguir ----------
  protected async cancel(request: MutualAidRequest) {
    const confirmed = await this.#confirm.ask({
      title: `Cancelar el pedido a ${request.tenant.name}`,
      message: request.vehicles.some(unitIsActive) ? 'Sus carros quedan liberados y vuelven a su cuerpo.' : 'Su central deja de verlo como pendiente.',
      confirmText: 'Cancelar pedido',
      destructive: true,
    });
    if (!confirmed) return;
    this.$busy.set(`cancel:${request.id}`);
    this.#api.cancel(request.id).subscribe({
      next: (next) => this.#replace(next, `Pedido a ${request.tenant.name} cancelado.`),
      error: (error: unknown) => this.#failed(error, 'No se pudo cancelar. Inténtalo de nuevo.'),
    });
  }

  protected async release(request: MutualAidRequest, unit: MutualAidUnit) {
    const confirmed = await this.#confirm.ask({
      title: `Liberar ${unit.code}`,
      message: `${unit.code} deja la emergencia y vuelve a ${request.tenant.name}. Su central recibe el aviso.`,
      confirmText: 'Liberar',
    });
    if (!confirmed) return;
    this.$busy.set(`release:${unit.id}`);
    this.#api.release(request.id, unit.id).subscribe({
      next: (next) => this.#replace(next, `${unit.code} liberado.`),
      error: (error: unknown) => this.#failed(error, 'No se pudo liberar. Inténtalo de nuevo.'),
    });
  }

  // ---------- Lo que ve B ----------
  protected openView(requestId: string) {
    this.#viewRequestId = requestId;
    this.#loadView(requestId, true);
  }

  protected closeView() {
    this.#viewRequestId = null;
    this.$view.set(null);
  }

  #loadView(requestId: string, user: boolean) {
    if (user) this.$viewBusy.set(true);
    this.#api.view(requestId).subscribe({
      next: (view) => {
        this.$viewBusy.set(false);
        if (this.#viewRequestId === requestId) this.$view.set(view);
      },
      error: (error: unknown) => {
        this.$viewBusy.set(false);
        const closed = readApiError(error).code === 'MUTUAL_AID_CLOSED';
        if (user || closed) {
          this.#toast.show(closed ? 'El apoyo ya terminó: la emergencia del otro cuerpo ya no se comparte.' : mutualAidErrorText(error, 'No se pudo abrir. Inténtalo de nuevo.'), 'warning');
          this.closeView();
        }
      },
    });
  }

  #replace(request: MutualAidRequest, text: string) {
    this.$busy.set(null);
    this.$requests.update((list) => list.map((item) => (item.id === request.id ? request : item)));
    this.#toast.show(text, 'success');
  }

  #failed(error: unknown, fallback: string) {
    this.$busy.set(null);
    this.#toast.show(mutualAidErrorText(error, fallback), 'error');
    this.#reload.next();
  }

  // ---------- Textos ----------
  protected title(support: IncidentMutualAid) {
    return supportTitle(support);
  }
  protected meta(request: MutualAidRequest) {
    return requestMeta(request);
  }
  protected answer(request: MutualAidRequest) {
    return answerText(request);
  }
  protected summary(request: MutualAidRequest) {
    return request.kind === 'SEARCH' && request.answer?.decision === 'ACCEPT' ? searchSummaryText(request.search) : null;
  }
  protected contact(request: MutualAidRequest) {
    return [request.radioChannel, request.commanderName ? `a cargo ${request.commanderName}` : null].filter(Boolean).join(' · ');
  }
  protected call(request: MutualAidRequest) {
    return shouldCall(request, this.$now());
  }
  protected requestOpen(request: MutualAidRequest) {
    return requestIsOpen(request);
  }
  protected active(unit: MutualAidUnit) {
    return unitIsActive(unit);
  }
  protected detail(unit: MutualAidUnit) {
    return unitDetail(unit);
  }
}
