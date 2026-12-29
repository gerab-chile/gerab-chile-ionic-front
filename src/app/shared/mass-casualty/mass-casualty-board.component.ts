import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal } from '@angular/core';
import { ThemeService } from 'src/app/core/services/theme.service';
import { clockTime } from 'src/app/modules/dispatch/data-access/dispatch-labels';
import { environment } from 'src/environments/environment';
import { ButtonComponent, FullscreenDirective, FullscreenToggleComponent, HeadingComponent, IconComponent, MapArea, MapComponent, MapMarker, MapPoint, NoticeComponent, TriageChipComponent, TriageCountsComponent } from 'src/ui';
import { fromGeoJson, TacticalMark, TRIAGE_AREA_LABELS, TRIAGE_AREA_TONES } from '../tactical-map/tactical-map';
import { massCasualtyRejectionText, TRIAGE_COLOR_LABELS, TRIAGE_TONES, triageCountTiles, TriageVictim } from './mass-casualty';
import { MassCasualtyModeSheetComponent } from './mass-casualty-mode-sheet.component';
import { MassCasualtyStore } from './mass-casualty.store';
import { MassCasualtyVictimSheetComponent } from './mass-casualty-victim-sheet.component';

type ListVictim = TriageVictim & { pending?: boolean };

/**
 * Víctimas múltiples para el mando, la tablet de mando y la central (T-150 · contrato 68, lámina VictimasMando): la
 * franja «VÍCTIMAS MÚLTIPLES» con el modo, el conteo por color y trasladadas, el mapa con cada víctima (un punto de su
 * color, las trasladadas atenuadas) y las áreas por color del mapa táctico, y la lista «Toca una para trasladarla».
 * Tocar una víctima (en la lista o en el mapa) abre su hoja. Usa el `MassCasualtyStore` de la pantalla, ya conectado.
 * `layout`: `columns` (tablet y escritorio: mapa a la izquierda, lista a la derecha) o `stacked` (celular).
 */
