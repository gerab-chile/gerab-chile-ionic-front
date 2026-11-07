import { Injectable } from '@angular/core';
import { SecureStorage } from '@aparajita/capacitor-secure-storage';
import { Capacitor } from '@capacitor/core';

/**
 * Dónde vive la sesión: Keychain (iOS) y Keystore (Android) en la app; localStorage en la web.
 * El almacenamiento seguro es asíncrono, así que `load()` se llama una vez al iniciar la app y después
 * `get()` responde al instante desde memoria (el interceptor y los guards no esperan).
 */
@Injectable({ providedIn: 'root' })
export class SessionStorageService {
  readonly #native = Capacitor.isNativePlatform();
  readonly #values = new Map<string, string>();

  async load(keys: readonly string[]): Promise<void> {
    for (const key of keys) {
      const value = this.#native ? await this.#loadNative(key) : localStorage.getItem(key);
      if (value !== null) this.#values.set(key, value);
    }
  }

  get(key: string): string | null {
    return this.#values.get(key) ?? null;
  }

  set(key: string, value: string) {
    this.#values.set(key, value);
    if (this.#native) SecureStorage.setItem(key, value).catch((error) => console.warn('No se pudo guardar la sesión en el equipo', error));
    else localStorage.setItem(key, value);
  }

  remove(key: string) {
    this.#values.delete(key);
    if (this.#native) SecureStorage.removeItem(key).catch(() => undefined);
    else localStorage.removeItem(key);
  }

  /** Lee del almacenamiento seguro. Una sesión que quedó en localStorage (versiones anteriores) se mueve ahí y se borra. */
  async #loadNative(key: string): Promise<string | null> {
    const stored = await SecureStorage.getItem(key).catch(() => null);
    if (stored !== null) return stored;
    const legacy = localStorage.getItem(key);
    if (legacy === null) return null;
    await SecureStorage.setItem(key, legacy).catch(() => undefined);
    localStorage.removeItem(key);
    return legacy;
  }
}
