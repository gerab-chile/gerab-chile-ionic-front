import { HomeContingencyComponent } from './ui/home-contingency.component';
import { HomeNightGuardComponent } from './ui/home-night-guard.component';
import { HomeServiceRecordComponent } from './ui/home-service-record.component';
import { HomeMeetingComponent } from './ui/home-meeting.component';
import { MyAgreementsComponent } from 'src/app/shared/minutes';
import { MyImprovementTasksComponent } from 'src/app/shared/reviews';
import { MyLogisticsTasksComponent } from 'src/app/shared/logistics';
import { FireRiskCardComponent, MyWildfireAvailabilityComponent, WildfirePrealertStore } from 'src/app/shared/wildfire-prealert';
import { HealthCheckCardComponent } from 'src/app/shared/after-fire';
import { WellbeingOfferCardComponent } from 'src/app/shared/responder-health';
import { TrackingBannerComponent } from 'src/app/shared/responder-positions';
import { PERMISSIONS } from 'src/app/core/permissions';
import { registerPullToRefresh } from 'src/app/core/services/pull-to-refresh';
import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked, viewChild } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { MyActiveSearch, SearchesApi } from 'src/app/shared/searches';
import { finalize } from 'rxjs';
import { WhoamiService } from 'src/app/core/services/whoami';
import { SetupAccess } from 'src/app/modules/tenant-setup/data-access/setup-access';
import { SetupReminderComponent } from 'src/app/modules/tenant-setup/ui/setup-reminder/setup-reminder.component';
import { AuthService } from 'src/app/modules/auth/pages/data-access';
import { AvailabilityStatus } from 'src/app/modules/alerts/data-access';
import { CheckInResult, checkInMessage } from 'src/app/modules/kiosk/data-access';
import { StationCheckInSheetComponent } from 'src/app/modules/kiosk/ui';
import { ButtonComponent, IconComponent, NoticeComponent, QuickActionComponent, ToastService } from 'src/ui';
import { HomeStore } from './data-access';
import { OfficerOutbox } from 'src/app/modules/officer/data-access';
import {
  AvailabilityCardComponent,
  AvailabilityReport,
  AvailabilitySheetComponent,
  CommandCardComponent,
  CompanyCardComponent,
  HomeHeaderComponent,
  IncidentCardComponent,
  IncidentStatusCardComponent,
  PreAlertCardComponent,
} from './ui';

/**
 * 3. Inicio del voluntario (docs/diseno/pantallas/celular/*-03-inicio.jpg). La emergencia en curso, el preaviso y la
 * disponibilidad salen del contrato 08; «Mi compañía ahora» y «Llamar a la central», del contrato 14. «Ver» abre la alarma
 * o, si ya respondí, «En camino».
 */
@Component({
  selector: 'app-home',
  templateUrl: './home.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [HomeStore, WildfirePrealertStore],
  imports: [SetupReminderComponent, HomeContingencyComponent, HomeMeetingComponent, MyAgreementsComponent, HomeNightGuardComponent, HomeServiceRecordComponent, MyImprovementTasksComponent,
    MyLogisticsTasksComponent,
    FireRiskCardComponent,
    MyWildfireAvailabilityComponent,
    HealthCheckCardComponent,
    WellbeingOfferCardComponent,
    TrackingBannerComponent,
    HomeHeaderComponent,
    IncidentCardComponent,
    IncidentStatusCardComponent,
    PreAlertCardComponent,
    AvailabilityCardComponent,
    AvailabilitySheetComponent,
    CommandCardComponent,
    QuickActionComponent,
    NoticeComponent,
    CompanyCardComponent,
    StationCheckInSheetComponent,
    ButtonComponent,
    IconComponent,
    RouterLink,
  ],
  host: { class: 'grid items-start gap-3.5 @2xl:grid-cols-2 @6xl:grid-cols-3' },
})
export class HomeComponent {
  readonly #toast = inject(ToastService);
  readonly #router = inject(Router);
  readonly store = inject(HomeStore);

  /** Búsquedas en las que estoy en terreno (contrato 24): un acceso arriba, sin volver a escanear. */
  readonly #searches = inject(SearchesApi);
  readonly $searches = signal<readonly MyActiveSearch[]>([]);

