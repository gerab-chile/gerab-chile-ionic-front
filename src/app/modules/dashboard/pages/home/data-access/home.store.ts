import { DestroyRef, inject, Injectable, signal } from '@angular/core';
import { DEMO_CITATION, DEMO_COMPANY, DEMO_EMERGENCY } from './home-demo';
import { ActiveEmergency, Availability, Citation, CompanyNow } from './home.models';

/** Estado del inicio. TODO: pedirlo al backend (hoy usa home-demo.ts). */
@Injectable()
export class HomeStore {
  readonly $emergency = signal<ActiveEmergency | null>(DEMO_EMERGENCY);
  readonly $enRoute = signal(false);
  readonly $availability = signal<Availability>('0-9');
  readonly $reportedAt = signal(new Date());
  readonly $company = signal<CompanyNow>(DEMO_COMPANY);
  readonly $citation = signal<Citation | null>(DEMO_CITATION);
  /** Segundos desde el despacho (cronómetro de la tarjeta de emergencia). */
  readonly $elapsed = signal(0);

  constructor() {
    const tick = () => {
      const started = this.$emergency()?.startedAt;
      this.$elapsed.set(started ? Math.floor((Date.now() - started.getTime()) / 1000) : 0);
    };
    tick();
    const timer = setInterval(tick, 1000);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  goingToEmergency() {
    this.$enRoute.set(true);
  }

  reportAvailability(value: Availability) {
    this.$availability.set(value);
    this.$reportedAt.set(new Date());
  }
}
