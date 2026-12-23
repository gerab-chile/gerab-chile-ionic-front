import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, input, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { Meta, Title } from '@angular/platform-browser';
import { ThemeService } from 'src/app/core/services/theme.service';
import { readApiError } from 'src/app/core/utils';
import {
  PUBLIC_INCIDENT_STATUS,
  PUBLIC_MILESTONE_LABELS,
  PUBLIC_VEHICLE_STATUS,
  PUBLIC_ZONE_STYLE,
  PublicShareLink,
  PublicShareLinkApi,
  PublicVehicleStatus,
  shareClock,
} from 'src/app/shared/share-links';
import { EVACUATION_STATUS_LABELS, fromGeoJson, shapeGeometries, TacticalMark } from 'src/app/shared/tactical-map';
import { hectaresText } from 'src/app/shared/wildfire/wildfire';
import { TRIAGE_COLOR_LABELS, TRIAGE_TONES, triageCountTiles } from 'src/app/shared/mass-casualty/mass-casualty';
import { BrandComponent, ChipComponent, CrestComponent, HeadingComponent, IconComponent, MapComponent, MapMarker, MapMarkerTone, MapShape, NoticeComponent, SectionLabelComponent, SkeletonComponent, TriageChipComponent, TriageCountsComponent } from 'src/ui';
import { environment } from 'src/environments/environment';

/** Si el backend no lo dice. */
const DEFAULT_REFRESH_S = 30;
/** Si un 429 no trae `Retry-After`. */
const DEFAULT_RETRY_S = 30;

const VEHICLE_TONE: Record<PublicVehicleStatus, MapMarkerTone> = { ALERTED: 'neutral', EN_ROUTE: 'warning', ON_SCENE: 'alarm', LEAVING_SCENE: 'success' };

type State = 'loading' | 'ready' | 'unavailable';

/**
 * Vista pública de un enlace para instituciones (T-067 · contrato 43), en `/s/<token>`, sin cuenta: el cuerpo primero,
 * la clave y su estado, la dirección con el mapa (punto, carros y zonas), los carros, el mando por su cargo, los avisos
 * y los hitos. Sin datos personales (el backend no los manda). Se refresca sola con ETag cada `refreshSeconds`. Si el
 * enlace venció, se revocó o no existe, no queda nada de la emergencia en pantalla.
 */
