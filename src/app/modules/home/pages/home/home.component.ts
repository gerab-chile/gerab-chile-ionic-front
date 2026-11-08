import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { finalize } from 'rxjs';
import { WhoamiService } from 'src/app/core/services/whoami';
import { AuthService } from 'src/app/modules/auth/pages/data-access';
import { AvailabilityStatus } from 'src/app/modules/alerts/data-access';
import { NoticeComponent, QuickActionComponent, ToastService } from 'src/ui';
import { HomeStore } from './data-access';
import {
  AvailabilityCardComponent,
  AvailabilityReport,
  AvailabilitySheetComponent,
  CompanyCardComponent,
  HomeHeaderComponent,
  IncidentCardComponent,
  IncidentStatusCardComponent,
  MeetingNoticeCardComponent,
  PreAlertCardComponent,
} from './ui';

/**
 * 3. Inicio del voluntario (docs/diseno/pantallas/celular/*-03-inicio.jpg). La emergencia en curso, el preaviso y la
 * disponibilidad salen del contrato 08 (hoy simulado); «Ver» abre la alarma o, si ya respondí, «En camino».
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
    QuickActionComponent,
    NoticeComponent,
    CompanyCardComponent,
    MeetingNoticeCardComponent,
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
          this.store.$availability.set(availability);
          this.$sheetOpen.set(false);
          const until = availability.validUntil ? new Date(availability.validUntil).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', hour12: false }) : availability.shiftChangeTime;
          this.#toast.show(`Reportaste ${report.status === 'ON_DUTY' ? '0-9' : '0-8'} hasta las ${until}.`, 'success');
        },
        error: () => this.#toast.show('No se pudo reportar tu disponibilidad. Vuelve a intentarlo.', 'error'),
      });
  }

  // TODO: estas pantallas todavía no existen.
  comingSoon() {
    this.#toast.show('Disponible pronto.', 'warning');
  }
}
