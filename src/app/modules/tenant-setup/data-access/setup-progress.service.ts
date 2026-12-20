import { computed, inject, Injectable, linkedSignal } from '@angular/core';
import { rxResource, takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, EMPTY, exhaustMap, Observable, tap } from 'rxjs';
import { OperationsApi, SetupStepResponseDto, TenantSetupStepResponseDto } from 'src/app/core/api/operations';
import { completeSetupStep } from 'src/app/core/api/operations/functions';
import { RealtimeService } from 'src/app/core/services/realtime';
import { WhoamiService } from 'src/app/core/services/whoami';
import { AuthService } from 'src/app/modules/auth/pages/data-access';
import { SetupStep, SetupSubstep, ToastService } from 'src/ui';
import { OnboardingService, TenantSetup } from './onboarding.service';
import { setupErrorMessage } from './operations-labels';
import { SetupAccess } from './setup-access';
import { SETUP_PAGES, SETUP_STAGES, SetupPage, SetupStepCode, SetupStepSlug, setupStepLink, stageOf } from './setup-steps';

type SetupProgressDto = Readonly<SetupStepResponseDto>;
export type SetupStepInfo = Readonly<TenantSetupStepResponseDto>;

/** «hoy 09:10», «ayer 09:10» o «el 12 de diciembre». */
function startedLabel(date: Date, now = new Date()): string {
  const day = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((day(now) - day(date)) / 86_400_000);
  const time = date.toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', hour12: false });
  if (days === 0) return `hoy ${time}`;
  if (days === 1) return `ayer ${time}`;
  return `el ${date.toLocaleDateString('es-CL', { day: 'numeric', month: 'long' })}`;
}

/**
 * Avance de la puesta en marcha (T-157), guardado en el backend por cuerpo (contratos 02 y 67): `GET /tenant-setup`
 * trae los nueve códigos con su responsable, `startedAt` y `completedAt`, y se actualiza con `tenant-setup.updated`.
 * Cada paso de la lámina queda listo cuando todas sus pantallas lo están. Los datos del cuerpo están listos cuando la
 * cuenta ya tiene cuerpo.
 */
@Injectable({ providedIn: 'root' })
export class SetupProgressService {
  readonly #api = inject(OperationsApi);
  readonly #onboarding = inject(OnboardingService);
  readonly #whoami = inject(WhoamiService);
  readonly #user = inject(AuthService).$user;
  readonly #access = inject(SetupAccess);
  readonly #toast = inject(ToastService);
  readonly #realtime = inject(RealtimeService);

  readonly $tenantId = computed(() => this.#whoami.$whoami()?.user.tenantId ?? this.#user()?.tenantId ?? null);
  readonly $tenantName = computed(() => this.#whoami.$whoami()?.user.tenantName ?? this.#user()?.tenantName ?? null);
  readonly #myCode = computed(() => this.#whoami.$whoami()?.user.code ?? null);

  // Se vuelve a pedir si cambia el cuerpo de la sesión y con cada aviso en vivo.
  readonly #setup = rxResource({
    params: () => this.$tenantId() ?? undefined,
    stream: () => this.#onboarding.setup().pipe(tap((setup) => this.#syncTenantStep(setup))),
  });

