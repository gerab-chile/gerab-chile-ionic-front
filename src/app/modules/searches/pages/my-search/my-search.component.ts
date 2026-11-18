import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, EMPTY, filter, switchMap } from 'rxjs';
import { RealtimeService } from 'src/app/core/services/realtime';
import { ThemeService } from 'src/app/core/services/theme.service';
import { readApiError } from 'src/app/core/utils';
import { QrActionsService } from 'src/app/modules/layout/services/qr-actions.service';
import { toMissingPersonCard } from 'src/app/shared/missing-persons';
import {
  clock,
  MySearch,
  SearchCheckInOutbox,
  SearchesApi,
  searchErrorText,
  SearchSectorStatus,
  SECTOR_STATUS_LABELS,
  sinceLabel,
  TEAM_STATUS_LABELS,
  TEAM_TYPE_LABELS,
  toMapAreas,
} from 'src/app/shared/searches';
import {
  ButtonComponent,
  ConfirmService,
  FormSkeletonComponent,
  IconComponent,
  MapComponent,
  MapMarker,
  MissingPersonCardComponent,
  NoticeComponent,
  SectionLabelComponent,
  ToastService,
} from 'src/ui';
import { environment } from 'src/environments/environment';

/** Sin conexión en vivo, cada 30 s (casi siempre 304). */
const POLL_MS = 30_000;

/**
 * La búsqueda en el celular de quien está en terreno (contrato 24): la persona buscada, su equipo y su jefe, el mapa con
 * los sectores (el suyo marcado) y el puesto de mando, y «Salir de la búsqueda». El jefe de equipo cambia el estado de
 * su sector: «Empezar sector» y «Sector terminado», con la confianza.
 */
