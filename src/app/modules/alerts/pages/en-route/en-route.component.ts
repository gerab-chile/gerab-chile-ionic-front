import { TrackingBannerComponent } from 'src/app/shared/responder-positions';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, input, signal } from '@angular/core';
import { Geolocation } from '@capacitor/geolocation';
import { rxResource, toSignal } from '@angular/core/rxjs-interop';
import { catchError, of, timer } from 'rxjs';
import { MassCasualtyApi } from 'src/app/shared/mass-casualty';
import { ResponderHealthApi } from 'src/app/shared/responder-health';
import { Router } from '@angular/router';
import { ThemeService } from 'src/app/core/services/theme.service';
import { StationArrivalPointRequestDto, StationArrivalResponseDto } from 'src/app/core/api/operations/models';
import { readApiError } from 'src/app/core/utils';
import { environment } from 'src/environments/environment';
import { ButtonComponent, DrillBannerComponent, NoticeComponent, HeadingComponent, IconComponent, MapComponent, MapMarker, MissingPersonCardComponent, ToastService, TopBarComponent } from 'src/ui';
import { toMissingPersonCard } from 'src/app/shared/missing-persons';
import { alertView, FirefighterAlertApi, RESPONSE_LABELS, VEHICLE_STATUS_LABELS, wazeUrl } from '../../data-access';
import { Milestone, MilestonesComponent } from '../../ui/milestones.component';

const DOT: Record<string, string> = {
  ALERTED: 'bg-warning',
  EN_ROUTE: 'bg-warning',
  ON_SCENE: 'bg-accent',
  LEAVING_SCENE: 'bg-info',
  IN_STATION: 'bg-inactive',
  OUT_OF_SERVICE: 'bg-inactive',
};

/**
 * En camino (docs/diseno/pantallas/celular/*-04-en-camino.jpg · contrato 08): mapa con la emergencia y mi cuartel,
 * hitos, carros y cuántos van. «Navegar» abre Waze (T-046). «Llegué al cuartel» registra la llegada con un toque, sin
 * código (contrato 63): manda la ubicación si el GPS responde rápido y, sin señal, la guarda y la reintenta.
 */
@Component({
  selector: 'app-en-route',
  imports: [TrackingBannerComponent, DrillBannerComponent, NoticeComponent, TopBarComponent, MapComponent, HeadingComponent, IconComponent, ButtonComponent, MilestonesComponent, MissingPersonCardComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'ion-page bg-background' },
  templateUrl: './en-route.component.html',
})
export class EnRouteComponent {
  readonly #api = inject(FirefighterAlertApi);
  readonly #router = inject(Router);
  readonly #theme = inject(ThemeService);
  readonly #toast = inject(ToastService);
  readonly #destroyRef = inject(DestroyRef);
  /** Contrato 63: el toque recién registrado (antes de que se recargue la alerta). */
  readonly #arrival = signal<Readonly<StationArrivalResponseDto> | null>(null);
  readonly $arriving = signal(false);
  /** Tocado sin señal: se reintenta con el mismo id y la hora del toque. */
  readonly $pending = signal(false);
  #arrivalId: string | null = null;
  #arrivedAt: string | null = null;
  #retry: ReturnType<typeof setTimeout> | null = null;
  /** Persona buscada (contrato 23): la ficha sin datos sensibles. */
  protected readonly card = toMissingPersonCard;

