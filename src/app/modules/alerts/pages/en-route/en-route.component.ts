import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { ThemeService } from 'src/app/core/services/theme.service';
import { CheckInResult, checkInMessage, clock } from 'src/app/modules/kiosk/data-access';
import { StationCheckInSheetComponent } from 'src/app/modules/kiosk/ui';
import { environment } from 'src/environments/environment';
import { ButtonComponent, HeadingComponent, IconComponent, MapComponent, MapMarker, ToastService, TopBarComponent } from 'src/ui';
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
 * hitos, carros y cuántos van. «Navegar» abre Waze (T-046). «Llegué al cuartel» llega con el marcador (M5).
 */
@Component({
  selector: 'app-en-route',
  imports: [TopBarComponent, MapComponent, HeadingComponent, IconComponent, ButtonComponent, MilestonesComponent, StationCheckInSheetComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'ion-page bg-background' },
  templateUrl: './en-route.component.html',
})
export class EnRouteComponent {
  readonly #api = inject(FirefighterAlertApi);
  readonly #router = inject(Router);
  readonly #theme = inject(ThemeService);
  readonly #toast = inject(ToastService);
  readonly $checkInOpen = signal(false);

  readonly $checkingPresence = signal(false);

  /**
   * Llegué al cuartel (contrato 09). Marcar con el celular alterna entrada y salida: si ya estoy en el cuartel, no se
   * marca (sería la salida) y solo se avisa.
   */
  arrived() {
    this.$checkingPresence.set(true);
    this.#api.availability().subscribe({
      next: (availability) => {
        this.$checkingPresence.set(false);
        const atStation = availability.atStation;
        if (atStation) this.#toast.show(`Ya estás en ${atStation.name} desde las ${clock(atStation.since)}.`, 'success');
        else this.$checkInOpen.set(true);
      },
      // Sin voluntario ligado o sin señal: el marcador responde lo que corresponda.
      error: () => {
        this.$checkingPresence.set(false);
        this.$checkInOpen.set(true);
      },
    });
  }

  marked(result: CheckInResult) {
    this.$checkInOpen.set(false);
    this.#toast.show(checkInMessage(result), 'success');
  }

  readonly alertId = input.required<string>();
  readonly alert = rxResource({ params: () => this.alertId(), stream: ({ params }) => this.#api.alert(params) });
  readonly $alert = computed(() => (this.alert.hasValue() ? this.alert.value() : null));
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
    return view ? `${view.code ?? `Emergencia ${view.number ?? ''}`.trim()} · En camino` : 'En camino';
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
      markers.push({ id: 'incident', kind: 'incident', point: view.location, label: String(view.number ?? '!'), title: `Emergencia ${view.number ?? ''}`.trim(), tone: 'alarm' });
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
        ? { label: 'Llegada al lugar', detail: '—', state: going ? 'now' : 'todo' }
        : { label: 'Llegada al cuartel', detail: '—', state: going ? 'now' : 'todo' },
      { label: this.$toScene() ? 'En el lugar' : 'Salida en carro', detail: '—', state: 'todo' },
    ];
  });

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

  changeResponse() {
    this.#router.navigate(['/alerts', this.alertId()]);
  }
}
