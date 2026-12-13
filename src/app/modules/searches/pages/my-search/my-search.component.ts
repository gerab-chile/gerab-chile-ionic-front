import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, input, signal, untracked } from '@angular/core';
import { Geolocation } from '@capacitor/geolocation';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, EMPTY, filter, switchMap } from 'rxjs';
import { RealtimeService } from 'src/app/core/services/realtime';
import { ThemeService } from 'src/app/core/services/theme.service';
import { readApiError } from 'src/app/core/utils';
import { QrActionsService } from 'src/app/modules/layout/services/qr-actions.service';
import { missingPersonName, toMissingPersonCard } from 'src/app/shared/missing-persons';
import { fieldTime,
  CLUE_STATUS_LABELS,
  CLUE_TYPE_LABELS,
  clock,
  DEMOBILIZATION_LABELS,
  MySearch,
  SearchFieldOutbox,
  SearchLocationSharing,
  reportDueLabel,
  SearchCheckInOutbox,
  SearchesApi,
  coverageShapes,
  coverageStatusText,
  MySearchCoverage,
  sectorCoverageDetail,
  searchErrorText,
  SearchSectorStatus,
  SECTOR_STATUS_LABELS,
  sinceLabel,
  TEAM_STATUS_LABELS,
  TEAM_TYPE_LABELS,
  toMapAreas,
} from 'src/app/shared/searches';
import { ButtonComponent, ConfirmService, DrillBannerComponent, FormSkeletonComponent, IconComponent, InputComponent, MapComponent, MapMarker, MissingPersonCardComponent, NoticeComponent, SectionLabelComponent, ToastService } from 'src/ui';
import { environment } from 'src/environments/environment';
import { AerialReviewRequest, AerialReviewSheetComponent } from '../../ui/aerial-review-sheet.component';
import { ClueNewSheetComponent } from '../../ui/clue-new-sheet.component';
import { MyAerialComponent } from '../../ui/my-aerial.component';
import { FindingPerson, FindingSheetComponent } from '../../ui/finding-sheet.component';

/** Sin conexión en vivo, cada 30 s (casi siempre 304). */
const POLL_MS = 30_000;


/**
 * La búsqueda en el celular de quien está en terreno (contrato 24): la persona buscada, su equipo y su jefe, el mapa con
 * los sectores (el suyo marcado) y el puesto de mando, y «Salir de la búsqueda». El jefe de equipo cambia el estado de
 * su sector: «Empezar sector» y «Sector terminado», con la confianza.
 */
