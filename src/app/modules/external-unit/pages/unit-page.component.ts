import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, input, signal } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { AlarmToneService } from 'src/app/core/services/alarm-tone/alarm-tone.service';
import { ThemeService } from 'src/app/core/services/theme.service';
import { readApiError } from 'src/app/core/utils';
import { clockTime } from 'src/app/modules/dispatch/data-access/dispatch-labels';
import { fromGeoJson, shapeGeometries, TacticalMark } from 'src/app/shared/tactical-map';
import { LOGISTICS_REJECTION_LABELS, NEXT_STEP, REQUEST_KIND_LABELS, REQUEST_KINDS, REQUEST_STATUS, TANKER_STATES } from 'src/app/shared/logistics/logistics';
import { durationText, ExternalUnitPage, ExternalUnitPageEvent, PublicTaskForceApi, SECTOR_KIND_LABELS, TASK_FORCE_REJECTION_LABELS, taskForceErrorText, UNIT_KIND_LABELS } from 'src/app/shared/task-force';
import { BrandComponent, ButtonComponent, ChipComponent, ConfirmService, FieldComponent, FormSheetComponent, HeadingComponent, IconComponent, InputComponent, MapComponent, MapPoint, MapShape, NoticeComponent, SectionLabelComponent, SkeletonComponent, ChoiceChipComponent } from 'src/ui';
import { environment } from 'src/environments/environment';
import { forgetToken } from '../external-unit-storage';

const DEFAULT_REFRESH_S = 15;
const RELIEF_SOON_MINUTES = 60;

type State = 'loading' | 'ready' | 'unavailable';

/**
 * La página de una unidad externa (T-135 · contrato 53), en `/u/<token>`, sin cuenta: antes de la confirmación, «Esperando
 * confirmación del mando»; después, su sector con el jefe y el canal, su tarea, las alertas forestales (con sonido y
 * vibración mientras está abierta), el mapa de su sector con rutas de escape, zonas seguras, perímetro y frentes, y sus
 * horas con el aviso de relevo. Se actualiza cada 15 s con ETag. No muestra otras unidades, voluntarios ni la bitácora.
 */
