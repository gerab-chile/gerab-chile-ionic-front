import { HttpClient } from '@angular/common/http';
import { computed, inject, Injectable, linkedSignal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { Observable, tap } from 'rxjs';
import { WhoamiService } from 'src/app/core/services/whoami';
import { AuthService } from 'src/app/modules/auth/pages/data-access';
import { ApiPathEnum } from 'src/environments';
import { SetupStep, ToastService } from 'src/ui';
import { setupErrorMessage } from './operations-labels';
import { SetupAccess } from './setup-access';
import { SETUP_STEPS, SetupStepCode, SetupStepSlug, setupStepLink } from './setup-steps';

const PROGRESS = `${ApiPathEnum.OPERATIONS}/tenant-setup/progress`;

/** GET /tenant-setup/progress: solo los pasos listos, en el orden del asistente. */
type SetupProgressDto = Readonly<{ step: SetupStepCode; completedAt: string; completedBy: string }>;

/**
 * Avance de «Configura el cuerpo», guardado en el backend por cuerpo (contrato 02).
 * El paso 1 está listo cuando la cuenta ya tiene cuerpo.
 */
@Injectable({ providedIn: 'root' })
export class SetupProgressService {
  readonly #http = inject(HttpClient);
  readonly #whoami = inject(WhoamiService);
  readonly #user = inject(AuthService).$user;
  readonly #access = inject(SetupAccess);
  readonly #toast = inject(ToastService);

  readonly $tenantId = computed(() => this.#whoami.$whoami()?.user.tenantId ?? this.#user()?.tenantId ?? null);
  readonly $tenantName = computed(() => this.#whoami.$whoami()?.user.tenantName ?? this.#user()?.tenantName ?? null);

  // Se vuelve a pedir si cambia el cuerpo de la sesión.
  readonly #progress = rxResource({
    params: () => this.$tenantId() ?? undefined,
    stream: () => this.#http.get<SetupProgressDto[]>(PROGRESS).pipe(tap((saved) => this.#syncTenantStep(saved))),
  });

  // Lo que dijo el backend, más lo marcado en esta visita mientras se guarda.
  readonly #done = linkedSignal<ReadonlySet<SetupStepCode>>(() => new Set(this.#progress.value()?.map((p) => p.step)));

  /** Pasos para la plantilla, con `current` marcado como el actual. */
  steps(current: SetupStepSlug): SetupStep[] {
    const done = this.#done();
    const hasTenant = !!this.$tenantId();
    return SETUP_STEPS.map((step) => {
      const caption = step.preview ? 'Vista previa' : undefined;
      if (step.slug === current) return { label: step.label, state: 'now', caption };
      if (step.slug === 'details') return { label: step.label, state: hasTenant ? 'done' : 'pending', link: hasTenant ? undefined : setupStepLink('details') };
      // Sin cuerpo creado, los demás pasos todavía no se abren.
      const link = hasTenant ? setupStepLink(step.slug) : undefined;
      return { label: step.label, state: done.has(step.code) ? 'done' : 'pending', link, caption };
    });
  }

  /** Marca el paso como listo (PUT idempotente). Quien no puede editar la configuración solo avanza. */
  markDone(slug: SetupStepSlug) {
    const code = SETUP_STEPS.find((step) => step.slug === slug)!.code;
    if (this.#done().has(code) || !this.#access.canManageSettings()) return;
    this.#done.update((done) => new Set([...done, code]));
    this.#save(code).subscribe({
      error: (error) => {
        this.#done.update((done) => new Set([...done].filter((c) => c !== code)));
        this.#toast.show(setupErrorMessage(error, 'No pudimos guardar el avance del asistente. Inténtalo de nuevo.'), 'error');
      },
    });
  }

  #save(code: SetupStepCode): Observable<SetupProgressDto> {
    return this.#http.put<SetupProgressDto>(`${PROGRESS}/${code}`, null);
  }

  /** El cuerpo ya existe: si el backend no tiene el paso 1, se guarda (sin avisos si falla). */
  #syncTenantStep(saved: SetupProgressDto[]) {
    if (saved.some((p) => p.step === 'TENANT') || !this.#access.canManageSettings()) return;
    this.#save('TENANT').subscribe({ error: () => undefined });
  }
}
