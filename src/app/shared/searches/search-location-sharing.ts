import { inject, Injectable, signal } from '@angular/core';
import { Geolocation } from '@capacitor/geolocation';
import { SearchFieldOutbox } from './search-field.outbox';

const EVERY_MS = 2 * 60_000;

/**
 * La posición del jefe de equipo para el puesto (contrato 25): una cada 2 minutos, solo mientras `me.sharingLocation`
 * de su búsqueda es true (jefe y en terreno), y solo con la app abierta. Pasa por la cola sin señal.
 */
@Injectable({ providedIn: 'root' })
export class SearchLocationSharing {
  readonly #outbox = inject(SearchFieldOutbox);
  /** La búsqueda cuya posición se comparte, o null. */
  readonly $incidentId = signal<string | null>(null);
  #timer: ReturnType<typeof setInterval> | null = null;

  /** Con lo que dice el backend: empieza, sigue o para. */
  sync(incidentId: string, sharing: boolean) {
    if (!sharing) {
      if (this.$incidentId() === incidentId) this.stop();
      return;
    }
    if (this.$incidentId() === incidentId && this.#timer) return;
    this.stop();
    this.$incidentId.set(incidentId);
    void this.#send(incidentId);
    this.#timer = setInterval(() => void this.#send(incidentId), EVERY_MS);
  }

  stop() {
    if (this.#timer) clearInterval(this.#timer);
    this.#timer = null;
    this.$incidentId.set(null);
  }

  async #send(incidentId: string) {
    try {
      const { coords } = await Geolocation.getCurrentPosition({ enableHighAccuracy: true, timeout: 20_000, maximumAge: 30_000 });
      this.#outbox.position(incidentId, { id: crypto.randomUUID(), at: new Date().toISOString(), lat: coords.latitude, lng: coords.longitude, accuracyM: coords.accuracy ? Math.round(coords.accuracy) : null });
    } catch {
      // Sin GPS esta vez: se intenta en la próxima.
    }
  }
}
