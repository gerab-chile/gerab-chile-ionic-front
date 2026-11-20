import { computed, DestroyRef, effect, inject, Injectable, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, EMPTY, firstValueFrom, forkJoin, Observable, of, switchMap } from 'rxjs';
import { RealtimeService } from 'src/app/core/services/realtime';
import { CompanyApi, MyCompany } from 'src/app/modules/company/data-access';
import { QrActionsService } from 'src/app/modules/layout/services/qr-actions.service';
import { WhoamiService } from 'src/app/core/services/whoami';
import { CommandIncident, OfficerApi } from 'src/app/modules/officer/data-access';
import { AlertResponse, alertView, Availability, AvailabilityInput, FirefighterAlertApi, MyAlert, VEHICLE_STATUS_LABELS } from 'src/app/modules/alerts/data-access';
import { readApiError } from 'src/app/core/utils';
import { ActiveIncident, VehicleStatus } from './home.models';

const COMPANY_REFRESH_MS = 30_000;

const VEHICLE_STATE: Record<string, VehicleStatus['state']> = {
  ALERTED: 'en-route',
  EN_ROUTE: 'en-route',
  ON_SCENE: 'on-scene',
  LEAVING_SCENE: 'route',
  IN_STATION: 'available',
  OUT_OF_SERVICE: 'inactive',
};

/**
 * Estado del inicio del voluntario. La emergencia en curso, el preaviso y la disponibilidad salen de
 * FirefighterAlertApi (contrato 08); «Mi compañía ahora» y el teléfono de la central, de CompanyApi (contrato 14, cada
 * 30 s con ETag). La citación es de la Fase 3.
 */
@Injectable()
export class HomeStore {
  readonly #api = inject(FirefighterAlertApi);
  readonly #officer = inject(OfficerApi);
  readonly #whoami = inject(WhoamiService);
  readonly #company = inject(CompanyApi);

  readonly $alerts = signal<MyAlert[]>([]);
  /** La alarma de verdad más reciente (sale en la tarjeta roja). */
  readonly $alert = computed(() => this.$alerts().find((a) => a.kind === 'ALERT') ?? null);
  /** «Posible salida»: preaviso sin alarma todavía. */
  readonly $preAlert = computed(() => (this.$alert() ? null : (this.$alerts().find((a) => a.kind === 'PRE_ALERT') ?? null)));
  readonly $incident = computed<ActiveIncident | null>(() => {
    const alert = this.$alert();
    if (!alert) return null;
    const view = alertView(alert);
    const responders = alert.companyResponders;
    return {
      code: view.code ?? `${view.isDrill ? 'Simulacro S-' : 'Emergencia '}${view.number ?? ''}`.trim(),
      title: view.name ?? '',
      address: view.address ?? 'Punto marcado en el mapa',
      distance: `${alert.company.number}ª Cía`,
      startedAt: new Date(alert.sentAt),
      vehicles: alert.vehicles.map((v) => ({ code: v.code, label: VEHICLE_STATUS_LABELS[v.vehicleStatus] ?? v.vehicleStatus, state: VEHICLE_STATE[v.vehicleStatus] ?? 'inactive' })),
      firefightersEnRoute: responders ? responders.goingToStation + responders.goingToScene : 0,
      isDrill: view.isDrill,
    };
  });
  /** Ya respondí que voy (al cuartel o directo). */
  readonly $enRoute = computed(() => {
    const response = this.$alert()?.myResponse?.response;
    return response === 'GOING_TO_STATION' || response === 'GOING_TO_SCENE';
  });
  readonly $availability = signal<Availability | null>(null);
  /** Emergencias activas donde puedo mandar (contrato 11): solo con `incidents:command` o `incidents:close`. */
  readonly $commands = signal<CommandIncident[]>([]);
  readonly $canCommand = computed(() => {
    const permissions = this.#whoami.$permissions();
    return permissions.has('incidents:command') || permissions.has('incidents:close');
  });
  /** Mi compañía ahora (null mientras carga o sin voluntario ligado). */
  readonly $company = signal<MyCompany | null>(null);
  /** Segundos desde el despacho (cronómetro de la tarjeta de emergencia). */
  readonly $elapsed = signal(0);

  constructor() {
    this.reload();
    // Una marca hecha con «Escanear» (barra inferior) actualiza la disponibilidad.
    const qr = inject(QrActionsService);
    effect(() => {
      if (qr.$lastCheckIn()) untracked(() => this.reload());
    });
    // Los permisos llegan con whoami, que puede terminar después de abrir el inicio.
    effect(() => {
      if (this.$canCommand()) untracked(() => this.#loadCommands());
    });
    const tick = () => {
      const started = this.$incident()?.startedAt;
      this.$elapsed.set(started ? Math.floor((Date.now() - started.getTime()) / 1000) : 0);
    };
    tick();
    const timer = setInterval(tick, 1000);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
    // Contrato 17: la sala de mi compañía avisa marcas, carros y despachos; sin conexión, cada 30 s como antes.
    inject(RealtimeService)
      .watch({ rooms: () => [this.#company.$companyId() ? `company:${this.#company.$companyId()}` : ''], pollMs: COMPANY_REFRESH_MS })
      .pipe(
        switchMap(() => this.#company.company().pipe(catchError(() => EMPTY))),
        takeUntilDestroyed(),
      )
      .subscribe((company) => this.$company.set(company));
  }

  /** 404 FIREFIGHTER_NOT_LINKED: la cuenta aún no está ligada a un voluntario (paso 7). */
  readonly $notLinked = signal(false);

  /** Deslizar hacia abajo: todo lo del inicio, y termina cuando llega. */
  refresh(): Promise<unknown> {
    const quiet = <T>(request: Observable<T>) => request.pipe(catchError(() => of(null)));
    return firstValueFrom(
      forkJoin({
        alerts: quiet(this.#api.activeAlerts()),
        availability: quiet(this.#api.availability()),
        company: quiet(this.#company.company()),
        commands: this.$canCommand() ? quiet(this.#officer.myIncidents()) : of(null),
      }),
    ).then(({ alerts, availability, company, commands }) => {
      if (alerts) this.$alerts.set(alerts);
      if (availability) this.$availability.set(availability);
      if (company) this.$company.set(company);
      if (commands) this.$commands.set(commands);
    });
  }

  reload() {
    if (this.$canCommand()) this.#loadCommands();
    this.#api.activeAlerts().subscribe({ next: (alerts) => this.$alerts.set(alerts), error: () => undefined });
    this.#api.availability().subscribe({
      next: (availability) => this.$availability.set(availability),
      error: (error) => this.$notLinked.set(readApiError(error).code === 'FIREFIGHTER_NOT_LINKED'),
    });
  }

  #loadCommands() {
    this.#officer.myIncidents().subscribe({ next: (incidents) => this.$commands.set(incidents), error: () => undefined });
  }

  respond(alertId: string, response: AlertResponse) {
    return this.#api.respond(alertId, crypto.randomUUID(), response);
  }

  reportAvailability(input: Omit<AvailabilityInput, 'id'>) {
    return this.#api.reportAvailability({ ...input, id: crypto.randomUUID() });
  }
}
