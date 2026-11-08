import { inject, Injectable, signal } from '@angular/core';
import { SessionStorageService } from 'src/app/core/services/session-storage';
import { KioskPairing } from './station-presence.models';

const KEY = 'gerab.kiosk';

/**
 * Vínculo de esta tablet con su cuartel. Lo guarda el equipo, no una persona: sobrevive a cierres de sesión.
 * El token va en `X-Kiosk-Token` y vive en el almacenamiento seguro del equipo (Keychain / Keystore; localStorage en la web).
 */
@Injectable({ providedIn: 'root' })
export class KioskDeviceStore {
  readonly #storage = inject(SessionStorageService);
  readonly $pairing = signal<KioskPairing | null>(null);
  #loaded: Promise<void> | null = null;

  /** Una vez por arranque, antes de los guards del marcador. */
  load(): Promise<void> {
    this.#loaded ??= this.#storage.load([KEY]).then(() => this.$pairing.set(parse(this.#storage.get(KEY))));
    return this.#loaded;
  }

  save(pairing: KioskPairing) {
    this.$pairing.set(pairing);
    this.#storage.set(KEY, JSON.stringify(pairing));
  }

  /** Vínculo revocado (401 KIOSK_REVOKED / KIOSK_TOKEN_INVALID). */
  clear() {
    this.$pairing.set(null);
    this.#storage.remove(KEY);
  }
}

function parse(saved: string | null): KioskPairing | null {
  try {
    const pairing = saved ? (JSON.parse(saved) as Partial<KioskPairing>) : null;
    return pairing?.kioskToken && pairing.station ? (pairing as KioskPairing) : null;
  } catch {
    return null;
  }
}