  constructor() {
    this.#realtime
      .watch({ rooms: () => [this.$tenantId() ? this.#realtime.tenantRoom() : ''], types: ['tenant-setup.updated'], pollMs: 120_000 })
      .pipe(
        exhaustMap(() => (this.$tenantId() && this.#setup.hasValue() ? this.#onboarding.setup().pipe(catchError(() => EMPTY)) : EMPTY)),
        takeUntilDestroyed(),
      )
      .subscribe((setup) => this.#setup.set(setup));
  }

  readonly $setup = computed<TenantSetup | null>(() => (this.#setup.hasValue() ? this.#setup.value() : null));

  // Lo que dijo el backend, más lo marcado en esta visita mientras se guarda.
  readonly #done = linkedSignal<ReadonlySet<SetupStepCode>>(() => new Set((this.$setup()?.steps ?? []).filter((s) => s.completedAt).map((s) => s.step)));

  /** «Cuerpo de Bomberos de Ñuñoa · empezó hoy 09:10». */
  readonly $subtitle = computed(() => {
    const name = this.$tenantName();
    const started = this.$setup()?.startedAt;
    if (!name) return null;
    return started ? `${name} · empezó ${startedLabel(new Date(started))}` : name;
  });

  /** Paso del backend (responsable, quién lo hizo y el permiso que pide). */
  info(code: SetupStepCode): SetupStepInfo | null {
    return this.$setup()?.steps.find((step) => step.step === code) ?? null;
  }

  /** Los seis pasos para la plantilla, con el de `current` marcado como el actual y su responsable. */
  steps(current: SetupStepSlug): SetupStep[] {
    const hasTenant = !!this.$tenantId();
    const currentStage = stageOf(current);
    return SETUP_STAGES.map((stage) => {
      const done = stage.pages.every((page) => this.#isDone(page));
      const assignees = [...new Set(stage.pages.map((page) => this.info(page.code)?.assignee?.name).filter((name): name is string => !!name))];
      const caption = assignees.length ? `Lo completa ${assignees.join(' y ')}` : undefined;
      if (stage === currentStage) return { label: stage.label, state: 'now', caption };
      const first = stage.pages.find((page) => page.slug !== 'details' || !hasTenant)!;
      // Sin cuerpo creado, los demás pasos todavía no se abren.
      const link = hasTenant || first.slug === 'details' ? setupStepLink(this.#firstPending(stage.pages, hasTenant) ?? first.slug) : undefined;
      return { label: stage.label, state: done ? 'done' : 'pending', link, caption };
    });
  }

  /** Las partes del paso actual como pestañas (por ejemplo Voluntarios, Carros y Acceso a la app). */
  substeps(current: SetupStepSlug): SetupSubstep[] {
    const pages = stageOf(current).pages.filter((page) => page.slug !== 'details');
    if (pages.length < 2) return [];
    return pages.map((page) => ({ label: page.label, link: setupStepLink(page.slug), current: page.slug === current, done: this.#isDone(page) }));
  }

  /** Pasos que faltan, para el aviso de Inicio; `null` mientras carga. */
  readonly $pendingStages = computed(() => {
    if (!this.$setup()) return null;
    return SETUP_STAGES.filter((stage) => !stage.pages.every((page) => this.#isDone(page))).length;
  });

  /** Pasos sin hacer que me asignaron (push `TENANT_SETUP`), para el aviso de Inicio. */
  readonly $myPendingSteps = computed(() => {
    const me = this.#myCode();
    if (!me) return [];
    return SETUP_PAGES.filter((page) => {
      const info = this.info(page.code);
      return !!info && info.assignee?.userCode === me && !info.completedAt;
    });
  });

  /** La primera pantalla que falta, para retomar la puesta en marcha donde quedó. */
  readonly $resumeLink = computed(() => setupStepLink(this.#firstPending(SETUP_PAGES, !!this.$tenantId()) ?? 'companies'));

  readonly $completedAt = computed(() => this.$setup()?.completedAt ?? null);

  reload() {
    this.#setup.reload();
  }

  #firstPending(pages: SetupPage[], hasTenant: boolean): SetupStepSlug | null {
    return pages.find((page) => !(page.slug === 'details' && hasTenant) && !this.#isDone(page))?.slug ?? null;
  }

  #isDone(page: SetupPage): boolean {
    if (page.slug === 'details') return !!this.$tenantId();
    return this.#done().has(page.code);
  }

  /** Marca el paso como listo (PUT idempotente). Quien no puede editar la configuración solo avanza. */
  markDone(slug: SetupStepSlug) {
    const code = SETUP_PAGES.find((step) => step.slug === slug)!.code;
    if (this.#done().has(code) || !this.#access.canManageSettings()) return;
    this.#done.update((done) => new Set([...done, code]));
    this.#save(code).subscribe({
      error: (error) => {
        this.#done.update((done) => new Set([...done].filter((c) => c !== code)));
        this.#toast.show(setupErrorMessage(error, 'No pudimos guardar el avance. Inténtalo de nuevo.'), 'error');
      },
    });
  }

  #save(code: SetupStepCode): Observable<SetupProgressDto> {
    return this.#api.invoke(completeSetupStep, { step: code });
  }

  /** El cuerpo ya existe: si el backend no tiene el paso 1, se guarda (sin avisos si falla). */
  #syncTenantStep(setup: TenantSetup) {
    if (setup.steps.some((p) => p.step === 'TENANT' && p.completedAt) || !this.#access.canManageSettings()) return;
    this.#save('TENANT').subscribe({ error: () => undefined });
  }
}