@Component({
  selector: 'app-my-search',
  imports: [AerialReviewSheetComponent, MyAerialComponent, DrillBannerComponent, ButtonComponent, ClueNewSheetComponent, FindingSheetComponent, FormSkeletonComponent, IconComponent, InputComponent, MapComponent, MissingPersonCardComponent, NoticeComponent, RouterLink, SectionLabelComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-4' },
  template: `
    <a app-button variant="text" routerLink="/home" class="-ml-2 self-start">
      <app-icon name="arrow-left" [size]="20" />
      Inicio
    </a>
    @if ($search(); as search) {
      <header class="flex flex-col gap-1">
        @if (search.isDrill) {
          <app-drill-banner text="Simulacro de búsqueda: trabaja como en una búsqueda real." />
        }
        <h1 class="font-display text-screen-title font-bold">{{ search.isDrill ? 'Simulacro de búsqueda S-' : 'Búsqueda N° ' }}{{ search.number }}</h1>
        <p class="text-body text-muted-foreground">{{ search.address ?? 'Punto en el mapa' }} · {{ search.inField }} en terreno</p>
      </header>

      @if (search.demobilization && !search.me.checkedOutAt) {
        <app-notice variant="critical" icon="triangle-alert">
          Desmovilización ({{ demobilizationLabels[search.demobilization.reason] }}): vuelve al puesto de mando y registra tu salida.
        </app-notice>
      }
      @if ($findingSent()) {
        <app-notice variant="warning" icon="clock">Hallazgo registrado: espera instrucciones del puesto.</app-notice>
      }
      <!-- Contrato 65: el dron del equipo (piloto y observador) y «Detener vuelos» (todos los equipos en terreno), arriba: es urgente. -->
      @if (search.aerial; as aerial) {
        <app-my-aerial [incidentId]="incidentId()" [aerial]="aerial" [sectors]="search.sectors" [sectorId]="$sector()?.id ?? null" [checkedOut]="!!search.me.checkedOutAt" [now]="$now()" (changed)="refreshAerial()" />
      }

      @if (search.me.checkedOutAt) {
        <app-notice variant="info">Saliste de la búsqueda a las {{ clock(search.me.checkedOutAt) }}. Para volver, escanea el QR del puesto.</app-notice>
      } @else {
        <!-- Contrato 38: cuánto llevo en terreno (sin los descansos) y si estoy descansando. -->
        @if (search.me.restingSince) {
          <app-notice variant="info" icon="coffee">En descanso desde las {{ clock(search.me.restingSince) }}. Llevas {{ fieldTime(search.me.totalFieldMinutes) }} en terreno en total.</app-notice>
        } @else {
          <app-notice variant="success" icon="circle-check">En terreno desde las {{ clock(search.me.checkedInAt) }} · llevas {{ fieldTime($fieldMinutes()) }} en terreno.</app-notice>
        }
      }
      @if (outbox.$pending().length + field.$pending(); as pending) {
        <app-notice variant="warning" icon="wifi-off">Sin señal: {{ pending === 1 ? 'queda 1 cosa' : 'quedan ' + pending + ' cosas' }} por enviar. Salen solas al recuperarla.</app-notice>
      }
      @for (rejection of field.$rejections(); track $index) {
        <app-notice variant="critical" dismissible (dismissed)="field.dismissRejections()">{{ rejection }}</app-notice>
      }
      @if (search.me.sharingLocation) {
        <app-notice variant="info" icon="map-pin">Tu ubicación se comparte con el puesto mientras seas jefe de equipo en terreno, cada 2 minutos y con la app abierta.</app-notice>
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

      <!-- Contrato 65: quien nombró el mando revisa el material aéreo desde aquí. -->
      @if ($reviewPending() !== null) {
        <section class="bg-card border-border rounded-card flex flex-col gap-2 border p-4" aria-labelledby="my-review">
          <h2 id="my-review"><app-section-label>Revisar material aéreo</app-section-label></h2>
          <p class="text-body">{{ $reviewPending() ? $reviewPending() + ' sin revisar.' : 'Nada pendiente por ahora.' }} El puesto te nombró para revisar las fotos y los videos del dron.</p>
          <button app-button type="button" size="lg" [variant]="$reviewPending() ? 'primary' : 'tonal'" (click)="$review.set({ mode: 'queue' })">
            <app-icon name="scan-eye" [size]="20" />
            Revisar lo siguiente
          </button>
        </section>
      }

      @if (search.me.isTeamLeader && !search.me.checkedOutAt) {
        <section class="flex flex-col gap-2" aria-labelledby="report-actions">
          <h2 id="report-actions"><app-section-label>Reportar al puesto</app-section-label></h2>
          @if (search.me.reportRequestedAt) {
            <app-notice variant="warning" icon="bell">El puesto te pidió reporte a las {{ clock(search.me.reportRequestedAt) }}.</app-notice>
          } @else if ($reportDue(); as due) {
            @if (due.overdue) {
              <app-notice variant="warning" icon="clock">Te toca reportar · {{ due.text.toLowerCase() }}. El puesto reporta cada {{ search.reportIntervalMinutes }} min.</app-notice>
            } @else {
              <p class="text-body text-muted-foreground">{{ due.text }} (cada {{ search.reportIntervalMinutes }} min).</p>
            }
          }
          <input app-input aria-label="Nota (opcional)" placeholder="Nota (opcional): camino cortado, río crecido…" maxlength="300" [value]="$note()" (input)="$note.set($any($event.target).value)" />
          <div class="grid grid-cols-2 gap-2">
            <button app-button type="button" size="lg" variant="success" (click)="report('NO_NEWS')">Sin novedad</button>
            <button app-button type="button" size="lg" variant="alarm" (click)="report('NEED_SUPPORT')">Necesito apoyo</button>
          </div>
        </section>
      }

      @if (search.me.isTeamLeader && $sector(); as sector) {
        <section class="flex flex-col gap-2" aria-labelledby="leader-actions">
          <h2 id="leader-actions"><app-section-label>Mi sector · {{ sector.code }}</app-section-label></h2>
          <!-- Contrato 59: cuánto se recorrió de su sector antes de marcarlo terminado. -->
          @if ($coverage(); as coverage) {
            @if (coverage.sector; as mine) {
              <p class="text-body-lg font-bold">{{ mine.pct }} % recorrido</p>
              <p class="text-caption text-muted-foreground">{{ coverageDetail(mine) }} · {{ coverageStatus(coverage) }}</p>
              @if (mine.pct < 100 && !coverage.purged) {
                <p class="text-caption text-muted-foreground">En el mapa, lo sin recorrer va con trama.</p>
              }
            }
          }
          @if (sector.status !== 'SEARCHING') {
            <button app-button type="button" size="lg" [loading]="$sending() === 'SEARCHING'" (click)="sectorStatus('SEARCHING')">
              <app-icon name="play" [size]="20" />
              Empezar sector
            </button>
          }
          <!-- Uno bajo el otro: «Terminado con poca confianza» no cabe a medio ancho en el celular. -->
          <button app-button type="button" size="lg" variant="success" (click)="report('SECTOR_FINISHED', 'COVERED')">Sector terminado</button>
          <button app-button type="button" size="lg" variant="tonal" (click)="report('SECTOR_FINISHED', 'COVERED_LOW_CONFIDENCE')">Terminado con poca confianza</button>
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
        [areas]="$areas()"
        [shapes]="$coverageShapes()" />

      @if (!search.me.checkedOutAt && $findingPersons().length) {
        <button app-button type="button" size="xl" variant="alarm" (click)="$findingOpen.set(true)">
          <app-icon name="user-search" [size]="24" />
          Hallazgo
        </button>
      }

      @if (!search.me.checkedOutAt) {
        <button app-button type="button" size="lg" variant="tonal" (click)="$clueOpen.set(true)">
          <app-icon name="search" [size]="20" />
          Registrar indicio
        </button>
      }

      @if ($myClues().length) {
        <section class="flex flex-col gap-2" aria-labelledby="my-clues">
          <h2 id="my-clues"><app-section-label>Mis indicios · {{ $myClues().length }}</app-section-label></h2>
          @for (clue of $myClues(); track clue.id) {
            <p class="bg-card border-border rounded-card text-body border p-3">
              <b>{{ clueTypes[clue.type] }}</b> · {{ clueStatus[clue.status] }} · {{ clock(clue.foundAt) }}
              @if (clue.description) {
                <br /><span class="text-muted-foreground">{{ clue.description }}</span>
              }
            </p>
          }
        </section>
      }

      @for (person of search.missingPersons; track person.id) {
        <app-missing-person-card [person]="card(person)" />
      }

      @if (!search.me.checkedOutAt) {
        <button app-button type="button" variant="outline" size="lg" [loading]="$leaving()" (click)="leave()">
          <app-icon name="log-out" [size]="20" />
          Salir de la búsqueda
        </button>
      }
      <app-finding-sheet [open]="$findingOpen()" [incidentId]="incidentId()" [persons]="$findingPersons()" (saved)="findingSaved()" (dismiss)="$findingOpen.set(false)" />
      <app-clue-new-sheet [open]="$clueOpen()" [incidentId]="incidentId()" (saved)="clueSaved()" (dismiss)="$clueOpen.set(false)" />
      <app-aerial-review-sheet [incidentId]="incidentId()" [request]="$review()" (changed)="refreshAerial()" (dismiss)="$review.set(null)" />
    } @else if ($error(); as error) {
      <app-notice variant="info">{{ error }}</app-notice>
    } @else {
      <app-form-skeleton fields="5" label="Cargando la búsqueda…" />
    }
  `,
})
export class MySearchComponent {
  readonly #api = inject(SearchesApi);
  /** Contrato 59: la cobertura de su sector, solo si es jefe de equipo. */
  protected readonly $coverage = signal<MySearchCoverage | null>(null);
  protected readonly $coverageShapes = computed(() => coverageShapes(this.$coverage()?.grid ?? null));
  protected readonly coverageDetail = sectorCoverageDetail;
  protected readonly coverageStatus = coverageStatusText;
  readonly #toast = inject(ToastService);
  readonly #confirm = inject(ConfirmService);
  readonly #qr = inject(QrActionsService);
  readonly #theme = inject(ThemeService);
  protected readonly outbox = inject(SearchCheckInOutbox);
  protected readonly field = inject(SearchFieldOutbox);
  readonly #sharing = inject(SearchLocationSharing);

  /** De la ruta `my-searches/:incidentId`. */
  readonly incidentId = input.required<string>();

  protected readonly tilesUrl = environment.mapTilesUrl;
  protected readonly defaultCenter = environment.mapDefaultCenter;
  protected readonly typeLabels = TEAM_TYPE_LABELS;
  protected readonly teamStatus = TEAM_STATUS_LABELS;
  protected readonly statusLabels = SECTOR_STATUS_LABELS;
  protected readonly clock = clock;
  protected readonly clueTypes = CLUE_TYPE_LABELS;
  protected readonly clueStatus = CLUE_STATUS_LABELS;
  protected readonly $note = signal('');
  protected readonly $clueOpen = signal(false);
  protected readonly $findingOpen = signal(false);
  /** Este celular registró un hallazgo: el resultado no se difunde, se espera al puesto. */
  protected readonly $findingSent = signal(false);
  protected readonly demobilizationLabels = DEMOBILIZATION_LABELS;
  /** Las personas que siguen buscándose (las que tienen hallazgo ya no se ofrecen). */
  protected readonly $findingPersons = computed<FindingPerson[]>(() =>
    (this.$search()?.missingPersons ?? []).filter((person) => person.status === 'MISSING').map((person) => ({ id: person.id, name: missingPersonName(person) })),
  );
  /** Hasta que el backend lo recalcule, el último reporte que mandó este celular (sin señal, el reloj no espera). */
  protected readonly $lastReportAt = signal<number | null>(null);
  protected readonly card = toMissingPersonCard;
  protected readonly $dark = computed(() => this.#theme.$resolvedMode() === 'dark');

  protected readonly $search = signal<MySearch | null>(null);
  /** Contrato 65: cuánto queda por revisar si el mando lo nombró revisor; `null` si no lo es (403). */
  protected readonly $reviewPending = signal<number | null>(null);
  protected readonly $review = signal<AerialReviewRequest | null>(null);
  protected readonly $error = signal<string | null>(null);
  protected readonly $sending = signal<SearchSectorStatus | null>(null);
  protected readonly $leaving = signal(false);
  protected readonly $now = signal(new Date());
  /** Cuándo llegó la última lectura: `me.fieldMinutes` es a esa hora y, sin descanso, el tiempo sigue corriendo. */
  readonly #readAt = signal(Date.now());
  protected readonly $fieldMinutes = computed(() => (this.$search()?.me.fieldMinutes ?? 0) + Math.max(0, (this.$now().getTime() - this.#readAt()) / 60_000));
  protected readonly fieldTime = fieldTime;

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
    const search = this.$search();
    const post = search?.commandPost;
    const markers: MapMarker[] = post ? [{ id: 'post', kind: 'station', point: post.location, label: 'PC', title: `Puesto de mando${post.reference ? ': ' + post.reference : ''}`, tone: 'info' }] : [];
    for (const clue of search?.clues ?? []) {
      markers.push({ id: `clue-${clue.id}`, kind: 'station', point: clue.location, label: CLUE_TYPE_LABELS[clue.type], title: `Indicio: ${CLUE_TYPE_LABELS[clue.type]} · ${CLUE_STATUS_LABELS[clue.status]}`, tone: clue.status === 'VERIFIED' ? 'success' : clue.status === 'DISCARDED' ? 'inactive' : 'warning' });
    }
    return markers;
  });
  protected readonly $myClues = computed(() => (this.$search()?.clues ?? []).filter((clue) => clue.mine));
  /**
   * Cuándo le toca reportar al jefe (`me.reportDueAt`, contrato 25), con el reloj del celular. Un reporte recién hecho
   * desde aquí (todavía en la cola o sin recargar) corre el plazo un intervalo.
   */
  protected readonly $reportDue = computed(() => {
    const search = this.$search();
    if (!search?.me.isTeamLeader || !search.me.reportDueAt) return null;
    const local = this.$lastReportAt();
    const fromServer = new Date(search.me.reportDueAt).getTime();
    const due = local ? Math.max(fromServer, local + search.reportIntervalMinutes * 60_000) : fromServer;
    return reportDueLabel(new Date(due).toISOString(), this.$now());
  });

  constructor() {
    const realtime = inject(RealtimeService);
    const ticks = realtime.watch({ rooms: () => [`incident:${this.incidentId()}`], types: ['search.updated', 'incident.updated', 'search.aerial.updated', 'search.airspace.updated'], pollMs: POLL_MS });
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
        this.#readAt.set(Date.now());
        this.$error.set(null);
        this.$now.set(new Date());
        this.#sharing.sync(search.incidentId, search.me.sharingLocation && !search.me.checkedOutAt);
      });
    effect(() => {
      const id = this.incidentId();
      untracked(() => {
        this.$search.set(null);
        this.$lastReportAt.set(null);
      });
    });
    const coverageTicks = realtime.watch({ rooms: () => [`incident:${this.incidentId()}`], types: ['search.coverage.updated'], pollMs: 60_000 });
    toObservable(computed(() => (this.$search()?.me.isTeamLeader && !this.$search()?.me.checkedOutAt ? this.incidentId() : null)))
      .pipe(
        switchMap((id) => {
          if (!id) {
            this.$coverage.set(null);
            return EMPTY;
          }
          return coverageTicks.pipe(switchMap(() => this.#api.myCoverage(id).pipe(catchError(() => EMPTY))));
        }),
        takeUntilDestroyed(),
      )
      .subscribe((coverage) => this.$coverage.set(coverage));
    // Contrato 65: ¿lo nombraron revisor? Se pregunta al material (403 si no); se relee con su aviso.
    const aerialTicks = realtime.watch({ rooms: () => [`incident:${this.incidentId()}`], types: ['search.aerial.updated'], pollMs: 120_000 });
    toObservable(this.incidentId)
      .pipe(
        filter(Boolean),
        switchMap((id) =>
          aerialTicks.pipe(
            switchMap(() =>
              this.#api.aerial(id).pipe(
                catchError((error) => {
                  if (readApiError(error).status >= 400) this.$reviewPending.set(null);
                  return EMPTY;
                }),
              ),
            ),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((aerial) => this.$reviewPending.set(aerial.totals.pending));
    const clockTimer = setInterval(() => this.$now.set(new Date()), 30_000);
    inject(DestroyRef).onDestroy(() => clearInterval(clockTimer));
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

  /** Reporte de un toque: con la nota (si hay), la hora y la posición. Va por la cola sin señal. */
  protected async report(kind: 'NO_NEWS' | 'NEED_SUPPORT' | 'SECTOR_FINISHED', sectorStatus?: 'COVERED' | 'COVERED_LOW_CONFIDENCE') {
    const id = this.incidentId();
    const note = this.$note().trim() || null;
    const location = await quickPosition();
    await this.field.report(id, { id: crypto.randomUUID(), kind, note, occurredAt: new Date().toISOString(), location, ...(sectorStatus ? { sectorStatus } : {}) });
    this.$note.set('');
    this.$lastReportAt.set(Date.now());
    const text = kind === 'NO_NEWS' ? 'Reportaste: sin novedad.' : kind === 'NEED_SUPPORT' ? 'Pediste apoyo al puesto.' : 'Reportaste el sector terminado.';
    this.#toast.show(navigator.onLine ? text : `${text} Sin señal: sale al recuperarla.`, navigator.onLine ? 'success' : 'warning');
    setTimeout(() => this.#refresh(), 1500);
  }

  protected findingSaved() {
    this.$findingOpen.set(false);
    this.$findingSent.set(true);
    setTimeout(() => this.#refresh(), 1500);
  }

  protected clueSaved() {
    this.$clueOpen.set(false);
    // Registrar un indicio cuenta como reporte del equipo.
    this.$lastReportAt.set(Date.now());
    setTimeout(() => this.#refresh(), 1500);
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

  /** Después de despegar, aterrizar, subir o revisar. */
  protected refreshAerial() {
    this.#refresh();
    if (this.$reviewPending() !== null) this.#api.aerial(this.incidentId()).subscribe({ next: (aerial) => this.$reviewPending.set(aerial.totals.pending), error: () => undefined });
  }

  #refresh() {
    this.#api.mySearch(this.incidentId()).subscribe({ next: (search) => this.$search.set(search), error: () => undefined });
  }
}

/** La posición para el reporte, si el GPS responde rápido (el reporte no la espera). */
async function quickPosition(): Promise<{ lat: number; lng: number; accuracyM: number | null } | null> {
  try {
    const { coords } = await Geolocation.getCurrentPosition({ enableHighAccuracy: true, timeout: 5_000, maximumAge: 60_000 });
    return { lat: coords.latitude, lng: coords.longitude, accuracyM: coords.accuracy ? Math.round(coords.accuracy) : null };
  } catch {
    return null;
  }
}

