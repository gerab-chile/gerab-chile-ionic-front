import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, input, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { Meta, Title } from '@angular/platform-browser';
import { ThemeService } from 'src/app/core/services/theme.service';
import { readApiError } from 'src/app/core/utils';
import { alertClock, COMMUNITY_ALERT_KINDS, pointInRing, PublicCommunityAlert, PublicCommunityAlertApi, zoneRing } from 'src/app/shared/community-alerts';
import { BrandComponent, CrestComponent, DrillBannerComponent, IconComponent, MapArea, MapComponent, MapMarker, MapPoint, NoticeComponent, SkeletonComponent } from 'src/ui';
import { environment } from 'src/environments/environment';

/** Si el backend no lo dice. */
const DEFAULT_REFRESH_S = 15;
/** Si un 429 no trae `Retry-After`. */
const DEFAULT_RETRY_S = 30;

type State = 'loading' | 'ready' | 'unavailable';
type Place = 'idle' | 'locating' | 'denied' | 'ready';

/**
 * Aviso a la comunidad (T-151 · contrato 72), en `/a/<token>`, sin cuenta: la lámina `AlertaComunidad`. La franja con
 * «Quédese adentro» o «Evacúe ahora», el mapa con la zona y el punto de encuentro, la instrucción y sus pasos, el 132 y
 * el aviso de SENAPRED. Se refresca sola con ETag cada `refreshSeconds`: un cambio del mando aparece sin recargar.
 * «Usted está aquí» usa la ubicación del teléfono solo en el teléfono: nunca se envía.
 */
@Component({
  selector: 'app-public-community-alert',
  imports: [BrandComponent, CrestComponent, DrillBannerComponent, IconComponent, MapComponent, NoticeComponent, SkeletonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'ion-page bg-background' },
  template: `
    <div class="pt-safe pb-safe flex min-h-0 flex-1 flex-col overflow-y-auto">
      @switch ($state()) {
        @case ('loading') {
          <main class="mx-auto flex w-full max-w-2xl flex-col gap-4 px-4 pt-4 pb-6">
            @if ($problem(); as problem) {
              <app-notice variant="warning" [icon]="$problemIcon()">{{ problem }}</app-notice>
            }
            <div role="status"><span class="sr-only">Cargando el aviso…</span><app-skeleton size="3xl" shape="card" /></div>
          </main>
        }
        @case ('unavailable') {
          <main class="mx-auto flex w-full max-w-2xl flex-col items-center gap-4 px-4 py-16 text-center">
            <app-icon name="link-2-off" [size]="48" class="text-muted-foreground" />
            <h1 class="font-display text-screen-title font-bold">Este aviso ya no está disponible</h1>
            <p class="text-body-lg text-muted-foreground">Para una emergencia, llame al 132.</p>
          </main>
        }
        @case ('ready') {
          @if ($data(); as data) {
            @let ended = data.status === 'ENDED';
            @if (data.isDrill) {
              <app-drill-banner class="px-4 pt-4" />
            }
            <header
              class="flex flex-col gap-1.5 px-4 py-4"
              [class]="ended ? 'bg-success text-background' : data.kind === 'EVACUATE' ? 'bg-primary text-primary-foreground' : 'bg-alarm text-alarm-foreground'">
              <span class="text-caption inline-flex items-center gap-2 tracking-wider uppercase">
                <app-crest [src]="data.tenant.badgeUrl" [name]="data.tenant.name" [size]="24" />
                {{ $issuer() }} · aviso oficial
              </span>
              <h1 class="font-display text-alarm-title inline-flex items-center gap-2 font-bold">
                <app-icon [name]="ended ? 'circle-check' : kinds[data.kind].icon" [size]="32" [strokeWidth]="2.4" />
                {{ ended ? 'Terminó el aviso' : kinds[data.kind].title }}
              </h1>
              <span class="text-body">{{ ended ? 'A las ' + clock(data.endedAt) + ' · ' + data.zone.label : 'Actualizado ' + clock(data.updatedAt) + ' · se actualiza solo' }}</span>
            </header>

            <app-map
              class="h-72 shrink-0"
              [label]="'Mapa de la zona ' + data.zone.label + (data.meetingPoint ? ' y el punto de encuentro' : '')"
              [tilesUrl]="tilesUrl"
              [dark]="$dark()"
              [center]="$center()"
              [zoom]="15"
              [areas]="$areas()"
              [markers]="$markers()" />

            <main class="mx-auto flex w-full max-w-2xl flex-col gap-3 px-4 pt-4 pb-6">
              @if ($problem(); as problem) {
                <app-notice variant="warning" [icon]="$problemIcon()">{{ problem }}</app-notice>
              }

              @switch ($place()) {
                @case ('ready') {
                  <p class="text-body-lg inline-flex items-center gap-2 font-bold" role="status">
                    <app-icon [name]="$inside() ? 'triangle-alert' : 'circle-check'" [size]="20" />
                    {{ $inside() ? 'Usted está dentro de la zona marcada.' : 'Usted está fuera de la zona marcada.' }}
                  </p>
                }
                @case ('denied') {
                  <p class="text-caption text-muted-foreground">No pudimos ver dónde está. Revise el mapa: la zona marcada es {{ data.zone.label }}.</p>
                }
                @default {
                  @if (!ended) {
                    <button type="button" class="text-accent min-h-touch inline-flex items-center gap-1.5 self-start font-bold" [disabled]="$place() === 'locating'" (click)="locate()">
                      <app-icon name="locate-fixed" [size]="18" />{{ $place() === 'locating' ? 'Buscando su ubicación…' : '¿Estoy dentro de la zona?' }}
                    </button>
                  }
                }
              }

              @if (ended) {
                <div class="bg-card border-success rounded-card flex flex-col gap-1.5 border-2 p-4">
                  <span class="text-body-lg font-bold">{{ data.endMessage ?? 'El aviso terminó.' }}</span>
                  <span class="text-body text-muted-foreground">Siga las indicaciones de Bomberos y Carabineros en el lugar.</span>
                </div>
              } @else {
                <div class="bg-card rounded-card flex flex-col gap-1.5 border-2 p-4" [class]="data.kind === 'EVACUATE' ? 'border-primary' : 'border-alarm'">
                  <span class="text-body-lg font-bold">{{ data.instruction }}</span>
                  @if (data.detail) {
                    <span class="text-body text-muted-foreground">{{ data.detail }}</span>
                  }
                </div>
                @if (data.steps.length) {
                  <ol class="flex flex-col gap-2" aria-label="Pasos">
                    @for (step of data.steps; track $index) {
                      <li class="text-body-lg flex gap-2.5"><span class="font-mono" aria-hidden="true">{{ $index + 1 }}.</span><span>{{ step }}</span></li>
                    }
                  </ol>
                }
                @if (data.meetingPoint; as meeting) {
                  <p class="text-body-lg inline-flex items-center gap-2"><app-icon name="flag" [size]="20" class="text-success" /><b>Punto de encuentro:</b> {{ meeting.label }}</p>
                  <a class="text-accent min-h-touch inline-flex items-center gap-1.5 self-start font-bold" target="_blank" rel="noopener noreferrer" [href]="directionsUrl(meeting.location)">
                    <app-icon name="navigation" [size]="18" />Cómo llegar al punto de encuentro
                  </a>
                }
              }

              <a href="tel:132" class="bg-foreground text-background rounded-field min-h-touch text-body-lg mt-1 flex items-center justify-center gap-2 py-3 font-bold">
                <app-icon name="phone" [size]="20" />Emergencias: llamar al 132
              </a>
              <p class="text-caption text-muted-foreground">Este aviso no reemplaza las alertas oficiales de SENAPRED. Vence al terminar la emergencia.</p>

              <footer class="border-border text-caption text-muted-foreground mt-2 flex flex-col items-center gap-1.5 border-t pt-4 text-center">
                <span>Esta página se actualiza sola{{ $checkedAt() ? ' · revisada ' + $checkedAt() : '' }}.</span>
                <span class="inline-flex items-center gap-1.5"><app-brand variant="simbolo-color" [height]="16" decorative />Generado con GERAB</span>
              </footer>
            </main>
          }
        }
      }
    </div>
  `,
})
export class PublicCommunityAlertComponent {
  readonly #api = inject(PublicCommunityAlertApi);
  readonly #theme = inject(ThemeService);

