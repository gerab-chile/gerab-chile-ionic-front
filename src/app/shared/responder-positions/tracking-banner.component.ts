import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { ButtonComponent, IconComponent, ToastService } from 'src/ui';
import { clockText, outsideText } from './responder-positions';
import { ResponderSafetyService } from './responder-safety.service';
import { SosButtonComponent } from './sos-button.component';
import { ResponderTrackingService } from './responder-tracking.service';

/**
 * «Compartiendo tu ubicación con el mando · N° 245» (contrato 57): se ve mientras hay una sesión de ubicación, con
 * «Pausar 15 min» (el mando lo ve «en pausa») o «Seguir compartiendo». Sin el permiso «Siempre» lo dice y lleva a los
 * ajustes del teléfono. Sin sesión no se muestra. Con «Voy al cuartel» (contrato 66) dice que la central ve solo la
 * hora de llegada.
 *
 * Contrato 58: el botón «SOS» (mantener 3 s) cuando el cuerpo lo tiene encendido, «Saliste del Sector A» y el aviso de
 * un MAYDAY sobre él (la ubicación va cada 5 s y no se puede pausar).
 */
@Component({
  selector: 'app-tracking-banner',
  imports: [ButtonComponent, IconComponent, SosButtonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    @if (tracking.$session(); as session) {
      <section class="bg-info-muted border-info rounded-card flex flex-wrap items-center gap-3 border-l-4 px-4 py-3 @2xl:col-span-full" role="status" aria-live="polite">
        <app-icon [name]="tracking.$paused() ? 'pause' : 'map-pin'" [size]="22" class="text-info shrink-0" />
        <div class="flex min-w-0 grow flex-col">
          <span class="text-body font-bold">{{ title() }}</span>
          <span class="text-caption text-muted-foreground">{{ detail() }}</span>
        </div>
        @if (tracking.$permission() === 'DENIED') {
          <span class="text-caption text-warning flex items-center gap-1 font-bold"><app-icon name="triangle-alert" [size]="16" />Sin permiso: actívalo en los ajustes del teléfono («Siempre»).</span>
        } @else if (tracking.$paused()) {
          <button app-button type="button" variant="tonal" [loading]="$busy()" (click)="resume()"><app-icon name="play" [size]="18" />Seguir compartiendo</button>
        } @else if (session.reason !== 'TEST' && session.reason !== 'FIRST_RESPONDER' && !tracking.$fast()) {
          <button app-button type="button" variant="text" [loading]="$busy()" (click)="pause()"><app-icon name="pause" [size]="18" />Pausar 15 min</button>
        }
        @if (safety.$sosEnabled()) {
          <app-sos-button />
        }
        @if (safety.$leftSector(); as left) {
          <span class="text-body text-warning flex basis-full items-center gap-1.5 font-bold" role="alert">
            <app-icon name="log-out" [size]="18" />Saliste del {{ left.sectorName }}{{ left.distanceM ? ' · ' + outside(left) : '' }}. Vuelve o avisa por radio.
          </span>
        }
        @if (tracking.$fast()) {
          <span class="text-body text-accent flex basis-full items-center gap-1.5 font-bold" role="status">
            <app-icon name="siren" [size]="18" />MAYDAY sobre ti: tu ubicación va cada 5 s. Usa la radio.
          </span>
        }
      </section>
    }
  `,
})
export class TrackingBannerComponent {
  protected readonly tracking = inject(ResponderTrackingService);
  protected readonly safety = inject(ResponderSafetyService);
  protected readonly outside = outsideText;
  readonly #toast = inject(ToastService);
  protected readonly $busy = signal(false);

  protected readonly title = computed(() => {
    const session = this.tracking.$session();
    if (!session) return '';
    if (session.reason === 'TEST') return 'Prueba de ubicación en curso';
    // Contrato 66: solo para la hora de llegada al cuartel; nadie la ve en un mapa.
    if (session.reason === 'GOING_TO_STATION') return this.tracking.$paused() ? 'Ubicación en pausa' : 'Compartiendo tu ubicación hasta llegar al cuartel';
    const incident = session.incidentNumber ? `${session.isDrill ? 'S-' : 'N° '}${session.incidentNumber}` : 'la emergencia';
    return this.tracking.$paused() ? `Ubicación en pausa · ${incident}` : `Compartiendo tu ubicación con el mando · ${incident}`;
  });

  protected readonly detail = computed(() => {
    const session = this.tracking.$session();
    if (!session) return '';
    if (this.tracking.$paused()) return `Vuelve sola a las ${clockText(session.pausedUntil)}. El mando te ve «en pausa».`;
    const pending = this.tracking.$pending();
    const web = !Capacitor.isNativePlatform() ? ' Con la app cerrada no se registra.' : '';
    if (session.reason === 'GOING_TO_STATION') return `La central ve solo tu hora de llegada. Como máximo hasta las ${clockText(session.until)}.${web}`;
    return `${session.reason === 'TEST' ? 'Hasta' : 'Como máximo hasta'} las ${clockText(session.until)}.${pending > 1 ? ` ${pending} posiciones esperan señal.` : ''}${web}`;
  });

  protected async pause() {
    await this.#run(() => this.tracking.pause(), 'En pausa por 15 minutos.');
  }

  protected async resume() {
    await this.#run(() => this.tracking.resume(), 'Compartiendo otra vez.');
  }

  async #run(call: () => Promise<void>, done: string) {
    this.$busy.set(true);
    try {
      await call();
      this.#toast.show(done, 'success');
    } catch (error) {
      const code = (error as { error?: { code?: string } })?.error?.code;
      this.#toast.show(code === 'MAYDAY_ACTIVE' ? 'Hay un MAYDAY activo sobre ti: la ubicación no se puede pausar.' : 'No se pudo cambiar. Intenta de nuevo.', 'error');
    } finally {
      this.$busy.set(false);
    }
  }
}
