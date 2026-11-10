import { computed, DestroyRef, effect, inject, Injectable, signal, untracked } from '@angular/core';
import { WhoamiService } from 'src/app/core/services/whoami';
import { CommandIncident, OfficerApi } from 'src/app/modules/officer/data-access';
import { AlertResponse, alertView, Availability, AvailabilityInput, FirefighterAlertApi, MyAlert, VEHICLE_STATUS_LABELS } from 'src/app/modules/alerts/data-access';
import { readApiError } from 'src/app/core/utils';
import { DEMO_COMPANY, DEMO_MEETING_NOTICE } from './home-demo';
import { ActiveIncident, CompanyNow, MeetingNotice, VehicleStatus } from './home.models';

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
 * FirefighterAlertApi (contrato 08, hoy con datos simulados). Mi compañía y la citación siguen en home-demo.ts
 * hasta que tengan contrato.
 */
@Injectable()
export class HomeStore {
  readonly #api = inject(FirefighterAlertApi);
  readonly #officer = inject(OfficerApi);
  readonly #whoami = inject(WhoamiService);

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
      code: view.code ?? `Emergencia ${view.number ?? ''}`.trim(),
      title: view.name ?? '',
      address: view.address ?? 'Punto marcado en el mapa',
      distance: `${alert.company.number}ª Cía`,
      startedAt: new Date(alert.sentAt),
      vehicles: alert.vehicles.map((v) => ({ code: v.code, label: VEHICLE_STATUS_LABELS[v.vehicleStatus] ?? v.vehicleStatus, state: VEHICLE_STATE[v.vehicleStatus] ?? 'inactive' })),
      firefightersEnRoute: responders ? responders.goingToStation + responders.goingToScene : 0,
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
  readonly $company = signal<CompanyNow>(DEMO_COMPANY);
  readonly $meetingNotice = signal<MeetingNotice | null>(DEMO_MEETING_NOTICE);
  /** Segundos desde el despacho (cronómetro de la tarjeta de emergencia). */
  readonly $elapsed = signal(0);

  constructor() {
    this.reload();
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
  }

  /** 404 FIREFIGHTER_NOT_LINKED: la cuenta aún no está ligada a un voluntario (paso 7). */
  readonly $notLinked = signal(false);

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