  /** De la ruta `/a/:token` (`withComponentInputBinding`). */
  readonly token = input.required<string>();

  protected readonly tilesUrl = environment.mapTilesUrl;
  protected readonly kinds = COMMUNITY_ALERT_KINDS;
  protected readonly clock = alertClock;

  protected readonly $state = signal<State>('loading');
  protected readonly $data = signal<PublicCommunityAlert | null>(null);
  protected readonly $problem = signal<string | null>(null);
  protected readonly $problemIcon = signal<'clock' | 'wifi-off'>('wifi-off');
  protected readonly $checkedAt = signal<string | null>(null);
  protected readonly $dark = computed(() => this.#theme.$resolvedMode() === 'dark');
  protected readonly $place = signal<Place>('idle');
  readonly #me = signal<MapPoint | null>(null);

  /** «Bomberos de Quilpué» (la comuna de la emergencia) o el nombre del cuerpo. */
  protected readonly $issuer = computed(() => {
    const tenant = this.$data()?.tenant;
    if (!tenant) return '';
    return tenant.commune ? `Bomberos de ${tenant.commune}` : tenant.name;
  });

  readonly #ring = computed(() => zoneRing(this.$data()?.zone.geometry));

  /** El centro de la zona para abrir el mapa (después encuadra el área entera). */
  protected readonly $center = computed<MapPoint>(() => {
    const ring = this.#ring();
    if (!ring.length) return this.$data()?.meetingPoint?.location ?? { lat: -33.45, lng: -70.66 };
    const lat = ring.reduce((sum, p) => sum + p.lat, 0) / ring.length;
    const lng = ring.reduce((sum, p) => sum + p.lng, 0) / ring.length;
    return { lat, lng };
  });

  protected readonly $areas = computed<MapArea[]>(() => {
    const data = this.$data();
    const ring = this.#ring();
    if (!data || !ring.length) return [];
    const ended = data.status === 'ENDED';
    return [{ id: 'zone', ring, label: `${data.zone.label}${ended ? ' · aviso terminado' : ` · ${COMMUNITY_ALERT_KINDS[data.kind].title}`}`, tone: ended ? 'success' : data.kind === 'EVACUATE' ? 'accent' : 'alarm', hatch: !ended }];
  });

  protected readonly $markers = computed<MapMarker[]>(() => {
    const data = this.$data();
    const markers: MapMarker[] = [];
    if (data?.meetingPoint && data.status === 'ACTIVE')
      markers.push({ id: 'meeting', kind: 'pin', point: data.meetingPoint.location, label: 'E', title: `Punto de encuentro · ${data.meetingPoint.label}`, tone: 'success' });
    const me = this.#me();
    if (me) markers.push({ id: 'me', kind: 'pin', point: me, label: 'Yo', title: 'Usted está aquí', tone: 'neutral' });
    return markers;
  });

  protected readonly $inside = computed(() => {
    const me = this.#me();
    return !!me && pointInRing(me, this.#ring());
  });

  #timer: ReturnType<typeof setTimeout> | null = null;
  #watch: number | null = null;
  #opened = false;

  constructor() {
    const title = inject(Title);
    const meta = inject(Meta);
    title.setTitle('Aviso a la comunidad');
    meta.updateTag({ name: 'robots', content: 'noindex, nofollow' });
    meta.updateTag({ name: 'referrer', content: 'no-referrer' });
    inject(DestroyRef).onDestroy(() => {
      if (this.#timer) clearTimeout(this.#timer);
      if (this.#watch !== null) navigator.geolocation?.clearWatch(this.#watch);
      meta.removeTag('name="robots"');
      meta.removeTag('name="referrer"');
    });
    // El token llega con el primer ciclo de detección: se pide después.
    queueMicrotask(() => this.#load());
    // Si ya dio permiso antes, se muestra dónde está sin pedir nada.
    void navigator.permissions
      ?.query({ name: 'geolocation' })
      .then((status) => status.state === 'granted' && this.locate())
      .catch(() => undefined);
  }

  /** La ubicación se queda en el teléfono: sirve para «Usted está aquí» y para saber si está dentro de la zona. */
  protected locate() {
    if (!navigator.geolocation || this.#watch !== null) {
      if (!navigator.geolocation) this.$place.set('denied');
      return;
    }
    this.$place.set('locating');
    this.#watch = navigator.geolocation.watchPosition(
      (position) => {
        this.#me.set({ lat: position.coords.latitude, lng: position.coords.longitude });
        this.$place.set('ready');
      },
      () => {
        if (this.#watch !== null) navigator.geolocation.clearWatch(this.#watch);
        this.#watch = null;
        this.$place.set('denied');
      },
      { enableHighAccuracy: true, maximumAge: 30_000, timeout: 20_000 },
    );
  }

  protected directionsUrl(point: MapPoint): string {
    return `https://www.google.com/maps/dir/?api=1&destination=${point.lat},${point.lng}&travelmode=walking`;
  }

  #load() {
    const open = !this.#opened;
    this.#api.find(this.token(), open).subscribe({
      next: (data) => {
        this.#opened = true;
        this.$data.set(data);
        this.$state.set('ready');
        this.$problem.set(null);
        this.$checkedAt.set(alertClock(new Date().toISOString()));
        this.#schedule(data.refreshSeconds || DEFAULT_REFRESH_S);
      },
      error: (error: unknown) => {
        const { code, status } = readApiError(error);
        if (status === 404 || code === 'COMMUNITY_ALERT_UNAVAILABLE') {
          // Venció o nunca existió: no queda nada del aviso en pantalla.
          this.$data.set(null);
          this.$state.set('unavailable');
          return;
        }
        if (status === 429) {
          const retry = Number(error instanceof HttpErrorResponse ? error.headers.get('Retry-After') : null) || DEFAULT_RETRY_S;
          this.$problem.set('Espere un momento: la página se volverá a cargar sola.');
          this.$problemIcon.set('clock');
          this.#schedule(retry);
          return;
        }
        this.$problemIcon.set('wifi-off');
        this.$problem.set(this.$data() ? `Sin conexión. Lo que ve es de las ${this.$checkedAt()}; se actualizará al recuperarla.` : 'No pudimos cargar el aviso. Reintentando…');
        this.#schedule(this.$data()?.refreshSeconds || DEFAULT_REFRESH_S);
      },
    });
  }

  #schedule(seconds: number) {
    if (this.#timer) clearTimeout(this.#timer);
    this.#timer = setTimeout(() => this.#load(), seconds * 1000);
  }
}