@Component({
  selector: 'app-my-search',
  imports: [ButtonComponent, FormSkeletonComponent, IconComponent, MapComponent, MissingPersonCardComponent, NoticeComponent, RouterLink, SectionLabelComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-4' },
  template: `
    <a app-button variant="text" routerLink="/home" class="-ml-2 self-start">
      <app-icon name="arrow-left" [size]="20" />
      Inicio
    </a>
    @if ($search(); as search) {
      <header class="flex flex-col gap-1">
        <h1 class="font-display text-screen-title font-bold">Búsqueda N° {{ search.number }}</h1>
        <p class="text-body text-muted-foreground">{{ search.address ?? 'Punto en el mapa' }} · {{ search.inField }} en terreno</p>
      </header>

      @if (search.me.checkedOutAt) {
        <app-notice variant="info">Saliste de la búsqueda a las {{ clock(search.me.checkedOutAt) }}. Para volver, escanea el QR del puesto.</app-notice>
      } @else {
        <app-notice variant="success" icon="circle-check">En terreno desde las {{ clock(search.me.checkedInAt) }} · {{ since(search.me.checkedInAt) }}.</app-notice>
      }
      @if (outbox.$pending().length) {
        <app-notice variant="warning" icon="wifi-off">Sin señal: {{ outbox.$pending().length === 1 ? 'una marca queda' : outbox.$pending().length + ' marcas quedan' }} por enviar. Salen solas al recuperarla.</app-notice>
      }

      <section class="bg-card border-border rounded-card flex flex-col gap-2 border p-4" aria-labelledby="my-team">
        <h2 id="my-team"><app-section-label>Mi equipo</app-section-label></h2>
        @if ($team(); as team) {
          <p class="text-body-lg font-bold"><span class="font-mono">{{ team.name }}</span> · {{ typeLabels[team.type] }} · {{ teamStatus[team.status] }}</p>
          <p class="text-body">{{ search.me.isTeamLeader ? 'Eres el jefe del equipo' : 'Jefe: ' + (team.leaderName ?? 'sin jefe') }} · {{ team.members }} {{ team.members === 1 ? 'persona' : 'personas' }}</p>
          @if ($sector(); as sector) {
            <p class="text-body">Sector <b class="font-mono">{{ sector.code }}</b>{{ sector.name ? ' · ' + sector.name : '' }} · {{ statusLabels[sector.status] }}</p>
          } @else {
            <p class="text-body text-muted-foreground">Sin sector asignado todavía.</p>
          }
        } @else {
          <p class="text-body text-muted-foreground">Todavía no estás en un equipo. El puesto de mando te asignará uno.</p>
        }
      </section>

      @if (search.me.isTeamLeader && $sector(); as sector) {
        <section class="flex flex-col gap-2" aria-labelledby="leader-actions">
          <h2 id="leader-actions"><app-section-label>Mi sector · {{ sector.code }}</app-section-label></h2>
          @if (sector.status !== 'SEARCHING') {
            <button app-button type="button" size="lg" [loading]="$sending() === 'SEARCHING'" (click)="sectorStatus('SEARCHING')">
              <app-icon name="play" [size]="20" />
              Empezar sector
            </button>
          }
          <!-- Uno bajo el otro: «Terminado con poca confianza» no cabe a medio ancho en el celular. -->
          <button app-button type="button" size="lg" variant="success" [loading]="$sending() === 'COVERED'" (click)="sectorStatus('COVERED')">Sector terminado</button>
          <button app-button type="button" size="lg" variant="tonal" [loading]="$sending() === 'COVERED_LOW_CONFIDENCE'" (click)="sectorStatus('COVERED_LOW_CONFIDENCE')">Terminado con poca confianza</button>
        </section>
      }

      <app-map
        class="rounded-card border-border h-80 border"
        label="Mapa de la búsqueda"
        [tilesUrl]="tilesUrl"
        [dark]="$dark()"
        [center]="search.commandPost?.location ?? defaultCenter"
        [zoom]="15"
        [markers]="$markers()"
        [areas]="$areas()" />

      @for (person of search.missingPersons; track person.id) {
        <app-missing-person-card [person]="card(person)" />
      }

      @if (!search.me.checkedOutAt) {
        <button app-button type="button" variant="outline" size="lg" [loading]="$leaving()" (click)="leave()">
          <app-icon name="log-out" [size]="20" />
          Salir de la búsqueda
        </button>
      }
    } @else if ($error(); as error) {
      <app-notice variant="info">{{ error }}</app-notice>
    } @else {
      <app-form-skeleton fields="5" label="Cargando la búsqueda…" />
    }
  `,
})
export class MySearchComponent {
  readonly #api = inject(SearchesApi);
  readonly #toast = inject(ToastService);
  readonly #confirm = inject(ConfirmService);
  readonly #qr = inject(QrActionsService);
  readonly #theme = inject(ThemeService);
  protected readonly outbox = inject(SearchCheckInOutbox);

  /** De la ruta `my-searches/:incidentId`. */
  readonly incidentId = input.required<string>();

  protected readonly tilesUrl = environment.mapTilesUrl;
  protected readonly defaultCenter = environment.mapDefaultCenter;
  protected readonly typeLabels = TEAM_TYPE_LABELS;
  protected readonly teamStatus = TEAM_STATUS_LABELS;
  protected readonly statusLabels = SECTOR_STATUS_LABELS;
  protected readonly clock = clock;
  protected readonly card = toMissingPersonCard;
  protected readonly $dark = computed(() => this.#theme.$resolvedMode() === 'dark');

  protected readonly $search = signal<MySearch | null>(null);
  protected readonly $error = signal<string | null>(null);
  protected readonly $sending = signal<SearchSectorStatus | null>(null);
  protected readonly $leaving = signal(false);
  protected readonly $now = signal(new Date());

  protected readonly $team = computed(() => {
    const search = this.$search();
    return search?.teams.find((team) => team.id === search.me.teamId) ?? null;
  });
  protected readonly $sector = computed(() => {
    const team = this.$team();
    return this.$search()?.sectors.find((sector) => sector.id === team?.sectorId) ?? null;
  });
  protected readonly $areas = computed(() => toMapAreas(this.$search()?.sectors ?? [], null, this.$sector()?.id ?? null));
  protected readonly $markers = computed<MapMarker[]>(() => {
    const post = this.$search()?.commandPost;
    return post ? [{ id: 'post', kind: 'station', point: post.location, label: 'PC', title: `Puesto de mando${post.reference ? ': ' + post.reference : ''}`, tone: 'info' }] : [];
  });

  constructor() {
    const realtime = inject(RealtimeService);
    const ticks = realtime.watch({ rooms: () => [`incident:${this.incidentId()}`], types: ['search.updated', 'incident.updated'], pollMs: POLL_MS });
    toObservable(this.incidentId)
      .pipe(
        filter(Boolean),
        switchMap((id) =>
          ticks.pipe(
            switchMap(() =>
              this.#api.mySearch(id).pipe(
                catchError((error) => {
                  if (readApiError(error).status === 404) this.$error.set('No estás registrado en esta búsqueda. Escanea el QR del puesto de mando para entrar.');
                  else if (!this.$search()) this.$error.set('No hay conexión. Lo intentamos de nuevo en un momento.');
                  return EMPTY;
                }),
              ),
            ),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((search) => {
        this.$search.set(search);
        this.$error.set(null);
        this.$now.set(new Date());
      });
    effect(() => {
      this.incidentId();
      untracked(() => this.$search.set(null));
    });
  }

  protected since(iso: string): string {
    return sinceLabel(iso, this.$now());
  }

  protected sectorStatus(status: SearchSectorStatus) {
    const sector = this.$sector();
    if (!sector) return;
    this.$sending.set(status);
    this.#api.sectorStatus(this.incidentId(), sector.id, { id: crypto.randomUUID(), status, occurredAt: new Date().toISOString() }).subscribe({
      next: (result) => {
        this.$sending.set(null);
        this.#toast.show(result.applied ? `Sector ${sector.code}: ${SECTOR_STATUS_LABELS[status].toLowerCase()}.` : 'El puesto ya había cambiado el sector después.');
        this.#refresh();
      },
      error: (error) => {
        this.$sending.set(null);
        const { code, details } = readApiError(error);
        this.#toast.show(searchErrorText(code, details), 'error');
      },
    });
  }

  /** Con el QR que escaneó al entrar; si entró registrado por el puesto, hay que escanear el QR. */
  protected async leave() {
    const token = this.outbox.token(this.incidentId());
    if (!token) {
      this.#toast.show('Escanea el QR del puesto de mando para salir, o pide al puesto que marque tu salida.', 'warning');
      void this.#qr.scan();
      return;
    }
    const accepted = await this.#confirm.ask({ title: 'Salir de la búsqueda', message: 'Quedas fuera de terreno y dejas tu equipo.', confirmText: 'Salir', cancelText: 'Sigo en terreno' });
    if (!accepted) return;
    this.$leaving.set(true);
    await this.#qr.searchCheckIn(token, 'OUT');
    this.$leaving.set(false);
    this.#refresh();
  }

  #refresh() {
    this.#api.mySearch(this.incidentId()).subscribe({ next: (search) => this.$search.set(search), error: () => undefined });
  }
}