@Component({
  selector: 'app-external-unit-page',
  imports: [BrandComponent, ButtonComponent, ChipComponent, ChoiceChipComponent, FieldComponent, FormSheetComponent, HeadingComponent, IconComponent, InputComponent, MapComponent, NoticeComponent, SectionLabelComponent, SkeletonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'ion-page bg-background' },
  template: `
    <div class="pt-safe pb-safe flex min-h-0 flex-1 flex-col overflow-y-auto">
      <main class="mx-auto flex w-full max-w-2xl flex-col gap-4 px-4 pt-4 pb-6">
        @switch ($state()) {
          @case ('loading') {
            @if ($problem(); as problem) {
              <app-notice variant="warning" icon="wifi-off">{{ problem }}</app-notice>
            }
            <div role="status"><span class="sr-only">Abriendo la página de la unidad…</span><app-skeleton size="3xl" shape="card" /></div>
          }
          @case ('unavailable') {
            <div class="flex flex-col items-center gap-4 py-16 text-center">
              <app-icon name="link-2-off" [size]="48" class="text-muted-foreground" />
              <h1 app-heading>Esta página ya no está disponible</h1>
              <p class="text-body-lg text-muted-foreground">La unidad se retiró, el mando cerró el enlace o terminó la emergencia.</p>
            </div>
          }
          @case ('ready') {
            @if ($page(); as page) {
              @let unit = page.unit;
              <header class="flex flex-col gap-1">
                @if (page.incident; as incident) {
                  <span class="text-label text-muted-foreground uppercase">{{ incident.drill ? 'Simulacro · ' : '' }}{{ incident.tenantName }} · Emergencia N° {{ incident.number }}</span>
                }
                <h1 app-heading class="font-mono">{{ unit.callSign }}</h1>
                <p class="text-body text-muted-foreground">{{ unit.agencyName }} · {{ kindLabel(unit.kind) }} · {{ unit.peopleCount }} {{ unit.peopleCount === 1 ? 'persona' : 'personas' }}</p>
              </header>

              @if ($problem(); as problem) {
                <app-notice variant="warning" icon="wifi-off">{{ problem }}</app-notice>
              }
              @if ($error(); as error) {
                <app-notice variant="critical" dismissible (dismissed)="$error.set(null)">{{ error }}</app-notice>
              }

              <!-- Las alertas forestales que esta unidad no ha marcado «Visto», arriba de todo. -->
              @for (alert of $pendingAlerts(); track alert.id) {
                <app-notice variant="critical" icon="triangle-alert" title="Alerta">
                  <span class="flex flex-wrap items-center justify-between gap-3">
                    <span>{{ alert.text }} · {{ clock(alert.raisedAt) }}</span>
                    <button app-button type="button" variant="outline" (click)="acknowledge(alert.id)">
                      <app-icon name="check" [size]="20" />
                      Visto
                    </button>
                  </span>
                </app-notice>
              }

              @if (!page.confirmed) {
                <app-notice variant="info" icon="clock" title="Esperando confirmación del mando">
                  El mando ya recibió tu unidad. Cuando la confirme, aquí verás tu sector, tu tarea y las alertas. Esta página se actualiza sola.
                </app-notice>
              } @else {
                @if ($relief(); as relief) {
                  <app-notice [variant]="relief.due ? 'critical' : 'warning'" [icon]="relief.due ? 'triangle-alert' : 'clock'" [title]="relief.due ? 'Relevo' : 'Relevo pronto'">
                    Llevan {{ duration($fieldMinutes()) }} en terreno. Coordina el relevo con el jefe del sector.
                  </app-notice>
                }
                <section class="bg-card border-border rounded-card flex flex-col gap-2 border p-4" aria-labelledby="u-sector">
                  <app-section-label id="u-sector">Tu sector</app-section-label>
                  @if (page.sector; as sector) {
                    <span class="text-card-title font-bold">{{ sector.code ? 'Sector ' + sector.code + ' · ' : '' }}{{ sector.name }}</span>
                    <span class="text-body text-muted-foreground">{{ sectorKind(sector.kind) }}</span>
                    <dl class="text-body-lg grid gap-1">
                      <div class="flex flex-wrap gap-2"><dt class="text-muted-foreground">Jefe:</dt><dd class="font-bold">{{ sector.leaderName ?? 'Sin jefe' }}</dd></div>
                      <div class="flex flex-wrap gap-2"><dt class="text-muted-foreground">Canal:</dt><dd class="font-mono font-bold">{{ sector.radioChannel ?? 'Sin canal' }}</dd></div>
                      @if (sector.objective) {
                        <div class="flex flex-wrap gap-2"><dt class="text-muted-foreground">Objetivo:</dt><dd>{{ sector.objective }}</dd></div>
                      }
                    </dl>
                  } @else {
                    <p class="text-body-lg">Área de espera. El mando te asignará un sector.</p>
                  }
                  @if (page.task; as task) {
                    <p class="text-body-lg"><b>Tarea:</b> {{ task.label }}{{ task.detail ? ' · ' + task.detail : '' }}</p>
                  }
                </section>

                @if ($center(); as center) {
                  <section class="flex flex-col gap-2" aria-labelledby="u-map">
                    <app-section-label id="u-map">Mapa de tu sector</app-section-label>
                    @if (page.map?.hazards?.length) {
                      <app-notice variant="warning" icon="triangle-alert">Riesgo en tu sector: {{ hazardNames(page.map!.hazards) }}</app-notice>
                    }
                    <app-map class="rounded-card border-border h-80 border" label="Mapa del sector: rutas de escape, zonas seguras y el fuego" [tilesUrl]="tilesUrl" [dark]="$dark()" [center]="center" [zoom]="15" [shapes]="$shapes()" />
                    <ul class="text-caption flex flex-wrap gap-x-4 gap-y-1" aria-label="Qué hay en el mapa">
                      <li class="inline-flex items-center gap-1.5"><app-icon name="route" [size]="14" />Rutas de escape</li>
                      <li class="inline-flex items-center gap-1.5"><app-icon name="shield-check" [size]="14" />Zonas seguras</li>
                      <li class="inline-flex items-center gap-1.5"><app-icon name="flame" [size]="14" />Frente y perímetro del fuego</li>
                      @if (page.map?.hazards?.length) {
                        <li class="inline-flex items-center gap-1.5"><app-icon name="triangle-alert" [size]="14" />Riesgos y focos de tu sector</li>
                      }
                    </ul>
                  </section>
                }

                <section class="flex flex-col gap-2" aria-labelledby="u-hours">
                  <app-section-label id="u-hours">Horas en terreno</app-section-label>
                  <div class="flex flex-wrap items-center gap-2">
                    <span class="text-status-code font-mono">{{ duration($fieldMinutes()) }}</span>
                    @if (unit.restingSince) {
                      <app-chip variant="info"><app-icon name="coffee" [size]="14" />Descansando desde {{ clock(unit.restingSince) }}</app-chip>
                    }
                    @if (unit.arrivedAt) {
                      <span class="text-body text-muted-foreground">Llegaron {{ clock(unit.arrivedAt) }}</span>
                    }
                  </div>
                </section>
              }

              <!-- Contrato 54: pedir a logística y, si la unidad es cisterna, su vuelta (solo confirmada). -->
              @if (page.confirmed && page.logistics; as lg) {
                <section class="bg-card border-border rounded-card flex flex-col gap-3 border p-4" aria-labelledby="u-logistics">
                  <h2 id="u-logistics"><app-section-label>Logística</app-section-label></h2>
                  @if (lg.tanker; as tanker) {
                    @let next = nextStep(tanker.state);
                    <p class="text-body flex flex-wrap items-center gap-2">
                      <span class="grow font-bold">Cisterna{{ tanker.capacityLiters ? ' · ' + tanker.capacityLiters.toLocaleString('es-CL') + ' L' : '' }}</span>
                      <app-chip [variant]="tankerState(tanker.state).tone"><app-icon [name]="tankerState(tanker.state).icon" [size]="14" />{{ tankerState(tanker.state).label }}</app-chip>
                    </p>
                    @if (next.step === 'AT_POINT') {
                      <div class="flex flex-wrap gap-2" role="radiogroup" aria-label="Punto de carga">
                        @for (point of lg.points; track point.id) {
                          <button app-choice-chip [selected]="$pointId() === point.id" (click)="$pointId.set(point.id)">{{ point.name }}{{ point.queue ? ' · cola ' + point.queue : '' }}</button>
                        } @empty {
                          <span class="text-body text-muted-foreground">El mando todavía no activa un punto de carga.</span>
                        }
                      </div>
                    }
                    <button app-button type="button" size="lg" [disabled]="next.step === 'AT_POINT' && !$pointId() && lg.points.length !== 1" (click)="markStep(next.step, lg.points)">
                      <app-icon [name]="next.icon" [size]="20" />
                      {{ next.label }}
                    </button>
                  }
                  <p class="text-body text-muted-foreground">{{ lg.lastFoodAt ? 'Comieron a las ' + clock(lg.lastFoodAt) : 'Sin comida registrada' }} · {{ lg.lastHydrationAt ? 'bebieron a las ' + clock(lg.lastHydrationAt) : 'sin hidratación registrada' }}</p>
                  @for (request of lg.requests; track request.id) {
                    @if (request.status !== 'DELIVERED' && request.status !== 'CANCELLED') {
                      <p class="text-body flex flex-wrap items-center gap-2">
                        <span class="grow">Pedido: {{ requestKind(request.kind) }}{{ request.quantity ? ' · ' + request.quantity : '' }}</span>
                        <app-chip [variant]="requestStatus(request.status).tone">{{ requestStatus(request.status).label }}</app-chip>
                      </p>
                    }
                  }
                  <div class="flex flex-wrap gap-2" role="group" aria-label="Pedir a logística">
                    @for (item of requestKinds; track item.kind) {
                      @if (item.kind !== 'OTHER' && item.kind !== 'MATERIAL') {
                        <button app-button type="button" variant="tonal" (click)="askLogistics(item.kind)"><app-icon [name]="item.icon" [size]="18" />Pedir {{ item.label.toLowerCase() }}</button>
                      }
                    }
                  </div>
                </section>
              }

              <section class="flex flex-col gap-2" aria-label="Acciones de la unidad">
                <div class="flex flex-wrap gap-2">
                  @if (page.confirmed) {
                    @if (page.status === 'EN_ROUTE') {
                      <button app-button type="button" size="lg" (click)="send('ARRIVED')">
                        <app-icon name="map-pin" [size]="20" />
                        Llegamos
                      </button>
                    }
                    @if (unit.restingSince) {
                      <button app-button type="button" size="lg" variant="tonal" (click)="send('BACK_TO_WORK')">Volvimos a trabajar</button>
                    } @else if (page.status !== 'EN_ROUTE') {
                      <button app-button type="button" size="lg" variant="tonal" (click)="send('RESTING')">
                        <app-icon name="coffee" [size]="20" />
                        Descansando
                      </button>
                    }
                  }
                  <button app-button type="button" size="lg" variant="tonal" (click)="openPeople()">
                    <app-icon name="users" [size]="20" />
                    Corregir personas
                  </button>
                  <button app-button type="button" size="lg" variant="outline" (click)="release()">
                    <app-icon name="log-out" [size]="20" />
                    Nos retiramos
                  </button>
                </div>
              </section>

              <footer class="border-border text-caption text-muted-foreground mt-2 flex flex-col items-center gap-1.5 border-t pt-4 text-center">
                <span>Esta página se actualiza sola{{ $updatedAt() ? ' · ' + $updatedAt() : '' }}. Déjala abierta para escuchar las alertas.</span>
                <span>Para una emergencia, llama al 132.</span>
                <span class="inline-flex items-center gap-1.5"><app-brand variant="simbolo-color" [height]="16" decorative />Generado con GERAB</span>
              </footer>
            }
          }
        }
      </main>
    </div>

    <app-form-sheet [open]="$peopleOpen()" title="Corregir personas" (dismiss)="$peopleOpen.set(false)">
      <app-field label="Personas en la unidad" for="u-people">
        <input app-input id="u-people" type="number" inputmode="numeric" min="1" max="200" enterkeyhint="next" [value]="$peopleCount()" (input)="$peopleCount.set($any($event.target).value)" />
      </app-field>
      <app-field label="Nombres (opcional, uno por línea)" for="u-names" hint="Sin RUT.">
        <textarea app-input id="u-names" rows="4" [value]="$names()" (input)="$names.set($any($event.target).value)"></textarea>
      </app-field>
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$peopleOpen.set(false)">Cancelar</button>
        <button app-button type="button" [disabled]="!$peopleValid()" (click)="savePeople()">
          <app-icon name="check" [size]="20" />
          Guardar
        </button>
      </ng-container>
    </app-form-sheet>
  `,
})
export class ExternalUnitPageComponent {
  readonly #api = inject(PublicTaskForceApi);
  readonly #theme = inject(ThemeService);
  readonly #tone = inject(AlarmToneService);
  readonly #confirm = inject(ConfirmService);

