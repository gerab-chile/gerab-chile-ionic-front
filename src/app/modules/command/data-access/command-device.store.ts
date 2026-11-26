import { inject, Injectable, signal } from '@angular/core';
import { SessionStorageService } from 'src/app/core/services/session-storage';
import { CommandPairing, CommandSession } from './command-tablet.models';

const KEY = 'gerab.command';
const SESSION_KEY = 'gerab.command.session';

/**
 * Vínculo de la tablet de mando con su cuerpo (contrato 37) y la sesión del oficial ingresado. Lo guarda el equipo:
 * el token va en `X-Kiosk-Token` y la sesión en `X-Command-Session`, en el almacenamiento seguro (Keychain / Keystore;
 * localStorage en la web).
 */
@Injectable({ providedIn: 'root' })
export class CommandDeviceStore {
  readonly #storage = inject(SessionStorageService);
  readonly $pairing = signal<CommandPairing | null>(null);
  readonly $session = signal<CommandSession | null>(null);
  #loaded: Promise<void> | null = null;

  load(): Promise<void> {
    this.#loaded ??= this.#storage.load([KEY, SESSION_KEY]).then(() => {
      this.$pairing.set(parsePairing(this.#storage.get(KEY)));
      this.$session.set(this.$pairing() ? parseSession(this.#storage.get(SESSION_KEY)) : null);
    });
    return this.#loaded;
  }

  save(pairing: CommandPairing) {
    this.$pairing.set(pairing);
    this.#storage.set(KEY, JSON.stringify(pairing));
  }

  saveSession(session: CommandSession) {
    this.$session.set(session);
    this.#storage.set(SESSION_KEY, JSON.stringify(session));
  }

  clearSession() {
    this.$session.set(null);
    this.#storage.remove(SESSION_KEY);
  }

  /** Tablet revocada (401 KIOSK_REVOKED / KIOSK_TOKEN_INVALID): vuelve a vincularse. */
  clear() {
    this.clearSession();
    this.$pairing.set(null);
    this.#storage.remove(KEY);
  }
}

function parsePairing(saved: string | null): CommandPairing | null {
  try {
    const pairing = saved ? (JSON.parse(saved) as Partial<CommandPairing>) : null;
    return pairing?.kioskToken && pairing.name ? (pairing as CommandPairing) : null;
  } catch {
    return null;
  }
}

function parseSession(saved: string | null): CommandSession | null {
  try {
    const session = saved ? (JSON.parse(saved) as Partial<CommandSession>) : null;
    return session?.sessionToken && session.incidentId && session.officer ? (session as CommandSession) : null;
  } catch {
    return null;
  }
}