@Component({
  selector: 'app-public-share',
  imports: [BrandComponent, ChipComponent, CrestComponent, HeadingComponent, IconComponent, MapComponent, NoticeComponent, SectionLabelComponent, SkeletonComponent, TriageChipComponent, TriageCountsComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'ion-page bg-background' },
  template: `
    <div class="pt-safe pb-safe flex min-h-0 flex-1 flex-col overflow-y-auto">
      <main class="mx-auto flex w-full max-w-2xl flex-col gap-4 px-4 pt-4 pb-6">
        @switch ($state()) {
          @case ('loading') {
            @if ($problem(); as problem) {
              <app-notice variant="warning" [icon]="$problemIcon()">{{ problem }}</app-notice>
            }
            <div role="status"><span class="sr-only">Cargando la emergencia…</span><app-skeleton size="3xl" shape="card" /></div>
          }
          @case ('unavailable') {
            <div class="flex flex-col items-center gap-4 py-16 text-center">
              <app-icon name="link-2-off" [size]="48" class="text-muted-foreground" />
              <h1 app-heading>Este enlace ya no está disponible</h1>
              <p class="text-body-lg text-muted-foreground">Pide uno nuevo a la central del cuerpo.</p>
            </div>
          }
          @case ('ready') {
            @if ($data(); as data) {
              @let incident = data.incident;
              @let status = statusInfo[incident.status];
              <header class="flex items-center gap-3">
                <app-crest [src]="data.tenant.badgeUrl" [name]="data.tenant.name" [size]="48" />
                <div class="flex min-w-0 flex-col">
                  <span class="font-display text-card-title font-bold uppercase">{{ data.tenant.name }}</span>
                  <span class="text-caption text-muted-foreground">Información oficial para {{ data.audience }}</span>
                </div>
              </header>
              <p class="text-caption text-muted-foreground inline-flex flex-wrap items-center gap-1.5">
                <app-icon name="eye" [size]="14" />Solo lectura · {{ $expiry() }}
              </p>

              @if ($problem(); as problem) {
                <app-notice variant="warning" [icon]="$problemIcon()">{{ problem }}</app-notice>
              }

              <section class="bg-card border-border rounded-card material:border-0 material:shadow-xs flex flex-col gap-2 border p-4" aria-labelledby="public-incident-title">
                <div class="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  @if (incident.type) {
                    <span app-heading level="alarm-title" class="text-accent whitespace-nowrap">{{ incident.type.code }}</span>
                  }
                  <h1 app-heading level="card-title" id="public-incident-title" class="grow">{{ incident.type?.name ?? 'Emergencia' }}</h1>
                </div>
                <p class="text-body inline-flex flex-wrap items-center gap-2">
                  <app-chip [variant]="status.tone"><app-icon [name]="status.icon" [size]="14" />{{ status.label }}</app-chip>
                  <span class="text-muted-foreground font-mono">N° {{ incident.number }}</span>
                </p>
                <p class="text-body">{{ $timeline() }}</p>
              </section>

              @if (data.note) {
                <app-notice variant="info" icon="message-square-text"><b>Nota del cuerpo:</b> {{ data.note }}</app-notice>
              }

              <section class="flex flex-col gap-2" aria-labelledby="public-address-title">
                <app-section-label id="public-address-title">Dirección</app-section-label>
                <p class="text-body-lg font-bold">{{ incident.address.text ?? 'Sin dirección escrita' }}</p>
                @if (incident.address.reference) {
                  <p class="text-body text-muted-foreground">{{ incident.address.reference }}</p>
                }
                @if (incident.address.location; as point) {
                  <app-map
                    class="rounded-card border-border h-80 border"
                    label="Mapa de la emergencia"
                    [tilesUrl]="tilesUrl"
                    [dark]="$dark()"
                    [center]="point"
                    [zoom]="16"
                    [markers]="$markers()"
                    [shapes]="$shapes()" />
                  @if (incident.zones.length) {
                    <ul class="text-caption flex flex-wrap gap-x-4 gap-y-1" aria-label="Zonas en el mapa">
                      @for (zone of incident.zones; track $index) {
                        <li class="inline-flex items-center gap-1.5"><app-icon name="square-dashed" [size]="14" />{{ zone.label }}</li>
                      }
                    </ul>
                  }
                  <a class="text-accent min-h-touch inline-flex items-center gap-1.5 self-start font-bold" target="_blank" rel="noopener noreferrer" [href]="directionsUrl(point)">
                    <app-icon name="navigation" [size]="18" />Cómo llegar
                  </a>
                } @else {
                  <p class="text-body text-muted-foreground inline-flex items-center gap-1.5"><app-icon name="map-pin-off" [size]="18" />Todavía sin punto en el mapa.</p>
                }
              </section>

              @if (incident.wildfire; as wildfire) {
                <section class="flex flex-col gap-2" aria-labelledby="public-wildfire-title">
                  <app-section-label id="public-wildfire-title">Incendio forestal</app-section-label>
                  @if (wildfire.hectares !== null) {
                    <p class="text-body-lg"><b>{{ hectares(wildfire.hectares) }}</b>{{ wildfire.perimeterAt ? ' · perímetro de las ' + clock(wildfire.perimeterAt) : '' }}</p>
                  }
                  @if (wildfire.evacuationZones.length) {
                    <ul class="flex flex-col gap-1.5" aria-label="Zonas de evacuación">
                      @for (zone of wildfire.evacuationZones; track $index) {
                        <li class="text-body flex min-h-10 items-center gap-2">
                          <app-icon name="house" [size]="18" class="text-muted-foreground" />
                          <span class="grow">{{ zone.placeName }}{{ zone.homes ? ' · ' + zone.homes + ' viviendas' : '' }}</span>
                          <app-chip [variant]="zone.status === 'DONE' ? 'success' : zone.status === 'IN_PROGRESS' ? 'info' : 'warning'">
                            <app-icon [name]="zone.status === 'DONE' ? 'circle-check' : zone.status === 'IN_PROGRESS' ? 'hourglass' : 'circle-alert'" [size]="14" />{{ evacuationLabels[zone.status] }}
                          </app-chip>
                        </li>
                      }
                    </ul>
                  }
                  @if (wildfire.meetingPoints.length) {
                    <p class="text-body"><b>Puntos de encuentro:</b> {{ meetingText(wildfire.meetingPoints) }}</p>
                  }
                </section>
              }

              <!-- T-150 · contrato 68: el conteo por color y los traslados. Nunca la tarjeta, la nota ni la ubicación. -->
              @if (incident.massCasualty; as massCasualty) {
                <section class="flex flex-col gap-2" aria-labelledby="public-mass-casualty-title">
                  <app-section-label id="public-mass-casualty-title">Víctimas múltiples · {{ victimsTotal(massCasualty.counts.total) }}</app-section-label>
                  <app-triage-counts [counts]="$triageTiles()" />
                  <ul class="flex flex-col gap-1.5" aria-label="Traslados">
                    @for (transport of $transports(); track $index) {
                      <li class="text-body flex min-h-10 items-start gap-2">
                        <span class="text-muted-foreground w-12 shrink-0 pt-1 font-mono">{{ clock(transport.departedAt) }}</span>
                        <app-triage-chip [tone]="triageTones[transport.color]">{{ triageLabels[transport.color] }}</app-triage-chip>
                        <span class="flex min-w-0 grow flex-col">
                          <span class="inline-flex items-center gap-1.5"><app-icon name="hospital" [size]="18" class="text-muted-foreground shrink-0" />{{ transport.hospital }}</span>
                          <span class="text-caption text-muted-foreground inline-flex items-center gap-1.5"><app-icon name="ambulance" [size]="16" class="shrink-0" />{{ transport.ambulance }}</span>
                        </span>
                      </li>
                    } @empty {
                      <li class="text-body text-muted-foreground">Todavía no hay traslados.</li>
                    }
                  </ul>
                </section>
              }

              <section class="flex flex-col gap-2" aria-labelledby="public-vehicles-title">
                <app-section-label id="public-vehicles-title">Carros · {{ $totals() }}</app-section-label>
                @if (incident.command; as command) {
                  <p class="text-body inline-flex items-center gap-1.5"><app-icon name="flag" [size]="18" class="text-muted-foreground" /><b>Mando:</b> {{ command.label }}</p>
                }
                <ul class="flex flex-col gap-1.5">
                  @for (vehicle of incident.vehicles; track vehicle.code) {
                    <li class="text-body flex min-h-10 items-center gap-2">
                      <app-icon name="truck" [size]="18" class="text-muted-foreground" />
                      <span class="font-mono font-bold">{{ vehicle.code }}</span>
                      @if (vehicle.companyNumber) {
                        <span class="text-muted-foreground">{{ vehicle.companyNumber }}ª</span>
                      }
                      <span class="grow"></span>
                      <span>{{ vehicleStatus[vehicle.status] }}{{ vehicle.status === 'EN_ROUTE' && vehicle.etaMinutes !== null ? ' · llega en ' + vehicle.etaMinutes + ' min' : '' }}</span>
                    </li>
                  } @empty {
                    <li class="text-body text-muted-foreground">Sin carros despachados todavía.</li>
                  }
                </ul>
              </section>

              @if (incident.agencies.length) {
                <section class="flex flex-col gap-2" aria-labelledby="public-agencies-title">
                  <app-section-label id="public-agencies-title">Avisos a instituciones</app-section-label>
                  <ul class="flex flex-wrap gap-1.5">
                    @for (agency of incident.agencies; track agency.code + agency.notifiedAt) {
                      <li class="text-caption bg-success-muted text-success-muted-foreground inline-flex min-h-9 items-center gap-1 rounded-full px-3 font-bold">
                        <app-icon name="check" [size]="14" [strokeWidth]="2.6" />{{ agency.name }} {{ clock(agency.notifiedAt) }}
                      </li>
                    }
                  </ul>
                </section>
              }

              @if (incident.milestones.length) {
                <section class="flex flex-col gap-2" aria-labelledby="public-milestones-title">
                  <app-section-label id="public-milestones-title">Cronología</app-section-label>
                  <ol class="flex flex-col gap-1">
                    @for (milestone of incident.milestones; track $index) {
                      <li class="text-body flex gap-3">
                        <span class="text-muted-foreground w-12 shrink-0 font-mono">{{ clock(milestone.at) }}</span>
                        <span>{{ milestoneLabels[milestone.kind] }}</span>
                      </li>
                    }
                  </ol>
                </section>
              }

              <footer class="border-border text-caption text-muted-foreground mt-2 flex flex-col items-center gap-1.5 border-t pt-4 text-center">
                <span>Esta página se actualiza sola{{ $updatedAt() ? ' · ' + $updatedAt() : '' }}.</span>
                <span>Para una emergencia, llama al 132.</span>
                <span class="inline-flex items-center gap-1.5"><app-brand variant="simbolo-color" [height]="16" decorative />Generado con GERAB</span>
              </footer>
            }
          }
        }
      </main>
    </div>
  `,
})
export class PublicShareComponent {
  readonly #api = inject(PublicShareLinkApi);
  readonly #theme = inject(ThemeService);

