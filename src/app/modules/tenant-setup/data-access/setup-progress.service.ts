import { computed, inject, Injectable, signal } from '@angular/core';
import { WhoamiService } from 'src/app/core/services/whoami';
import { AuthService } from 'src/app/modules/auth/pages/data-access';
import { SetupStep } from 'src/ui';
import { SETUP_STEPS, SetupStepSlug, setupStepLink } from './setup-steps';

/**
 * Avance de «Configura el cuerpo». El backend todavía no guarda este avance, así que queda en el equipo, por cuerpo.
 * El paso 1 está listo cuando la cuenta ya tiene cuerpo.
 */
@Injectable({ providedIn: 'root' })
export class SetupProgressService {
  readonly #whoami = inject(WhoamiService);
  readonly #user = inject(AuthService).$user;

  readonly $tenantId = computed(() => this.#whoami.$whoami()?.user.tenantId ?? this.#user()?.tenantId ?? null);
  readonly $tenantName = computed(() => this.#whoami.$whoami()?.user.tenantName ?? this.#user()?.tenantName ?? null);

  readonly #done = signal<SetupStepSlug[]>([]);

  constructor() {
    this.#done.set(this.#read());
  }

  /** Pasos para la plantilla, con `current` marcado como el actual. */
  steps(current: SetupStepSlug): SetupStep[] {
    // Se lee la señal para que la lista se actualice al marcar un paso (Ionic reutiliza páginas abiertas).
    this.#done();
    const done = new Set(this.#read());
    const hasTenant = !!this.$tenantId();
    return SETUP_STEPS.map((step) => {
      if (step.slug === current) return { label: step.label, state: 'now' };
      if (step.slug === 'details') return { label: step.label, state: hasTenant ? 'done' : 'pending', link: hasTenant ? undefined : setupStepLink('details') };
      // Sin cuerpo creado, los demás pasos todavía no se abren.
      const link = hasTenant ? setupStepLink(step.slug) : undefined;
      if (!step.available) return { label: step.label, state: 'soon', link };
      return { label: step.label, state: done.has(step.slug) ? 'done' : 'pending', link };
    });
  }

  markDone(slug: SetupStepSlug) {
    const done = new Set(this.#read());
    done.add(slug);
    this.#done.set([...done]);
    try {
      localStorage.setItem(this.#key(), JSON.stringify([...done]));
    } catch {
      // Sin almacenamiento (modo privado): el avance vale solo en esta visita.
    }
  }

  #key(): string {
    return `setupProgress:${this.$tenantId() ?? 'none'}`;
  }

  #read(): SetupStepSlug[] {
    try {
      const saved = JSON.parse(localStorage.getItem(this.#key()) ?? '[]');
      return Array.isArray(saved) ? saved : this.#done();
    } catch {
      return this.#done();
    }
  }
}