  /** «Mi guardia» (contrato 42). */
  private readonly nightGuard = viewChild(HomeNightGuardComponent);
  /** «Mi asistencia» (contrato 44). */
  private readonly serviceRecord = viewChild(HomeServiceRecordComponent);
  /** La próxima citación (contrato 45). */
  private readonly meeting = viewChild(HomeMeetingComponent);
  /** «Mis acuerdos» (contrato 46). */
  private readonly agreements = viewChild(MyAgreementsComponent);
  /** La disponibilidad para la guardia preventiva (contrato 55). */
  private readonly wildfireAvailability = viewChild(MyWildfireAvailabilityComponent);
  /** «¿Cómo quedaste después del incendio?» (contrato 56). */
  private readonly healthCheck = viewChild(HealthCheckCardComponent);
  /** Contrato 70: «Un mensaje del cuerpo para ti» (la contención después de una emergencia difícil). */
  private readonly wellbeing = viewChild(WellbeingOfferCardComponent);
  /** «Riesgo forestal» con la guardia preventiva: solo la comandancia (contrato 55). */
  readonly prealert = inject(WildfirePrealertStore);
  readonly $command = computed(() => this.#whoami.$permissions().has(PERMISSIONS.INCIDENTS.COMMAND));
  /** T-157: quien administra el cuerpo ve cuántos pasos de la puesta en marcha faltan; quien puede hacer un paso, si se lo asignaron. */
  readonly #setupAccess = inject(SetupAccess);
  readonly $canSetup = computed(() => this.#setupAccess.canManageSettings() || ['personnel:manage', 'positions:manage', 'fleet:manage'].some((p) => this.#whoami.$permissions().has(p)));

  constructor() {
    // Deslizar hacia abajo recarga la emergencia, la disponibilidad, «Mi compañía» y la guardia.
    registerPullToRefresh(() => {
      this.#loadSearches();
      this.nightGuard()?.reload();
      this.serviceRecord()?.reload();
      this.meeting()?.reload();
      this.agreements()?.reload();
      this.wildfireAvailability()?.reload();
      this.healthCheck()?.reload();
      this.wellbeing()?.reload();
      if (this.$command()) this.prealert.refresh();
      return this.store.refresh();
    });
    this.#loadSearches();
    effect(() => {
      if (this.$command()) untracked(() => this.prealert.connect({ risk: true, guards: true, requests: true }));
    });
  }

  #loadSearches() {
    this.#searches.mySearches().subscribe({ next: (list) => this.$searches.set(list), error: () => this.$searches.set([]) });
  }
  readonly #user = inject(AuthService).$user;
  readonly #whoami = inject(WhoamiService);
  readonly $company = computed(() => this.#whoami.$roles().map((role) => role.name).join(' · '));
  readonly $firstName = computed(() => (this.#whoami.$whoami()?.user ?? this.#user())?.name ?? '');

  // ---------- Emergencia en curso ----------
  readonly $responding = signal(false);

  goingToIncident() {
    const alert = this.store.$alert();
    if (!alert || this.$responding()) return;
    this.$responding.set(true);
    this.store
      .respond(alert.alertId, 'GOING_TO_STATION')
      .pipe(finalize(() => this.$responding.set(false)))
      .subscribe({
        next: () => {
          this.store.reload();
          this.#router.navigate(['/alerts', alert.alertId, 'en-route']);
        },
        error: () => this.#toast.show('No se pudo enviar tu respuesta. Vuelve a intentarlo.', 'error'),
      });
  }

  /** Sin respuesta, la alarma; ya respondida, «En camino». */
  viewIncident() {
    const alert = this.store.$alert() ?? this.store.$preAlert();
    if (!alert) return;
    const going = alert.kind === 'ALERT' && this.store.$enRoute();
    this.#router.navigate(going ? ['/alerts', alert.alertId, 'en-route'] : ['/alerts', alert.alertId]);
  }

  // ---------- Oficial a cargo (contrato 11) ----------
  readonly #officerOutbox = inject(OfficerOutbox);

  openCommand(incidentId: string) {
    void this.#router.navigate(['/officer', incidentId]);
  }

  /** 7-0 desde el inicio: sale por la cola sin señal y abre el panel. */
  async takeCommand(incidentId: string) {
    await this.#officerOutbox.enqueue(incidentId, { type: 'TAKE_COMMAND' });
    this.#toast.show('Tomaste el mando (7-0). La central lo ve en la emergencia.', 'success');
    this.openCommand(incidentId);
  }

  // ---------- Disponibilidad ----------
  readonly $sheetOpen = signal(false);
  readonly $sheetStatus = signal<AvailabilityStatus>('ON_DUTY');
  readonly $savingAvailability = signal(false);

  openAvailability(status: AvailabilityStatus) {
    this.$sheetStatus.set(status);
    this.$sheetOpen.set(true);
  }

  /** Cancelar deja la tarjeta como estaba (el selector se había movido). */
  closeAvailability() {
    this.$sheetOpen.set(false);
    const current = this.store.$availability();
    if (current) this.store.$availability.set({ ...current });
  }

  reportAvailability(report: AvailabilityReport) {
    this.$savingAvailability.set(true);
    this.store
      .reportAvailability(report)
      .pipe(finalize(() => this.$savingAvailability.set(false)))
      .subscribe({
        next: (availability) => {
          this.store.$availability.set({ ...availability, atStation: this.store.$availability()?.atStation ?? null });
          this.$sheetOpen.set(false);
          const until = availability.validUntil ? new Date(availability.validUntil).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', hour12: false }) : availability.shiftChangeTime;
          this.#toast.show(`Reportaste ${report.status === 'ON_DUTY' ? '0-9' : '0-8'} hasta las ${until}.`, 'success');
        },
        error: () => this.#toast.show('No se pudo reportar tu disponibilidad. Vuelve a intentarlo.', 'error'),
      });
  }

  // ---------- Marcar en el cuartel (contrato 09) ----------
  readonly $checkInOpen = signal(false);

  marked(result: CheckInResult) {
    this.$checkInOpen.set(false);
    this.store.reload();
    this.#toast.show(checkInMessage(result), 'success');
  }
}