@Component({
  selector: 'app-mass-casualty-board',
  imports: [ButtonComponent, FullscreenDirective, FullscreenToggleComponent, HeadingComponent, IconComponent, MapComponent, MassCasualtyModeSheetComponent, MassCasualtyVictimSheetComponent, NoticeComponent, TriageChipComponent, TriageCountsComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex min-h-0 flex-col gap-3' },
  template: `
    @let data = store.$view();
    <div class="bg-card border-border rounded-card flex shrink-0 flex-wrap items-center gap-x-4 gap-y-2 border px-4 py-2.5">
      <span class="bg-primary text-primary-foreground text-body rounded-md px-2.5 py-1 font-mono font-bold">VÍCTIMAS MÚLTIPLES</span>
      <span class="flex min-w-0 grow flex-col">
        <b class="text-body">{{ $modeText() }}</b>
        <span class="text-caption text-muted-foreground">Triage START con tarjetas QR · SAMU sigue por el enlace para instituciones</span>
      </span>
      @if (store.outbox.$pendingCount() || store.outbox.$offline()) {
        <span class="text-body text-warning flex items-center gap-1.5 whitespace-nowrap" role="status">
          <app-icon [name]="store.outbox.$offline() ? 'wifi-off' : 'clock'" [size]="18" />
          {{ store.outbox.$offline() ? 'Sin señal' : 'Enviando' }}{{ store.outbox.$pendingCount() ? ' · ' + store.outbox.$pendingCount() + ' por enviar' : '' }}
        </span>
      }
      @if ($canSetMode() && data) {
        <button app-button type="button" [variant]="data.active ? 'outline' : 'primary'" (click)="$modeOpen.set(true)">
          <app-icon [name]="data.active ? 'x' : 'ambulance'" [size]="20" />
          {{ data.active ? 'Desactivar' : 'Activar' }}
        </button>
      }
    </div>

    @for (rejection of $rejections(); track $index) {
      <app-notice variant="warning" dismissible (dismissed)="store.outbox.dismissRejections()">«{{ rejection.label }}» no se registró: {{ rejectionText(rejection.code) }}</app-notice>
    }

    @if (data) {
      <app-triage-counts class="shrink-0" [counts]="$tiles()" />
      <div [class]="$layout() === 'columns' ? 'grid min-h-0 flex-1 gap-3 lg:grid-cols-[minmax(0,1fr)_26rem]' : 'flex flex-col gap-3'">
        <section appFullscreen class="rounded-card border-border relative overflow-hidden border" [class]="$layout() === 'columns' ? 'min-h-96' : 'h-80'" aria-label="Mapa de las víctimas">
          @if ($center(); as center) {
            <app-map
              class="absolute! inset-0"
              [tilesUrl]="tilesUrl"
              [dark]="$dark()"
              [center]="center"
              [zoom]="18"
              [fit]="false"
              [hydrantLegend]="false"
              [fullscreen]="false"
              [label]="'Mapa de las víctimas: ' + $victimsWithPlace() + ' con ubicación'"
              [markers]="$markers()"
              [areas]="$areas()"
              (markerClick)="openMarker($event)" />
            <!-- Pantalla completa con el mapa entero (la lista queda debajo). -->
            <app-fullscreen-toggle />
          } @else {
            <p class="text-body text-muted-foreground absolute inset-0 flex items-center justify-center p-6 text-center">Esta emergencia no tiene un punto en el mapa.</p>
          }
        </section>
        <aside class="bg-card border-border rounded-card flex min-h-0 flex-col border" aria-labelledby="mc-list-title">
          <header class="border-border flex shrink-0 items-center justify-between gap-3 border-b px-4 py-3">
            <h3 id="mc-list-title" app-heading level="card-title" class="uppercase">Víctimas</h3>
            <span class="text-caption text-muted-foreground">{{ $editable() ? 'Toca una para trasladarla' : 'Toca una para ver su detalle' }}</span>
          </header>
          <ul class="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-3">
            @for (victim of $victims(); track victim.id) {
              <li>
                <button
                  type="button"
                  class="rounded-tile border-border min-h-14 flex w-full items-center gap-2.5 border px-2.5 py-2 text-left"
                  [class]="victim.status === 'TRANSPORTED' ? 'bg-muted' : 'bg-background'"
                  [attr.aria-label]="ariaOf(victim)"
                  (click)="$openId.set(victim.id)">
                  <app-triage-chip [tone]="tones[victim.color]">{{ colorLabels[victim.color] }}</app-triage-chip>
                  <span class="flex min-w-0 grow flex-col gap-0.5">
                    <span class="text-body font-mono font-bold whitespace-nowrap">{{ victim.label }}</span>
                    <span class="text-caption text-muted-foreground truncate">{{ victim.note ? victim.note + ' · ' : '' }}{{ clock(victim.triagedAt) }}</span>
                  </span>
                  <span class="text-caption flex max-w-44 flex-col items-end text-right">
                    @if (victim.status === 'TRANSPORTED' && victim.transport; as transport) {
                      <span class="font-bold">Trasladada</span>
                      <span class="text-muted-foreground">{{ transport.hospitalName }} · {{ transport.ambulance }} · {{ clock(transport.departedAt) }}</span>
                    } @else {
                      <span class="whitespace-nowrap" [class.font-bold]="victim.color !== 'BLACK'">{{ victim.color === 'BLACK' ? 'En el lugar' : 'Por trasladar' }}</span>
                    }
                    @if (victim.pending) {
                      <span class="text-warning flex items-center gap-1 font-bold"><app-icon name="cloud-off" [size]="14" />por enviar</span>
                    }
                  </span>
                </button>
              </li>
            } @empty {
              <li class="text-body text-muted-foreground p-2">
                Todavía no hay víctimas registradas. Los voluntarios las registran con el triage START en su celular, con o sin tarjeta.
              </li>
            }
          </ul>
        </aside>
      </div>
    } @else if (store.$failed()) {
      <app-notice variant="critical">
        No pudimos abrir las víctimas. Seguimos intentando.
        <button actions app-button type="button" variant="tonal" (click)="store.refresh()"><app-icon name="rotate-ccw" [size]="20" />Reintentar</button>
      </app-notice>
    } @else {
      <p class="text-body text-muted-foreground" role="status">Cargando las víctimas…</p>
    }

    <app-mass-casualty-victim-sheet [victimId]="$openId()" [data]="data" [editable]="$editable()" [areaNames]="$areaNames()" (dismiss)="$openId.set(null)" />
    @if (store.incidentId(); as incidentId) {
      <app-mass-casualty-mode-sheet [open]="$modeOpen()" [incidentId]="incidentId" [active]="store.$active()" (dismiss)="$modeOpen.set(false)" />
    }
  `,
})
export class MassCasualtyBoardComponent {
  protected readonly store = inject(MassCasualtyStore);
  readonly #theme = inject(ThemeService);

  /** El punto de la emergencia (centro del mapa). */
  readonly $center = input<MapPoint | null>(null, { alias: 'center' });
  /** Las marcas del mapa táctico: las `AREA` con `triageColor` se dibujan como áreas por color. */
  readonly $marks = input<readonly TacticalMark[]>([], { alias: 'marks' });
  /** Trasladar, corregir, cambiar el color o la nota (la emergencia sigue abierta). */
  readonly $editable = input(false, { alias: 'editable' });
  /** Activar o desactivar el modo (la central, el mando y la tablet de mando). */
  readonly $canSetMode = input(false, { alias: 'canSetMode' });
  readonly $layout = input<'columns' | 'stacked'>('columns', { alias: 'layout' });

  protected readonly tilesUrl = environment.mapTilesUrl;
  protected readonly tones = TRIAGE_TONES;
  protected readonly colorLabels = TRIAGE_COLOR_LABELS;
  protected readonly clock = clockTime;
  protected readonly rejectionText = massCasualtyRejectionText;
  protected readonly $dark = computed(() => this.#theme.$resolvedMode() === 'dark');
  protected readonly $openId = signal<string | null>(null);
  protected readonly $modeOpen = signal(false);

  protected readonly $victims = computed<readonly ListVictim[]>(() => this.store.$view()?.victims ?? []);
  protected readonly $tiles = computed(() => triageCountTiles(this.store.$view()?.counts));
  protected readonly $victimsWithPlace = computed(() => this.$victims().filter((victim) => victim.location).length);
  protected readonly $rejections = computed(() => this.store.outbox.$rejections().filter((item) => item.incidentId === this.store.incidentId()));
  protected readonly $modeText = computed(() => {
    const data = this.store.$view();
    if (!data) return 'Víctimas múltiples';
    if (!data.active) return data.since ? 'Desactivado · las víctimas y los traslados quedan guardados' : 'Sin activar';
    const by = data.activatedBy?.name ? ` · ${data.activatedBy.name}` : '';
    return `Activo desde las ${data.since ? clockTime(data.since) : '—'}${by}`;
  });
  /** El nombre de cada área por color, con cuántas víctimas tiene: «Área roja · 3». */
  protected readonly $areaNames = computed(() => {
    const marks = new Map(this.$marks().map((mark) => [mark.id, mark]));
    return new Map(
      (this.store.$view()?.areas ?? []).map((area) => {
        const label = marks.get(area.markId)?.label ?? area.label;
        return [area.markId, [TRIAGE_AREA_LABELS[area.triageColor], label].filter(Boolean).join(' · ')] as const;
      }),
    );
  });
  protected readonly $areas = computed<MapArea[]>(() => {
    const counts = new Map((this.store.$view()?.areas ?? []).map((area) => [area.markId, area.victims]));
    return this.$marks()
      .filter((mark) => mark.kind === 'AREA' && mark.triageColor)
      .flatMap((mark) => {
        const geometry = fromGeoJson(mark.geometry);
        const rings = geometry.type === 'Polygon' ? [geometry.ring] : geometry.type === 'MultiPolygon' ? geometry.rings : [];
        const victims = counts.get(mark.id);
        const label = `${TRIAGE_AREA_LABELS[mark.triageColor!]}${victims !== undefined ? ` · ${victims}` : ''}`;
        return rings.map((ring, index) => ({ id: `${mark.id}-${index}`, ring, label: index === 0 ? label : '', tone: TRIAGE_AREA_TONES[mark.triageColor!] }));
      });
  });
  protected readonly $markers = computed<MapMarker[]>(() => {
    const center = this.$center();
    const markers: MapMarker[] = center ? [{ id: 'incident', kind: 'incident', point: center, label: '!', title: 'La emergencia', tone: 'alarm' }] : [];
    for (const victim of this.$victims()) {
      if (!victim.location) continue;
      markers.push({
        id: `victim:${victim.id}`,
        kind: 'victim',
        point: { lat: victim.location.lat, lng: victim.location.lng },
        label: '',
        title: this.ariaOf(victim),
        tone: TRIAGE_AREA_TONES[victim.color],
        dimmed: victim.status === 'TRANSPORTED',
      });
    }
    return markers;
  });

  constructor() {
    // Los hospitales del cuerpo, para que la hoja del traslado abra con el más usado elegido.
    effect(() => {
      if (this.$editable() && this.store.incidentId()) this.store.loadHospitals();
    });
  }

  protected ariaOf(victim: ListVictim): string {
    const status =
      victim.status === 'TRANSPORTED' && victim.transport
        ? `trasladada a ${victim.transport.hospitalName} en ${victim.transport.ambulance} a las ${clockTime(victim.transport.departedAt)}`
        : victim.color === 'BLACK'
          ? 'en el lugar'
          : 'por trasladar';
    return `${victim.label}, ${TRIAGE_COLOR_LABELS[victim.color]}, ${status}${victim.pending ? ', por enviar' : ''}`;
  }

  protected openMarker(id: string) {
    if (id.startsWith('victim:')) this.$openId.set(id.slice('victim:'.length));
  }
}
