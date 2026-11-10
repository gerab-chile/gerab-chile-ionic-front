import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { finalize } from 'rxjs';
import { WhoamiService } from 'src/app/core/services/whoami';
import { AuthService } from 'src/app/modules/auth/pages/data-access';
import { AvailabilityStatus } from 'src/app/modules/alerts/data-access';
import { CheckInResult, clock } from 'src/app/modules/kiosk/data-access';
import { StationCheckInSheetComponent } from 'src/app/modules/kiosk/ui';
import { NoticeComponent, QuickActionComponent, ToastService } from 'src/ui';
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
  MeetingNoticeCardComponent,
  PreAlertCardComponent,
} from './ui';

/**
 * 3. Inicio del voluntario (docs/diseno/pantallas/celular/*-03-inicio.jpg). La emergencia en curso, el preaviso y la
 * disponibilidad salen del contrato 08; «Ver» abre la alarma o, si ya respondí, «En camino».
 */
@Component({
  selector: 'app-home',
  templateUrl: './home.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [HomeStore],
  imports: [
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
    MeetingNoticeCardComponent,
    StationCheckInSheetComponent,
  ],
  host: { class: 'grid items-start gap-3.5 @2xl:grid-cols-2 @6xl:grid-cols-3' },
})
export class HomeComponent {
  readonly #toast = inject(ToastService);
  readonly #router = inject(Router);
  readonly store = inject(HomeStore);
  readonly #user = inject(AuthService).$user;
  readonly #whoami = inject(WhoamiService);
  readonly $company = computed(() => this.#whoami.$roles().map((role) => role.name).join(' · '));
  readonly $firstName = computed(() => (this.#whoami.$whoami()?.user ?? this.#user())?.name ?? '');

  readonly quickActions = [
    { icon: 'qr-code', label: 'Marcar en el cuartel' },
    { icon: 'phone', label: 'Llamar a la central' },
    { icon: 'droplet', label: 'Grifos cercanos' },
    { icon: 'clock', label: 'Mis horas' },
  ];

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

  quickAction(icon: string) {
    if (icon === 'qr-code') this.$checkInOpen.set(true);
    else this.comingSoon();
  }

  marked(result: CheckInResult) {
    this.$checkInOpen.set(false);
    this.store.reload();
    this.#toast.show(
      result.direction === 'IN' ? `Entrada ${clock(result.at)}. Quedas 0-9 en el cuartel.` : `Salida ${clock(result.at)}. Sigues 0-9, fuera del cuartel.`,
      'success',
    );
  }

  // TODO: estas pantallas todavía no existen.
  comingSoon() {
    this.#toast.show('Disponible pronto.', 'warning');
  }
}
