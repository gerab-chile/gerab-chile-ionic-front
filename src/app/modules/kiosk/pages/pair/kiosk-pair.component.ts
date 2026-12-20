import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { CommandDeviceStore } from 'src/app/modules/command/data-access/command-device.store';
import { readApiError } from 'src/app/core/utils';
import { catchError, EMPTY, filter, interval, startWith, switchMap } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { EnrollmentResult, KioskEnrollmentComponent } from 'src/app/shared/kiosk-enrollment';
import { ButtonComponent, HeadingComponent, IconComponent, NoticeComponent, TplSplitAuthComponent } from 'src/ui';
import { UnitDeviceStore } from '../../../unit/data-access/unit-device.store';
import { VehicleType } from '../../../unit/data-access/vehicle-tablet.models';
import { clock, KioskApi, KioskDeviceStore, KioskPairingRequest, KioskPairingStatus } from '../../data-access';

/**
 * Vincular el marcador a su cuartel (como `ingreso/tablet-01-vincular-tablet`): la tablet muestra un código y quien
 * administra el cuerpo lo escribe en Administración › Cuarteles. La tablet pregunta cada 2 s hasta quedar vinculada;
 * el token llega una sola vez y se guarda en el almacenamiento seguro.
 */
@Component({
  selector: 'app-kiosk-pair',
  imports: [TplSplitAuthComponent, HeadingComponent, ButtonComponent, IconComponent, NoticeComponent, KioskEnrollmentComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-tpl-split-auth brandText="Marcador del cuartel. Marca tu entrada y salida en segundos.">
      <div class="flex flex-col gap-1.5">
        <h1 app-heading level="alarm-title">Vincula este marcador</h1>
        <p class="text-body-lg text-muted-foreground">Solo se hace una vez. Después la tablet queda como marcador de su cuartel.</p>
      </div>

      @if ($enrolling()) {
        <app-kiosk-enrollment kind="STATION" (paired)="enrolled($event)" (cancel)="$enrolling.set(false)" />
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

        <p class="text-caption text-muted-foreground">¿Sin internet? Conecta la tablet a la red Wi-Fi del cuartel para continuar.</p>
        <button app-button type="button" variant="outline" size="lg" (click)="$enrolling.set(true)">
          <app-icon name="key-round" [size]="20" />
          Tengo el código del cuerpo
        </button>
      }
    </app-tpl-split-auth>
  `,
})
export class KioskPairComponent {
  readonly #api = inject(KioskApi);
  readonly #device = inject(KioskDeviceStore);
  readonly #unitDevice = inject(UnitDeviceStore);
  readonly #router = inject(Router);
  readonly #commandDevice = inject(CommandDeviceStore);
  readonly #destroyRef = inject(DestroyRef);

  protected readonly steps = [
    'En el computador de la central o de la administración, abre <b>Administración › Cuarteles</b>.',
    'Elige el cuartel, presiona <b>Vincular marcador</b> y escribe este código.',
    'La tablet queda como marcador de ese cuartel. Déjala fija junto a la entrada.',
  ];
  protected readonly $request = signal<KioskPairingRequest | null>(null);
  protected readonly $error = signal<string | null>(null);
  /** «Tengo el código del cuerpo»: el paso del código del cuerpo en vez del código de la tablet. */
  protected readonly $enrolling = signal(false);
  /** El backend lo dio por vencido antes (o no lo conoce): se pide otro. */
  protected readonly $expired = signal(false);
  readonly #now = signal(Date.now());
  protected readonly $remaining = computed(() => {
    const request = this.$request();
    return request && !this.$expired() ? Math.max(0, Math.floor((new Date(request.expiresAt).getTime() - this.#now()) / 1000)) : 0;
  });

  constructor() {
    const tick = setInterval(() => this.#now.set(Date.now()), 1000);
    this.#destroyRef.onDestroy(() => clearInterval(tick));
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
    const { kioskToken, name, station, tenantName, vehicle } = status;
    // El código se canjeó como tablet de mando (contrato 37): esta tablet pasa a serlo.
    if (status.status === 'PAIRED' && status.kind === 'COMMAND' && kioskToken && tenantName) {
      this.#commandDevice.save({ kioskToken, name: name ?? 'Tablet de mando', tenantName });
      return void this.#router.navigate(['/command'], { replaceUrl: true });
    }
    if (status.status !== 'PAIRED' || !kioskToken || !station || !tenantName) return;
    // El código se canjeó para un carro (contrato 10): esta tablet pasa a ser la del carro.
    if (status.kind === 'VEHICLE' && vehicle) {
      this.#unitDevice.save({ kioskToken, vehicle: { ...vehicle, type: vehicle.type as VehicleType }, station, tenantName, pairedAt: new Date().toISOString() });
      return void this.#router.navigate(['/unit/check'], { replaceUrl: true });
    }
    this.#device.save({ kioskToken, station, tenantName });
    this.#router.navigate(['/kiosk'], { replaceUrl: true });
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
            : 'No hay conexión. Revisa el Wi-Fi del cuartel y vuelve a intentarlo.',
        );
      },
    });
  }

  protected countdown(seconds: number): string {
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  }
}