  constructor() {
    const online = () => this.$pending() && this.#send(null);
    window.addEventListener('online', online);
    this.#destroyRef.onDestroy(() => {
      window.removeEventListener('online', online);
      if (this.#retry) clearTimeout(this.#retry);
    });
  }

  /** La hora de llegada: la del toque recién hecho, o la que ya trae la alerta. */
  readonly $arrivedAt = computed(() => this.#arrival()?.arrivedAt ?? this.$alert()?.myResponse?.arrivedAtStationAt ?? null);

  /** «Llegué al cuartel»: un toque. La ubicación se pide con poco plazo y nunca bloquea. */
  async arrive() {
    if (this.$arriving() || this.$pending() || this.$arrivedAt()) return;
    this.#arrivalId ??= crypto.randomUUID();
    this.#arrivedAt ??= new Date().toISOString();
    this.$arriving.set(true);
    this.#send(await this.#location());
  }

  async #location(): Promise<StationArrivalPointRequestDto | null> {
    try {
      const { coords } = await Geolocation.getCurrentPosition({ enableHighAccuracy: true, timeout: 4_000, maximumAge: 60_000 });
      return { latitude: coords.latitude, longitude: coords.longitude, ...(coords.accuracy ? { accuracyMeters: Math.round(coords.accuracy) } : {}) };
    } catch {
      return null;
    }
  }

  #send(location: StationArrivalPointRequestDto | null) {
    if (!this.#arrivalId || !this.#arrivedAt) return;
    if (this.#retry) clearTimeout(this.#retry);
    this.#api.stationArrival(this.alertId(), { id: this.#arrivalId, arrivedAt: this.#arrivedAt, location }).subscribe({
      next: (arrival) => {
        const wasPending = this.$pending();
        this.$arriving.set(false);
        this.$pending.set(false);
        this.#arrival.set(arrival);
        this.#arrivalId = null;
        this.#arrivedAt = null;
        const far = arrival.far && arrival.distanceMeters !== null ? ` El GPS te ubica a ${distanceText(arrival.distanceMeters)} del cuartel: la central lo verá.` : '';
        const head = arrival.alreadyIn ? 'Ya estabas en el cuartel.' : `Llegada registrada · ${this.time(arrival.arrivedAt)}${wasPending ? ' (se envió al volver la señal)' : ''}.`;
        this.#toast.show(`${head}${far}`, arrival.far ? 'warning' : 'success');
        this.alert.reload();
      },
      error: (error: unknown) => {
        this.$arriving.set(false);
        const { status, code, details } = readApiError(error);
        if (status === 0 || status === -1) {
          // Sin señal: queda guardada con su hora y se reintenta (cada 15 s y al volver la conexión).
          if (!this.$pending()) this.#toast.show('Sin señal: tu llegada quedó guardada con su hora y se enviará sola.', 'warning');
          this.$pending.set(true);
          this.#retry = setTimeout(() => this.#send(location), 15_000);
          return;
        }
        this.$pending.set(false);
        this.#arrivalId = null;
        this.#arrivedAt = null;
        this.#toast.show(arrivalErrorText(code, details), 'error');
        if (code === 'NOT_GOING_TO_STATION' || code === 'ALERT_CLOSED') this.alert.reload();
      },
    });
  }

  readonly alertId = input.required<string>();
  readonly alert = rxResource({ params: () => this.alertId(), stream: ({ params }) => this.#api.alert(params) });
  readonly $alert = computed(() => (this.alert.hasValue() ? this.alert.value() : null));
  /** Contrato 68: si la emergencia tiene el modo víctimas múltiples activo, el aviso abre el triage (403/404 se ignoran). */
  readonly #massCasualtyApi = inject(MassCasualtyApi);
  readonly $incidentId = computed(() => this.$alert()?.incident?.id ?? null);
  readonly massCasualty = rxResource({
    params: () => this.$incidentId() ?? undefined,
    stream: ({ params }) => this.#massCasualtyApi.get(params).pipe(catchError(() => of(null))),
  });
  readonly $massCasualty = computed(() => (this.massCasualty.hasValue() && this.massCasualty.value()?.active ? this.$incidentId() : null));
  /**
   * Contrato 70: si me designaron encargado de rehabilitación, el aviso abre su pantalla. Lo sé porque veo los signos
   * sin estar a cargo con la emergencia abierta (403 y la función apagada se ignoran). Se vuelve a pedir cada minuto.
   */
  readonly #healthApi = inject(ResponderHealthApi);
  readonly #healthTick = toSignal(timer(0, 60_000));
  readonly health = rxResource({
    params: () => {
      const id = this.$incidentId();
      return id ? { id, tick: this.#healthTick() ?? 0 } : undefined;
    },
    stream: ({ params }) => this.#healthApi.get(params.id).pipe(catchError(() => of(null))),
  });
  readonly $rehabLead = computed(() => {
    const data = this.health.hasValue() ? this.health.value() : null;
    return data?.enabled && data.canSeeVitals && !data.canCommand && !data.frozenAt ? this.$incidentId() : null;
  });
  readonly $view = computed(() => {
    const alert = this.$alert();
    return alert ? alertView(alert) : null;
  });
  readonly tilesUrl = environment.mapTilesUrl;
  readonly $dark = computed(() => this.#theme.$resolvedMode() === 'dark');
  readonly responseLabels = RESPONSE_LABELS;

  /** Directo al lugar: el destino es la emergencia; si no, mi cuartel. */
  readonly $toScene = computed(() => this.$alert()?.myResponse?.response === 'GOING_TO_SCENE');
  readonly $title = computed(() => {
    const view = this.$view();
    return view ? `${view.isDrill ? 'Simulacro · ' : ''}${view.code ?? `Emergencia ${view.number ?? ''}`.trim()} · En camino` : 'En camino';
  });

  readonly $markers = computed<MapMarker[]>(() => {
    const alert = this.$alert();
    if (!alert) return [];
    const markers: MapMarker[] = [];
    if (alert.station?.location) {
      markers.push({ id: 'station', kind: 'station', point: alert.station.location, label: `Cuartel ${alert.company.number}ª`, title: alert.station.name, tone: 'neutral' });
    }
    const view = alertView(alert);
    if (view.location) {
      markers.push({ id: 'incident', kind: 'incident', point: view.location, label: view.number ? `${view.isDrill ? 'S-' : ''}${view.number}` : '!', title: `${view.isDrill ? 'Simulacro S-' : 'Emergencia '}${view.number ?? ''}`.trim(), tone: 'alarm' });
    }
    return markers;
  });
  readonly $center = computed(() => this.$view()?.location ?? this.$alert()?.station?.location ?? environment.mapDefaultCenter);

  readonly $milestones = computed<Milestone[]>(() => {
    const alert = this.$alert();
    if (!alert) return [];
    const going = alert.myResponse && alert.myResponse.response !== 'NOT_AVAILABLE';
    return [
      { label: 'Alarma', detail: this.time(alert.sentAt), state: 'done' },
      { label: this.$toScene() ? 'Voy directo' : 'Voy en camino', detail: going ? this.time(alert.myResponse!.respondedAt) : '—', state: going ? 'done' : 'now' },
      this.$toScene()
        ? { label: 'Llegada al lugar', detail: this.#etaText(), state: going ? 'now' : 'todo' }
        : this.$arrivedAt()
          ? { label: 'Llegada al cuartel', detail: this.time(this.$arrivedAt()!), state: 'done' }
          : { label: 'Llegada al cuartel', detail: this.#etaText(), state: going ? 'now' : 'todo' },
      { label: this.$toScene() ? 'En el lugar' : 'Salida en carro', detail: '—', state: this.$arrivedAt() ? 'now' : 'todo' },
    ];
  });

  /** Contrato 08 · 66: «≈ 03:18», la llegada que calculó el teléfono al responder (la que ve la central); sin ella, «—». */
  #etaText(): string {
    const mine = this.$alert()?.myResponse;
    if (!mine || mine.etaMinutes === null || mine.response === 'NOT_AVAILABLE') return '—';
    return `≈ ${this.time(new Date(new Date(mine.respondedAt).getTime() + mine.etaMinutes * 60_000).toISOString())}`;
  }

  readonly $goingCount = computed(() => {
    const counts = this.$alert()?.companyResponders ?? null;
    return counts ? counts.goingToStation + counts.goingToScene : 0;
  });

  time(iso: string): string {
    return new Date(iso).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', hour12: false });
  }

  statusLabel(status: string): string {
    return VEHICLE_STATUS_LABELS[status] ?? status;
  }

  dot(status: string): string {
    return DOT[status] ?? 'bg-inactive';
  }

  /** Waze con la ruta a mi cuartel (o a la emergencia si voy directo). */
  navigate() {
    const alert = this.$alert();
    const scene = this.$view()?.location ?? null;
    const target = this.$toScene() ? scene : (alert?.station?.location ?? scene);
    if (target) window.open(wazeUrl(target), '_blank', 'noopener');
  }

  back() {
    this.#router.navigateByUrl('/home');
  }

  openRehab(incidentId: string) {
    void this.#router.navigate(['/rehab', incidentId]);
  }

  openTriage(incidentId: string) {
    void this.#router.navigate(['/triage', incidentId]);
  }

  changeResponse() {
    this.#router.navigate(['/alerts', this.alertId()]);
  }
}

/** «850 m» o «1,2 km». */
function distanceText(meters: number): string {
  return meters >= 1000 ? `${(meters / 1000).toLocaleString('es-CL', { maximumFractionDigits: 1 })} km` : `${Math.round(meters)} m`;
}

/** Los errores del contrato 63 en palabras. */
function arrivalErrorText(code: string | null, details: Record<string, unknown>): string {
  switch (code) {
    case 'NOT_GOING_TO_STATION':
      return details['response'] === 'GOING_TO_SCENE' ? 'Respondiste «Voy al lugar». Si estás en el cuartel, cambia tu respuesta a «Voy al cuartel».' : 'Para marcar la llegada, responde primero «Voy al cuartel».';
    case 'ALERT_CLOSED':
      return details['reason'] === 'TIME_LIMIT' ? 'Pasaron más de 3 horas desde la alarma: pide a la central que marque tu llegada.' : 'La emergencia ya se cerró.';
    case 'ALERT_NOT_FOUND':
      return 'Esta alarma ya no está disponible.';
    case 'STATION_NOT_FOUND':
      return 'Tu compañía no tiene un cuartel registrado. Avisa a la central.';
    case 'FIREFIGHTER_NOT_LINKED':
      return 'Tu cuenta no está ligada a un voluntario. Avisa a la central.';
    case 'PRE_ALERT_NOT_RESPONDABLE':
      return 'Es un preaviso: la llegada se marca cuando suene la alarma.';
    default:
      return 'No pudimos registrar tu llegada. Inténtalo de nuevo.';
  }
}