  /** De la ruta `/u/:token`. */
  readonly token = input.required<string>();

  protected readonly tilesUrl = environment.mapTilesUrl;
  protected readonly clock = clockTime;
  protected readonly duration = durationText;
  protected readonly $state = signal<State>('loading');
  protected readonly $page = signal<ExternalUnitPage | null>(null);
  protected readonly $fetchedAt = signal(Date.now());
  protected readonly $now = signal(Date.now());
  protected readonly $problem = signal<string | null>(null);
  protected readonly $error = signal<string | null>(null);
  protected readonly $updatedAt = signal<string | null>(null);
  protected readonly $peopleOpen = signal(false);
  protected readonly $peopleCount = signal('');
  protected readonly $names = signal('');
  /** Las alertas marcadas «Visto» en esta página mientras el backend lo confirma. */
  readonly #acknowledged = signal<ReadonlySet<string>>(new Set());
  readonly #heard = new Set<string>();
  #etag: string | null = null;
  #timer: ReturnType<typeof setTimeout> | null = null;

  protected readonly $dark = computed(() => this.#theme.$resolvedMode() === 'dark');
  protected readonly $pendingAlerts = computed(() => (this.$page()?.alerts ?? []).filter((alert) => !alert.acknowledged && !this.#acknowledged().has(alert.id)));
  /** Las horas siguen corriendo desde la lectura mientras la unidad trabaja. */
  protected readonly $fieldMinutes = computed(() => {
    const unit = this.$page()?.unit;
    if (!unit) return 0;
    const working = !unit.restingSince && !!unit.arrivedAt;
    return unit.fieldMinutes + (working ? Math.max(0, (this.$now() - this.$fetchedAt()) / 60_000) : 0);
  });
  protected readonly $relief = computed(() => {
    const unit = this.$page()?.unit;
    if (!unit?.reliefDueAt || unit.restingSince) return null;
    const dueAt = Date.parse(unit.reliefDueAt);
    if (this.$now() >= dueAt) return { due: true };
    if (this.$now() >= dueAt - RELIEF_SOON_MINUTES * 60_000) return { due: false };
    return null;
  });
  protected readonly $peopleValid = computed(() => {
    const people = Number(this.$peopleCount());
    return Number.isInteger(people) && people >= 1 && people <= 200;
  });

  protected hazardNames(hazards: readonly Readonly<{ kind: string; name: string | null }>[]): string {
    return hazards.map((hazard) => hazard.name ?? (hazard.kind === 'FIRE' ? 'Foco' : 'Riesgo')).join(', ');
  }

  protected readonly $shapes = computed<MapShape[]>(() => {
    const map = this.$page()?.map;
    if (!map) return [];
    const geometry = (g: unknown) => shapeGeometries(fromGeoJson(g as TacticalMark['geometry']));
    const shapes: MapShape[] = [];
    if (map.sectorArea) geometry(map.sectorArea).forEach((g, part) => shapes.push({ id: `sector-${part}`, geometry: g, tone: 'info', dashed: true, label: part ? undefined : 'Tu sector' }));
    if (map.perimeter) geometry(map.perimeter).forEach((g, part) => shapes.push({ id: `perimeter-${part}`, geometry: g, tone: 'accent', hatch: true, symbol: part ? undefined : 'PERIMETER', label: part ? undefined : 'Perímetro' }));
    map.fireFronts.forEach((front) => geometry(front.geometry).forEach((g, part) => shapes.push({ id: `front-${front.id}-${part}`, geometry: g, tone: 'alarm', symbol: part ? undefined : 'FIRE_FRONT', label: part ? undefined : (front.name ?? 'Frente') })));
    map.escapeRoutes.forEach((route) => geometry(route.geometry).forEach((g, part) => shapes.push({ id: `route-${route.id}-${part}`, geometry: g, tone: 'success', dashed: true, symbol: part ? undefined : 'ESCAPE_ROUTE', label: part ? undefined : (route.name ?? 'Ruta de escape') })));
    map.safetyZones.forEach((zone) => geometry(zone.geometry).forEach((g, part) => shapes.push({ id: `safe-${zone.id}-${part}`, geometry: g, tone: 'success', symbol: part ? undefined : 'SAFETY_ZONE', label: part ? undefined : (zone.name ?? 'Zona segura') })));
    // Adenda 1 del contrato 53: los riesgos y focos que caen en el área de su sector.
    map.hazards.forEach((hazard) => geometry(hazard.geometry).forEach((g, part) => shapes.push({ id: `hazard-${hazard.id}-${part}`, geometry: g, tone: hazard.kind === 'FIRE' ? 'alarm' : 'warning', symbol: part ? undefined : hazard.kind === 'FIRE' ? 'FIRE' : 'HAZARD', label: part ? undefined : (hazard.name ?? (hazard.kind === 'FIRE' ? 'Foco' : 'Riesgo')) })));
    return shapes;
  });
  /** El centro del mapa: el área del sector, si no el perímetro, una zona segura o una ruta. */
  protected readonly $center = computed<MapPoint | null>(() => {
    const map = this.$page()?.map;
    if (!map) return null;
    for (const candidate of [map.sectorArea, map.perimeter, map.safetyZones[0]?.geometry, map.escapeRoutes[0]?.geometry, map.fireFronts[0]?.geometry]) {
      const point = candidate ? centerOf((candidate as { coordinates?: unknown }).coordinates) : null;
      if (point) return point;
    }
    return null;
  });

  constructor() {
    const meta = inject(Meta);
    inject(Title).setTitle('Página de la unidad');
    meta.updateTag({ name: 'robots', content: 'noindex, nofollow' });
    meta.updateTag({ name: 'referrer', content: 'no-referrer' });
    const tick = setInterval(() => this.$now.set(Date.now()), 30_000);
    inject(DestroyRef).onDestroy(() => {
      clearInterval(tick);
      if (this.#timer) clearTimeout(this.#timer);
      meta.removeTag('name="robots"');
      meta.removeTag('name="referrer"');
    });
    queueMicrotask(() => this.#load());
  }

  protected kindLabel(kind: keyof typeof UNIT_KIND_LABELS): string {
    return UNIT_KIND_LABELS[kind];
  }

  protected sectorKind(kind: keyof typeof SECTOR_KIND_LABELS): string {
    return SECTOR_KIND_LABELS[kind];
  }

  protected acknowledge(alertId: string) {
    this.#acknowledged.update((set) => new Set([...set, alertId]));
    this.#post({ type: 'ALERT_ACKNOWLEDGED', alertId });
  }

  // ---------- Contrato 54: logística ----------
  protected readonly requestKinds = REQUEST_KINDS;
  protected readonly $pointId = signal<string | null>(null);
  protected readonly nextStep = (state: keyof typeof NEXT_STEP) => NEXT_STEP[state];
  protected readonly tankerState = (state: keyof typeof TANKER_STATES) => TANKER_STATES[state];
  protected readonly requestStatus = (status: keyof typeof REQUEST_STATUS) => REQUEST_STATUS[status];
  protected readonly requestKind = (kind: keyof typeof REQUEST_KIND_LABELS) => REQUEST_KIND_LABELS[kind].toLowerCase();

  /** Un toque: «Pedir agua para beber» para toda la unidad (el mando ve cuántos son). */
  protected askLogistics(kind: 'WATER' | 'FOOD' | 'HYDRATION' | 'FUEL' | 'MATERIAL' | 'OTHER') {
    this.#post({ type: 'LOGISTICS_REQUESTED', kind, quantity: this.$page()?.unit?.peopleCount ?? undefined });
  }

  protected markStep(step: 'AT_POINT' | 'LOADED' | 'DELIVERING' | 'EMPTY', points: readonly Readonly<{ id: string }>[]) {
    const pointId = step === 'AT_POINT' ? (this.$pointId() ?? (points.length === 1 ? points[0]!.id : undefined)) : undefined;
    this.#post({ type: 'TANKER_CYCLE_MARKED', step, ...(pointId ? { pointId } : {}) });
  }

  protected send(type: 'ARRIVED' | 'RESTING' | 'BACK_TO_WORK') {
    this.#post({ type });
  }

  protected openPeople() {
    const unit = this.$page()?.unit;
    this.$peopleCount.set(String(unit?.peopleCount ?? ''));
    this.$names.set((unit?.people ?? []).join('\n'));
    this.$peopleOpen.set(true);
  }

  protected savePeople() {
    if (!this.$peopleValid()) return;
    const people = this.$names()
      .split('\n')
      .map((name) => name.trim())
      .filter(Boolean);
    this.#post({ type: 'PEOPLE_COUNT_SET', peopleCount: Number(this.$peopleCount()), people });
    this.$peopleOpen.set(false);
  }

  protected async release() {
    const ok = await this.#confirm.ask({
      title: '¿Se retiran de la emergencia?',
      message: 'El mando verá que la unidad se retiró y esta página dejará de funcionar.',
      confirmText: 'Nos retiramos',
      destructive: true,
    });
    if (ok) this.#post({ type: 'RELEASED' });
  }

  #post(input: Omit<ExternalUnitPageEvent, 'id' | 'occurredAt'>) {
    const event = { ...input, id: crypto.randomUUID(), occurredAt: new Date().toISOString() } as ExternalUnitPageEvent;
    this.#api.events(this.token(), [event]).subscribe({
      next: ([result]) => {
        if (result?.status === 'REJECTED') this.$error.set(result.code === 'NOT_CONFIRMED' ? 'El mando todavía no confirma la unidad.' : `No se registró: ${TASK_FORCE_REJECTION_LABELS[result.code ?? ''] ?? LOGISTICS_REJECTION_LABELS[result.code ?? ''] ?? 'intenta de nuevo'}.`);
        else if (input.type === 'LOGISTICS_REQUESTED') this.$error.set(null);
        this.#reload();
      },
      error: (error: unknown) => {
        if (readApiError(error).status === 404) return this.#unavailable();
        this.$error.set(taskForceErrorText(error, 'No se pudo enviar. Revisa la conexión e intenta de nuevo.'));
      },
    });
  }

