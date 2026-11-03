import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { WhoamiService } from 'src/app/core/services/whoami';
import { AuthService } from 'src/app/modules/auth/pages/data-access';
import { QuickActionComponent, ToastService } from 'src/ui';
import { AvailabilityStatus, HomeStore } from './data-access';
import {
  AvailabilityCardComponent,
  MeetingNoticeCardComponent,
  CompanyCardComponent,
  IncidentCardComponent,
  IncidentStatusCardComponent,
  HomeHeaderComponent,
} from './ui';

/** 3. Inicio del voluntario (docs/diseno/pantallas/celular/*-03-inicio.jpg). */
@Component({
  selector: 'app-home',
  templateUrl: './home.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [HomeStore],
  imports: [
    HomeHeaderComponent,
    IncidentCardComponent,
    IncidentStatusCardComponent,
    AvailabilityCardComponent,
    QuickActionComponent,
    CompanyCardComponent,
    MeetingNoticeCardComponent,
  ],
  host: { class: 'grid items-start gap-3.5 @2xl:grid-cols-2 @6xl:grid-cols-3' },
})
export class HomeComponent {
  readonly #toast = inject(ToastService);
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

  goingToIncident() {
    this.store.goingToIncident();
    this.#toast.show('Avisamos a la central que vas en camino.', 'success');
  }

  reportAvailability(value: AvailabilityStatus) {
    this.store.reportAvailability(value);
    this.#toast.show(value === 'ON_DUTY' ? 'Reportaste 0-9: disponible.' : 'Reportaste 0-8: no disponible.', 'success');
  }

  // TODO: estas pantallas todavía no existen.
  comingSoon() {
    this.#toast.show('Disponible pronto.', 'warning');
  }
}
