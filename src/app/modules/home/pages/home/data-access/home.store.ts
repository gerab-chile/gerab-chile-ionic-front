import { DestroyRef, inject, Injectable, signal } from '@angular/core';
import { DEMO_MEETING_NOTICE, DEMO_COMPANY, DEMO_INCIDENT } from './home-demo';
import { ActiveIncident, AvailabilityStatus, MeetingNotice, CompanyNow } from './home.models';

/** Estado del inicio. TODO: pedirlo al backend (hoy usa home-demo.ts). */
@Injectable()
export class HomeStore {
  readonly $incident = signal<ActiveIncident | null>(DEMO_INCIDENT);
  readonly $enRoute = signal(false);
  readonly $availability = signal<AvailabilityStatus>('ON_DUTY');
  readonly $reportedAt = signal(new Date());
  readonly $company = signal<CompanyNow>(DEMO_COMPANY);
  readonly $meetingNotice = signal<MeetingNotice | null>(DEMO_MEETING_NOTICE);
  /** Segundos desde el despacho (cronómetro de la tarjeta de emergencia). */
  readonly $elapsed = signal(0);

  constructor() {
    const tick = () => {
      const started = this.$incident()?.startedAt;
      this.$elapsed.set(started ? Math.floor((Date.now() - started.getTime()) / 1000) : 0);
    };
    tick();
    const timer = setInterval(tick, 1000);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  goingToIncident() {
    this.$enRoute.set(true);
  }

  reportAvailability(value: AvailabilityStatus) {
    this.$availability.set(value);
    this.$reportedAt.set(new Date());
  }
}