  #reload() {
    if (this.#timer) clearTimeout(this.#timer);
    this.#load();
  }

  #load() {
    this.#api.page(this.token(), this.#etag).subscribe({
      next: (result) => {
        if (result) {
          this.#etag = result.etag;
          this.$page.set(result.page);
          this.$fetchedAt.set(Date.now());
          this.#ring(result.page);
        }
        this.$state.set('ready');
        this.$problem.set(null);
        this.$updatedAt.set(clockTime(new Date().toISOString()));
        this.#schedule(this.$page()?.refreshSeconds || DEFAULT_REFRESH_S);
      },
      error: (error: unknown) => {
        const { status } = readApiError(error);
        if (status === 404) return this.#unavailable();
        const retry = status === 429 ? Number(error instanceof HttpErrorResponse ? error.headers.get('Retry-After') : null) || 30 : DEFAULT_REFRESH_S;
        this.$problem.set(status === 429 ? 'Espera un momento: la página se actualizará sola.' : 'Sin conexión. Mostramos lo último que llegó y seguimos intentando.');
        this.#schedule(retry);
      },
    });
  }

  /** Cada alerta nueva suena una vez (dos pitidos) y vibra, mientras la página está abierta. */
  #ring(page: ExternalUnitPage) {
    const fresh = page.alerts.filter((alert) => !alert.acknowledged && !this.#heard.has(alert.id));
    if (!fresh.length) return;
    fresh.forEach((alert) => this.#heard.add(alert.id));
    void this.#tone.play('DOUBLE', { repeat: false });
    try {
      // El navegador solo deja vibrar después de que la persona tocó la página.
      if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.([400, 200, 400]);
    } catch {
      // Sin vibración en este equipo.
    }
  }

  #schedule(seconds: number) {
    if (this.#timer) clearTimeout(this.#timer);
    this.#timer = setTimeout(() => this.#load(), seconds * 1000);
  }

  #unavailable() {
    forgetToken(this.token());
    this.$page.set(null);
    this.$state.set('unavailable');
    if (this.#timer) clearTimeout(this.#timer);
  }
}

/** El centro del rectángulo que contiene unas coordenadas GeoJSON (Point, LineString, Polygon o MultiPolygon). */
function centerOf(coordinates: unknown): MapPoint | null {
  const points: [number, number][] = [];
  const walk = (value: unknown) => {
    if (!Array.isArray(value)) return;
    if (typeof value[0] === 'number' && typeof value[1] === 'number') points.push([value[0], value[1]]);
    else value.forEach(walk);
  };
  walk(coordinates);
  if (!points.length) return null;
  const lngs = points.map(([lng]) => lng);
  const lats = points.map(([, lat]) => lat);
  return { lng: (Math.min(...lngs) + Math.max(...lngs)) / 2, lat: (Math.min(...lats) + Math.max(...lats)) / 2 };
}
