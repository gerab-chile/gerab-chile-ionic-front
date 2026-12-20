import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { catchError, EMPTY, filter, interval, startWith, switchMap } from 'rxjs';
import { readApiError } from 'src/app/core/utils';
import { clock, KioskApi, KioskDeviceStore, KioskPairingRequest, KioskPairingStatus } from 'src/app/modules/kiosk/data-access';
import { UnitDeviceStore } from 'src/app/modules/unit/data-access/unit-device.store';
import { VehicleType } from 'src/app/modules/unit/data-access/vehicle-tablet.models';
import { EnrollmentResult, KioskEnrollmentComponent } from 'src/app/shared/kiosk-enrollment';
import { ButtonComponent, HeadingComponent, IconComponent, NoticeComponent, TplSplitAuthComponent } from 'src/ui';
import { CommandDeviceStore } from '../../data-access';

/**
 * Vincular la tablet de mando (contrato 37), como el marcador: muestra un código y quien administra el cuerpo lo
 * escribe en Administración › Cuarteles › «Tablets de mando». Pregunta cada 2 s hasta quedar vinculada; el token llega
 * una sola vez. Si el código se canjeó como marcador o tablet de carro, la tablet pasa a esa pantalla.
 */
@Component({
  selector: 'app-command-pair',
  imports: [TplSplitAuthComponent, HeadingComponent, ButtonComponent, IconComponent, NoticeComponent, KioskEnrollmentComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-tpl-split-auth brandText="Tablet de mando. El tablero, el personal y el mapa de la emergencia en grande.">
      <div class="flex flex-col gap-1.5">
        <h1 app-heading level="alarm-title">Vincula esta tablet de mando</h1>
        <p class="text-body-lg text-muted-foreground">Solo se hace una vez. Después cada oficial entra con su nombre y su PIN.</p>
      </div>

      @if ($enrolling()) {
        <app-kiosk-enrollment kind="COMMAND" (paired)="enrolled($event)" (cancel)="$enrolling.set(false)" />
      } @else {
        @if ($request(); as request) {
          <div class="bg-card border-border rounded-card flex flex-col items-center gap-1 border px-5 py-6">
            <span class="font-mono text-alarm-title tracking-widest" aria-label="Código de vinculación">{{ request.code }}</span>
            <span class="text-caption text-muted-foreground flex items-center gap-1.5">
              <app-icon name="clock" [size]="14" />
              {{ $remaining() > 0 ? 'Vence en ' + countdown($remaining()) : 'Venció' }}
            </span>
          </div>
        }

        <ol class="flex flex-col gap-3">
          @for (step of steps; track $index) {
            <li class="text-body-lg flex gap-3">
              <span class="border-border font-display text-card-title flex size-10 shrink-0 items-center justify-center rounded-full border font-bold">{{ $index + 1 }}</span>
              <span class="pt-1.5" [innerHTML]="step"></span>
            </li>
          }
        </ol>

        @if ($remaining() > 0) {
          <app-notice variant="warning">Esperando la vinculación…</app-notice>
        } @else if ($request()) {
          <app-notice variant="critical">El código venció. Pide uno nuevo.</app-notice>
          <button app-button type="button" variant="tonal" (click)="newCode()">Pedir otro código</button>
        } @else if ($error()) {
          <app-notice variant="critical">{{ $error() }}</app-notice>
          <button app-button type="button" variant="tonal" (click)="newCode()">Reintentar</button>
        }
        <button app-button type="button" variant="outline" size="lg" (click)="$enrolling.set(true)">
          <app-icon name="key-round" [size]="20" />
          Tengo el código del cuerpo
        </button>
      }
    </app-tpl-split-auth>
  `,
})
export class CommandPairComponent {
  readonly #api = inject(KioskApi);
  readonly #device = inject(CommandDeviceStore);
  readonly #kioskDevice = inject(KioskDeviceStore);
  readonly #unitDevice = inject(UnitDeviceStore);
  readonly #router = inject(Router);

  protected readonly steps = [
    'En el computador de la central o de la administración, abre <b>Administración › Cuarteles</b>.',
    'En <b>Tablets de mando</b>, presiona <b>Vincular tablet de mando</b> y escribe este código.',
    'La tablet queda lista. Llévala al lugar: el oficial entra con su nombre y su PIN.',
  ];
  protected readonly $request = signal<KioskPairingRequest | null>(null);
  protected readonly $error = signal<string | null>(null);
  /** «Tengo el código del cuerpo»: el paso del código del cuerpo en vez del código de la tablet. */
  protected readonly $enrolling = signal(false);
  protected readonly $expired = signal(false);
  readonly #now = signal(Date.now());
  protected readonly $remaining = computed(() => {
    const request = this.$request();
    return request && !this.$expired() ? Math.max(0, Math.floor((new Date(request.expiresAt).getTime() - this.#now()) / 1000)) : 0;
  });

  constructor() {
    const tick = setInterval(() => this.#now.set(Date.now()), 1000);
    inject(DestroyRef).onDestroy(() => clearInterval(tick));
    this.newCode();
    interval(2000)
      .pipe(
        startWith(0),
        filter(() => !!this.$request() && this.$remaining() > 0),
        switchMap(() => this.#api.pairingStatus(this.$request()!.id).pipe(catchError(() => EMPTY))),
        takeUntilDestroyed(),
      )
      .subscribe((status) => this.#applyStatus(status));
  }

  /** «Tengo el código del cuerpo» (contrato 67 § 3): la respuesta es la misma de `GET /kiosk-pairings/:id` con PAIRED. */
  protected enrolled(result: EnrollmentResult) {
    this.#applyStatus({ ...result, status: 'PAIRED' });
  }

  /** Guarda el vínculo según lo que se canjeó y pasa a esa pantalla. */
  #applyStatus(status: KioskPairingStatus) {
    if (status.status === 'EXPIRED') return this.$expired.set(true);
    const { kioskToken, station, tenantName, vehicle, name } = status;
    if (status.status !== 'PAIRED' || !kioskToken || !tenantName) return;
    if (status.kind === 'COMMAND') {
      this.#device.save({ kioskToken, name: name ?? 'Tablet de mando', tenantName });
      return void this.#router.navigate(['/command'], { replaceUrl: true });
    }
    if (!station) return;
    if (status.kind === 'VEHICLE' && vehicle) {
      this.#unitDevice.save({ kioskToken, vehicle: { ...vehicle, type: vehicle.type as VehicleType }, station, tenantName, pairedAt: new Date().toISOString() });
      return void this.#router.navigate(['/unit/check'], { replaceUrl: true });
    }
    this.#kioskDevice.save({ kioskToken, station, tenantName });
    void this.#router.navigate(['/kiosk'], { replaceUrl: true });
  }

  protected newCode() {
    this.$error.set(null);
    this.$expired.set(false);
    this.#api.requestPairing(navigator.userAgent.slice(0, 60)).subscribe({
      next: (request) => this.$request.set(request),
      error: (error) => {
        this.$request.set(null);
        const { code, details } = readApiError(error);
        const retryAfter = typeof details['retryAfter'] === 'string' ? clock(details['retryAfter']) : null;
        this.$error.set(
          code === 'TOO_MANY_ATTEMPTS'
            ? `Se pidieron demasiados códigos. Vuelve a intentarlo ${retryAfter ? `a las ${retryAfter}` : 'en unos minutos'}.`
            : 'No hay conexión. Conecta la tablet a internet y vuelve a intentarlo.',
        );
      },
    });
  }

  protected countdown(seconds: number): string {
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  }
}
