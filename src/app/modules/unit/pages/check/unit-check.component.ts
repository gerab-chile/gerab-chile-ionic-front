import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { ButtonComponent, CheckRowComponent, CheckRowState, HeadingComponent, IconComponent, NoticeComponent, SectionLabelComponent, TplTabletUnitComponent, UnitHeaderComponent, SKELETONS} from 'src/ui';
import { clockTime, DeviceCheckKey, DEVICE_CHECKS, KioskState, thousands, UnitDeviceStore, UnitNativeDevice, UnitStore, VEHICLE_TYPE_LABELS, VehicleTabletApi } from '../../data-access';

interface Check { state: CheckRowState; detail: string; manual?: boolean }

/**
 * Revisión antes de dejarla en el carro (`ingreso/tablet-02-revision-del-equipo`). La tablet revisa lo que puede sola
 * (GPS, internet, almacenamiento sin conexión, pantalla encendida, cargador) y pide confirmar lo que no ve desde el
 * navegador (sonido, modo kiosko). Se puede terminar con algo pendiente: queda en `lastDeviceCheck` para material mayor.
 */
@Component({
  selector: 'app-unit-check',
  imports: [...SKELETONS, ButtonComponent, CheckRowComponent, HeadingComponent, IconComponent, NoticeComponent, SectionLabelComponent, TplTabletUnitComponent, UnitHeaderComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let pairing = $pairing();
    <app-tpl-tablet-unit>
      <app-unit-header
        tplHeader
        [tenantName]="pairing?.tenantName ?? ''"
        [code]="pairing?.vehicle?.code ?? ''"
        [title]="$title()"
        [detail]="'Vinculada · ' + $pairedAt()"
        status="Vinculada"
        statusVariant="success" />

      <div class="grid gap-5 lg:grid-cols-[1fr_24rem]">
        <section class="flex flex-col gap-4" aria-labelledby="check-title">
          <div class="flex flex-wrap items-baseline justify-between gap-2">
            <h1 app-heading level="alarm-title" id="check-title">Revisión antes de dejarla en el carro</h1>
            <p class="text-body-lg text-muted-foreground" role="status">{{ $readyCount() }} de {{ checks.length }} listos</p>
          </div>
          <div class="grid gap-3 md:grid-cols-2">
            @for (check of checks; track check.key) {
              @let result = $results()[check.key];
              <app-check-row [icon]="check.icon" [title]="check.title" [detail]="result.detail" [state]="result.state" [class]="check.key === 'CHARGER' ? 'md:col-span-2' : ''">
                @if (check.key === 'SOUND') {
                  <button app-button type="button" variant="tonal" (click)="testSound()">Probar</button>
                } @else if (check.key === 'KIOSK_MODE' && $kioskNative() && result.state !== 'ok') {
                  <button app-button type="button" variant="tonal" [loading]="$locking()" (click)="lockKiosk()">Activar</button>
                } @else if (result.manual && result.state !== 'ok') {
                  <button app-button type="button" variant="tonal" (click)="confirm(check.key)">Listo</button>
                }
              </app-check-row>
            }
          </div>
        </section>

        <aside class="flex flex-col gap-4">
          <section class="bg-card border-border rounded-card flex flex-col gap-2 border p-5">
            <app-section-label>Lo que verá la tripulación</app-section-label>
            <p class="text-body-lg">
              Mientras {{ pairing?.vehicle?.code }} esté en el cuartel, la tablet muestra su estado y pide quién conduce. Al llegar una alarma, cambia sola a la
              pantalla de alarma.
            </p>
          </section>
          <section class="bg-card border-border rounded-card flex flex-col gap-2 border p-5">
            <app-section-label>Datos del carro</app-section-label>
            @if ($vehicle(); as vehicle) {
              <dl class="text-body-lg flex flex-col gap-2">
                <div class="flex justify-between gap-3"><dt class="text-muted-foreground">Cuartel</dt><dd class="text-right">{{ vehicle.station.name }}</dd></div>
                <div class="flex justify-between gap-3"><dt class="text-muted-foreground">Maquinistas habilitados</dt><dd class="font-mono">{{ vehicle.qualifiedDrivers }}</dd></div>
                <div class="flex justify-between gap-3">
                  <dt class="text-muted-foreground">Último kilometraje</dt>
                  <dd class="font-mono">{{ vehicle.odometerKm === null ? 'Sin dato' : thousands(vehicle.odometerKm) }}</dd>
                </div>
                <div class="flex justify-between gap-3">
                  <dt class="text-muted-foreground">Estanque de agua</dt>
                  <dd class="font-mono">{{ vehicle.waterTankLiters === null ? 'Sin dato' : thousands(vehicle.waterTankLiters) + ' L' }}</dd>
                </div>
              </dl>
            } @else if ($loadError()) {
              <p class="text-body text-muted-foreground">No hay conexión. Los datos del carro aparecen al recuperarla.</p>
            } @else {
              <app-list-skeleton [rows]="4" label="Cargando los datos del carro…" />
            }
          </section>
          <span class="grow"></span>
          @if ($error()) {
            <app-notice variant="critical">{{ $error() }}</app-notice>
          }
          <button app-button type="button" size="xl" full class="normal-case!" [loading]="$saving()" (click)="finish()">
            <app-icon name="check" [size]="24" [strokeWidth]="2.6" />
            Terminar y dejar lista
          </button>
          @if ($pendingTitles()) {
            <p class="text-caption text-muted-foreground text-center">Pendiente: {{ $pendingTitles() }}. Puedes terminar igual; quedará como pendiente en material mayor.</p>
          }
        </aside>
      </div>
    </app-tpl-tablet-unit>
  `,
})
export class UnitCheckComponent {
  readonly #api = inject(VehicleTabletApi);
  readonly #device = inject(UnitDeviceStore);
  readonly #store = inject(UnitStore);
  readonly #router = inject(Router);
  readonly #native = inject(UnitNativeDevice);

  protected readonly checks = DEVICE_CHECKS;
  protected readonly thousands = thousands;
  protected readonly $pairing = this.#device.$pairing;
  protected readonly $vehicle = computed(() => this.#store.$state()?.vehicle ?? null);
  protected readonly $loadError = this.#store.$loadError;
  protected readonly $title = computed(() => {
    const vehicle = this.$pairing()?.vehicle;
    return vehicle ? `${VEHICLE_TYPE_LABELS[vehicle.type]}${vehicle.companyNumber ? ` · ${vehicle.companyNumber}ª Compañía` : ''}` : '';
  });
  protected readonly $pairedAt = computed(() => {
    const at = this.$pairing()?.pairedAt;
    return at ? `${new Date(at).toLocaleDateString('es-CL', { day: '2-digit', month: '2-digit' })} ${clockTime(at)}` : '';
  });
  protected readonly $results = signal<Record<DeviceCheckKey, Check>>({
    GPS: { state: 'checking', detail: 'Buscando la ubicación…' },
    INTERNET: { state: 'checking', detail: 'Revisando…' },
    OFFLINE: { state: 'checking', detail: 'Revisando…' },
    SOUND: { state: 'pending', detail: 'Toca «Probar» y confirma que se escucha fuerte.', manual: true },
    SCREEN: { state: 'checking', detail: 'Revisando…' },
    KIOSK_MODE: { state: 'pending', detail: 'Fija la pantalla en GERAB (fijación de Android o la administración del equipo).', manual: true },
    CHARGER: { state: 'checking', detail: 'Revisando…' },
  });
  protected readonly $readyCount = computed(() => Object.values(this.$results()).filter((result) => result.state === 'ok').length);
  protected readonly $pendingTitles = computed(() =>
    this.checks
      .filter((check) => this.$results()[check.key].state !== 'ok')
      .map((check) => check.title.toLowerCase())
      .join(', ')
      .replace(/, ([^,]*)$/, ' y $1'),
  );
  /** En la app nativa el kiosko se activa desde aquí (Lock Task); en el navegador es un paso manual. */
  protected readonly $kioskNative = signal(false);
  protected readonly $locking = signal(false);
  protected readonly $saving = signal(false);
  protected readonly $error = signal<string | null>(null);

  constructor() {
    void this.#run();
  }

  protected confirm(key: DeviceCheckKey) {
    this.#set(key, { state: 'ok', detail: key === 'KIOSK_MODE' ? 'Solo se puede usar GERAB' : 'Confirmado', manual: true });
  }

  protected async lockKiosk() {
    this.$locking.set(true);
    this.#setKiosk(await this.#native.lockKiosk());
    this.$locking.set(false);
  }

  /** Un tono de alarma corto con Web Audio; quien revisa confirma que se escuchó. */
  protected testSound() {
    try {
      const audio = new AudioContext();
      const tone = audio.createOscillator();
      const gain = audio.createGain();
      tone.type = 'square';
      tone.frequency.setValueAtTime(880, audio.currentTime);
      tone.frequency.setValueAtTime(660, audio.currentTime + 0.4);
      gain.gain.setValueAtTime(0.4, audio.currentTime);
      tone.connect(gain).connect(audio.destination);
      tone.start();
      tone.stop(audio.currentTime + 0.8);
      tone.onended = () => void audio.close();
      this.#set('SOUND', { state: 'ok', detail: `Prueba de las ${clockTime(new Date().toISOString())} · deja el volumen al máximo`, manual: true });
    } catch {
      this.#set('SOUND', { state: 'pending', detail: 'Este equipo no pudo reproducir el sonido.', manual: true });
    }
  }

  protected finish() {
    this.$saving.set(true);
    this.$error.set(null);
    const checkedAt = new Date().toISOString();
    const items = this.checks.map(({ key }) => ({ key, ok: this.$results()[key].state === 'ok', detail: this.$results()[key].detail }));
    this.#api.saveDeviceCheck(crypto.randomUUID(), checkedAt, items).subscribe({
      next: () => {
        this.#device.markChecked(checkedAt);
        void this.#router.navigate(['/unit'], { replaceUrl: true });
      },
      error: () => {
        this.$saving.set(false);
        this.$error.set('No hay conexión. La revisión no se pudo guardar; vuelve a intentarlo.');
      },
    });
  }

  async #run() {
    const connection = await this.#native.connection();
    this.#set(
      'INTERNET',
      connection.connected
        ? { state: 'ok', detail: connection.type ? `Conectada · ${connection.type}` : 'Conectada' }
        : { state: 'pending', detail: 'Sin internet. Conecta un chip con datos o el Wi-Fi del carro.' },
    );
    this.#set('OFFLINE', 'indexedDB' in window ? { state: 'ok', detail: 'Guarda hasta 72 horas de bitácora' } : { state: 'pending', detail: 'Este equipo no puede guardar sin conexión.' });

    const position = await this.#native.currentPosition();
    this.#set('GPS', position ? { state: 'ok', detail: `Precisión de ${Math.round(position.accuracy)} metros` } : { state: 'pending', detail: 'Activa la ubicación y permite que GERAB la use.' });

    this.#set(
      'SCREEN',
      (await this.#native.keepAwake())
        ? { state: 'ok', detail: 'No se apaga mientras GERAB esté abierta' }
        : { state: 'pending', detail: 'Deja la pantalla siempre encendida en los ajustes del equipo.', manual: true },
    );

    const battery = await this.#native.battery();
    this.#set(
      'CHARGER',
      !battery
        ? { state: 'pending', detail: 'Conecta la tablet al 12 V del carro y confirma.', manual: true }
        : battery.charging
          ? { state: 'ok', detail: `Conectada al cargador · ${battery.level} %` }
          : { state: 'pending', detail: `Conecta la tablet al 12 V del carro. Ahora está a batería (${battery.level} %).`, manual: true },
    );

    const kiosk = await this.#native.kiosk();
    this.$kioskNative.set(kiosk.supported);
    if (kiosk.supported) this.#setKiosk(kiosk);
  }

  #setKiosk(kiosk: KioskState) {
    if (kiosk.locked) {
      this.#set('KIOSK_MODE', { state: 'ok', detail: kiosk.deviceOwner ? 'Solo se puede usar GERAB · tablet provista' : 'Pantalla fijada en GERAB' });
    } else {
      this.#set('KIOSK_MODE', {
        state: 'pending',
        detail: kiosk.deviceOwner ? 'Toca «Activar» para dejar solo GERAB.' : 'Toca «Activar» y confirma la fijación de pantalla de Android.',
      });
    }
  }

  #set(key: DeviceCheckKey, check: Check) {
    this.$results.update((results) => ({ ...results, [key]: check }));
  }
}
