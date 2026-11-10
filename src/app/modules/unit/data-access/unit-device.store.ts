import { inject, Injectable, signal } from '@angular/core';
import { SessionStorageService } from 'src/app/core/services/session-storage';
import { UnitNativeDevice } from './unit-native';
import { UnitPairing } from './vehicle-tablet.models';

const KEY = 'gerab.unit';
const CHECK_KEY = 'gerab.unit.check';

/**
 * Vínculo de esta tablet con su carro y la fecha de su revisión. Lo guarda el equipo, no una persona. El token es el
 * mismo `X-Kiosk-Token` del marcador (contrato 10, decisión 1), con `kind: VEHICLE`.
 */
@Injectable({ providedIn: 'root' })
export class UnitDeviceStore {
  readonly #storage = inject(SessionStorageService);
  readonly #native = inject(UnitNativeDevice);
  readonly $pairing = signal<UnitPairing | null>(null);
  /** Cuándo se terminó la revisión del equipo; sin ella la tablet pide hacerla. */
  readonly $checkedAt = signal<string | null>(null);
  #loaded: Promise<void> | null = null;

  load(): Promise<void> {
    this.#loaded ??= this.#storage.load([KEY, CHECK_KEY]).then(() => {
      this.$pairing.set(parse(this.#storage.get(KEY)));
      this.$checkedAt.set(this.#storage.get(CHECK_KEY));
    });
    return this.#loaded;
  }

  save(pairing: UnitPairing) {
    this.$pairing.set(pairing);
    this.#storage.set(KEY, JSON.stringify(pairing));
  }

  markChecked(at: string) {
    this.$checkedAt.set(at);
    this.#storage.set(CHECK_KEY, at);
  }

  /**
   * Tablet revocada (401 KIOSK_REVOKED / KIOSK_TOKEN_INVALID): vuelve a vincularse y a revisarse. Suelta el kiosko: una
   * tablet provista como propietaria del equipo no tiene otra salida.
   */
  clear() {
    void this.#native.unlockKiosk();
    this.$pairing.set(null);
    this.$checkedAt.set(null);
    this.#storage.remove(KEY);
    this.#storage.remove(CHECK_KEY);
  }
}

function parse(saved: string | null): UnitPairing | null {
  try {
    const pairing = saved ? (JSON.parse(saved) as Partial<UnitPairing>) : null;
    return pairing?.kioskToken && pairing.vehicle ? (pairing as UnitPairing) : null;
  } catch {
    return null;
  }
}