  /** De la ruta `/s/:token` (`withComponentInputBinding`). */
  readonly token = input.required<string>();

  protected readonly tilesUrl = environment.mapTilesUrl;
  protected readonly statusInfo = PUBLIC_INCIDENT_STATUS;
  protected readonly vehicleStatus = PUBLIC_VEHICLE_STATUS;
  protected readonly milestoneLabels = PUBLIC_MILESTONE_LABELS;
  protected readonly clock = shareClock;
  protected readonly triageLabels = TRIAGE_COLOR_LABELS;
  protected readonly triageTones = TRIAGE_TONES;
  protected readonly $triageTiles = computed(() => triageCountTiles(this.$data()?.incident.massCasualty?.counts));
  protected readonly victimsTotal = (total: number) => (total === 1 ? '1 víctima' : `${total} víctimas`);
  /** Los traslados por hora de salida. */
  protected readonly $transports = computed(() => [...(this.$data()?.incident.massCasualty?.transports ?? [])].sort((a, b) => a.departedAt.localeCompare(b.departedAt)));

  protected readonly $state = signal<State>('loading');
  protected readonly $data = signal<PublicShareLink | null>(null);
  protected readonly $problem = signal<string | null>(null);
  protected readonly $updatedAt = signal<string | null>(null);
  /** Reloj si hay que esperar (429); sin señal, el resto. */
  protected readonly $problemIcon = signal<'clock' | 'wifi-off'>('wifi-off');
  protected readonly $now = signal(Date.now());
  protected readonly $dark = computed(() => this.#theme.$resolvedMode() === 'dark');

  protected readonly $expiry = computed(() => {
    const data = this.$data();
    if (!data) return '';
    return data.expiresAt ? `vence ${shareClock(data.expiresAt)}` : 'vence 2 h después del cierre';
  });

  /** «Desde las 01:12 · hace 1 h 20 min», «Controlado a las 02:05», «Cerrada a las 04:10». */
  protected readonly $timeline = computed(() => {
    const incident = this.$data()?.incident;
    if (!incident) return '';
    const parts = [`Desde las ${shareClock(incident.startedAt)}`];
    if (incident.closedAt) parts.push(`emergencia cerrada a las ${shareClock(incident.closedAt)}`);
    else {
      if (incident.controlledAt) parts.push(`controlado a las ${shareClock(incident.controlledAt)}`);
      parts.push(`hace ${elapsed(this.$now() - new Date(incident.startedAt).getTime())}`);
    }
    return parts.join(' · ');
  });

  protected readonly $totals = computed(() => {
    const totals = this.$data()?.incident.totals;
    if (!totals) return '';
    const vehicles = totals.vehicles === 1 ? '1 carro' : `${totals.vehicles} carros`;
    const people = totals.personnel === 1 ? '1 voluntario' : `${totals.personnel} voluntarios`;
    return `${vehicles} · ${people}`;
  });

  protected readonly $markers = computed<MapMarker[]>(() => {
    const incident = this.$data()?.incident;
    if (!incident) return [];
    const markers: MapMarker[] = [];
    const point = incident.address.location;
    if (point) markers.push({ id: 'incident', kind: 'incident', point, label: '!', title: `La emergencia · ${incident.address.text ?? 'sin dirección escrita'}`, tone: 'alarm' });
    for (const vehicle of incident.vehicles) {
      if (!vehicle.location) continue;
      markers.push({ id: `vehicle-${vehicle.code}`, kind: 'vehicle', point: vehicle.location, label: vehicle.code, title: `${vehicle.code} · ${PUBLIC_VEHICLE_STATUS[vehicle.status]}`, tone: VEHICLE_TONE[vehicle.status] });
    }
    return markers;
  });

  protected readonly $shapes = computed<MapShape[]>(() => {
    const incident = this.$data()?.incident;
    if (!incident) return [];
    const geometry = (g: unknown) => shapeGeometries(fromGeoJson(g as TacticalMark['geometry']));
    const shapes: MapShape[] = incident.zones.flatMap((zone, index) => geometry(zone.geometry).map((g, part) => ({ id: `zone-${index}-${part}`, geometry: g, label: part ? undefined : zone.label, ...PUBLIC_ZONE_STYLE[zone.kind] })));
    // Contrato 52: el perímetro, las zonas de evacuación con su estado y los puntos de encuentro.
    const wildfire = incident.wildfire;
    if (!wildfire) return shapes;
    if (wildfire.perimeter)
      geometry(wildfire.perimeter).forEach((g, part) => shapes.push({ id: `perimeter-${part}`, geometry: g, tone: 'accent', hatch: true, symbol: part ? undefined : 'PERIMETER', label: part ? undefined : `Perímetro · ${hectaresText(wildfire.hectares)}` }));
    wildfire.evacuationZones.forEach((zone, index) =>
      geometry(zone.geometry).forEach((g, part) =>
        shapes.push({ id: `evac-${index}-${part}`, geometry: g, tone: zone.status === 'DONE' ? 'success' : zone.status === 'IN_PROGRESS' ? 'info' : 'warning', hatch: zone.status !== 'DONE', symbol: part ? undefined : 'EVACUATION_ZONE', label: part ? undefined : `${zone.placeName} · ${EVACUATION_STATUS_LABELS[zone.status]}` }),
      ),
    );
    wildfire.meetingPoints.forEach((point, index) =>
      geometry(point.geometry).forEach((g) => shapes.push({ id: `meeting-${index}`, geometry: g, tone: 'success', symbol: 'MEETING_POINT', label: `${point.placeName}${point.shelter ? ' · albergue' : ''}` })),
    );
    return shapes;
  });
  protected readonly evacuationLabels = EVACUATION_STATUS_LABELS;
  protected readonly hectares = hectaresText;

  protected meetingText(points: readonly { placeName: string; shelter: boolean }[]): string {
    return points.map((p) => p.placeName + (p.shelter ? ' (albergue)' : '')).join(', ');
  }

  #timer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    const title = inject(Title);
    const meta = inject(Meta);
    title.setTitle('Emergencia · solo lectura');
    // Un enlace con datos operativos: que ningún buscador lo guarde.
    meta.updateTag({ name: 'robots', content: 'noindex, nofollow' });
    meta.updateTag({ name: 'referrer', content: 'no-referrer' });

    const tick = setInterval(() => this.$now.set(Date.now()), 30_000);
    inject(DestroyRef).onDestroy(() => {
      clearInterval(tick);
      if (this.#timer) clearTimeout(this.#timer);
      meta.removeTag('name="robots"');
      meta.removeTag('name="referrer"');
    });
    // El token llega con el primer ciclo de detección: se pide después.
    queueMicrotask(() => this.#load());
  }

  protected directionsUrl(point: { lat: number; lng: number }): string {
    return `https://www.google.com/maps/dir/?api=1&destination=${point.lat},${point.lng}`;
  }

  #load() {
    this.#api.find(this.token()).subscribe({
      next: (data) => {
        this.$data.set(data);
        this.$state.set('ready');
        this.$problem.set(null);
        this.$updatedAt.set(shareClock(new Date().toISOString()));
        this.#schedule(data.refreshSeconds || DEFAULT_REFRESH_S);
      },
      error: (error: unknown) => {
        const { code, status } = readApiError(error);
        if (status === 404 || code === 'SHARE_LINK_UNAVAILABLE') {
          // Venció, se revocó o nunca existió: no queda nada de la emergencia en pantalla.
          this.$data.set(null);
          this.$state.set('unavailable');
          return;
        }
        if (status === 429) {
          const retry = Number(error instanceof HttpErrorResponse ? error.headers.get('Retry-After') : null) || DEFAULT_RETRY_S;
          this.$problem.set('Espera un momento y vuelve a cargar.');
          this.$problemIcon.set('clock');
          this.#schedule(retry);
          return;
        }
        this.$problemIcon.set('wifi-off');
        this.$problem.set(this.$data() ? `Sin conexión. Lo que ves es de las ${this.$updatedAt()}; se actualizará al recuperarla.` : 'No pudimos cargar la emergencia. Reintentando…');
        this.#schedule(this.$data()?.refreshSeconds || DEFAULT_REFRESH_S);
      },
    });
  }

  #schedule(seconds: number) {
    if (this.#timer) clearTimeout(this.#timer);
    this.#timer = setTimeout(() => this.#load(), seconds * 1000);
  }
}

/** «1 h 20 min», «12 min», «menos de 1 min». */
function elapsed(ms: number): string {
  const minutes = Math.max(0, Math.floor(ms / 60_000));
  if (minutes < 1) return 'menos de 1 min';
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return hours ? `${hours} h${rest ? ` ${rest} min` : ''}` : `${minutes} min`;
}
