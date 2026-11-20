import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, input, signal, untracked } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { finalize } from 'rxjs';
import { AlarmToneService, DEFAULT_TONES } from 'src/app/core/services/alarm-tone';
import { readApiError } from 'src/app/core/utils';
import { ButtonComponent, DrillBannerComponent, HeadingComponent, IconComponent, ToastService, TplFullscreenAlertComponent } from 'src/ui';
import { missingPersonName, missingPersonSummary } from 'src/app/shared/missing-persons';
import { AlertResponse, alertView, dispatchText, distanceText, factsText, FirefighterAlertApi, GeoPoint, RESPONSE_LABELS, sinceText } from '../../data-access';

/**
 * Alarma a pantalla completa (T-040 · docs/diseno/pantallas/celular/*-02-alarma-voy-en-camino.jpg · contrato 08).
 * Clave enorme, dirección, carros, mi cuartel con su distancia (GPS del teléfono, si lo permite) y tres respuestas de
 * un toque. Al abrirla confirma que la alarma llegó. Suena el tono que manda el backend (T-041 · contrato 13: según la clave o la prioridad)
 * hasta responder o silenciar; el preaviso, una campana una sola vez. Con el teléfono bloqueado, el sonido es el de la
 * notificación nativa (push de Firebase, T-038).
 */
@Component({
  selector: 'app-alarm',
  imports: [DrillBannerComponent, TplFullscreenAlertComponent, ButtonComponent, HeadingComponent, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './alarm.component.html',
})
export class AlarmComponent {
  readonly #api = inject(FirefighterAlertApi);
  readonly #router = inject(Router);
  readonly #toast = inject(ToastService);
  readonly tones = inject(AlarmToneService);

  /** Parámetro de la ruta `/alerts/:alertId`. */
  readonly alertId = input.required<string>();
  readonly alert = rxResource({ params: () => this.alertId(), stream: ({ params }) => this.#api.alert(params) });
  readonly $alert = computed(() => (this.alert.hasValue() ? this.alert.value() : null));
  /** Lo que se muestra, venga de la emergencia o del preaviso. */
  readonly $view = computed(() => {
    const alert = this.$alert();
    return alert ? alertView(alert) : null;
  });
  readonly $now = signal(new Date());
  readonly $muted = signal(false);
  readonly $sending = signal<AlertResponse | null>(null);
  readonly $position = signal<GeoPoint | null>(null);
  readonly responseLabels = RESPONSE_LABELS;
  protected readonly personName = missingPersonName;
  protected readonly personSummary = missingPersonSummary;

  readonly $since = computed(() => (this.alert.hasValue() ? sinceText(this.alert.value().sentAt, this.$now()) : ''));
  readonly $dispatch = computed(() => (this.alert.hasValue() ? dispatchText(this.alert.value()) : ''));
  readonly $facts = computed(() => factsText(this.$view()?.facts ?? []));
  /** «a 1,8 km» de mi cuartel; sin GPS no se muestra la distancia. */
  readonly $stationDistance = computed(() => {
    const station = this.alert.hasValue() ? this.alert.value().station : null;
    const here = this.$position();
    return station?.location && here ? `a ${distanceText(here, station.location)}` : null;
  });

  #confirmed = false;
  #preChimed = false;
  // Un id por respuesta: si la red falla y se reintenta, el backend no duplica.
  #ids = new Map<AlertResponse, string>();

  constructor() {
    const clock = setInterval(() => this.$now.set(new Date()), 1000);
    inject(DestroyRef).onDestroy(() => clearInterval(clock));
    navigator.geolocation?.getCurrentPosition(
      ({ coords }) => this.$position.set({ lat: coords.latitude, lng: coords.longitude }),
      () => undefined,
      { timeout: 8000, maximumAge: 60_000 },
    );
    // El tono: suena hasta que respondo o silencio.
    effect(() => {
      const alert = this.$alert();
      const muted = this.$muted();
      untracked(() => {
        // 0-8 (`silent`): la alarma llega, pero no suena.
        if (!alert || muted || alert.myResponse || alert.silent) return this.tones.stop();
        if (alert.kind === 'PRE_ALERT') {
          if (!this.#preChimed) void this.tones.play('CHIME', { repeat: false });
          this.#preChimed = true;
          return;
        }
        // El tono ya resuelto por el backend (clave con herencia → prioridad del cuerpo → por defecto · contrato 13).
        const tone = alert.alarmTone ?? DEFAULT_TONES[alert.incident?.priority ?? 'MEDIUM'];
        if (this.tones.$playing() !== tone) void this.tones.play(tone);
      });
    });
    inject(DestroyRef).onDestroy(() => this.tones.stop());
    // Abrir la alarma también confirma que llegó (corta el SMS de respaldo). Solo una vez por alarma.
    effect(() => {
      const alert = this.$alert();
      if (!alert?.receiptToken || this.#confirmed) return;
      this.#confirmed = true;
      this.#api.confirmReceipt(alert).subscribe({ error: () => undefined });
    });
  }

  respond(response: AlertResponse) {
    if (this.$sending()) return;
    let id = this.#ids.get(response);
    if (!id) {
      id = crypto.randomUUID();
      this.#ids.set(response, id);
    }
    this.$sending.set(response);
    this.tones.stop();
    this.#api
      .respond(this.alertId(), id, response)
      .pipe(finalize(() => this.$sending.set(null)))
      .subscribe({
        next: () => {
          this.#ids.delete(response);
          if (response === 'NOT_AVAILABLE') {
            this.#toast.show('Avisamos a tu compañía que no puedes asistir.', 'success');
            this.#router.navigateByUrl('/home', { replaceUrl: true });
          } else {
            this.#router.navigate(['/alerts', this.alertId(), 'en-route'], { replaceUrl: true });
          }
        },
        error: (error) => {
          const code = readApiError(error).code;
          if (code === 'INCIDENT_CLOSED') this.#toast.show('La emergencia ya terminó.', 'warning');
          else if (code === 'DIRECT_TO_SCENE_NOT_ALLOWED') this.#toast.show('Tu cuerpo no permite ir directo al lugar.', 'warning');
          else this.#toast.show('No se pudo enviar tu respuesta. Vuelve a intentarlo.', 'error');
        },
      });
  }

  close() {
    this.#router.navigateByUrl('/home', { replaceUrl: true });
  }
}
