import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { rxResource, takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { catchError, EMPTY, exhaustMap, forkJoin, map, of, skip } from 'rxjs';
import { ReadinessCode, TestAlarmPersonStatus } from 'src/app/core/api/operations/models';
import { READINESS_TEXT } from '../../data-access/onboarding-labels';
import { RealtimeService } from 'src/app/core/services/realtime';
import { readApiError } from 'src/app/core/utils';
import {
  ButtonComponent,
  ChipComponent,
  ChipVariant,
  ConfirmService,
  HeadingComponent,
  IconComponent,
  MetricCardComponent,
  NoticeComponent,
  SectionLabelComponent,
  SkeletonComponent,
  ToastService,
  TplSetupWizardComponent,
} from 'src/ui';
import {
  AccessLink,
  FirefightersService,
  OnboardingService,
  pageOfCode,
  previousSetupStep,
  Readiness,
  SetupAccess,
  SetupProgressService,
  setupErrorMessage,
  setupStepLink,
  TestAlarm,
} from '../../data-access';
import { StepAssigneeComponent } from '../../ui/step-assignee/step-assignee.component';
import { companyShort, inviteMessage, installMessage, whatsappUrl } from './share';

const STATUS: Record<TestAlarmPersonStatus, { label: string; chip: ChipVariant; icon: string }> = {
  RESPONDED: { label: 'Respondió', chip: 'success', icon: 'circle-check' },
  RECEIVED: { label: 'Le llegó, sin responder', chip: 'info', icon: 'bell' },
  PENDING: { label: 'Todavía no le llega', chip: 'neutral', icon: 'clock' },
  WEB_ONLY: { label: 'Solo en la web, sin sonido', chip: 'warning', icon: 'globe' },
  WITHOUT_APP: { label: 'Sin la app', chip: 'warning', icon: 'smartphone' },
  WITHOUT_ACCOUNT: { label: 'Sin cuenta', chip: 'critical', icon: 'user-x' },
  FAILED: { label: 'Falló el envío', chip: 'critical', icon: 'triangle-alert' },
};

/** Quiénes necesitan algo, primero los que no tienen cuenta ni app. */
const ACTION_ORDER: TestAlarmPersonStatus[] = ['WITHOUT_ACCOUNT', 'WITHOUT_APP', 'WEB_ONLY', 'FAILED', 'PENDING', 'RECEIVED'];

/**
 * Paso 6 · Emergencia de prueba (T-157, contrato 67): revisión «listo para operar», el botón rojo con a cuántos llega,
 * los contadores en vivo («Recibieron la alarma 76 de 81», «Respondieron», «Sin la app todavía») y a quiénes reenviar
 * el enlace por WhatsApp. La prueba no es una emergencia: no sale en la central ni en las estadísticas.
 */
@Component({
  selector: 'app-test-alarm-step',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    TplSetupWizardComponent,
    StepAssigneeComponent,
    HeadingComponent,
    IconComponent,
    NoticeComponent,
    SectionLabelComponent,
    ButtonComponent,
    ChipComponent,
    SkeletonComponent,
    MetricCardComponent,
  ],
  template: `
    <app-tpl-setup-wizard title="Puesta en marcha" [subtitle]="$subtitle()" [steps]="$steps()" [substeps]="$substeps()">
      <app-step-assignee tplStepMeta step="TEST_ALARM" label="Emergencia de prueba" />
      <div class="flex flex-col gap-1.5">
        <h2 app-heading level="alarm-title">Emergencia de prueba</h2>
        <p class="text-body-lg text-muted-foreground max-w-3xl">Una alarma real a todos los voluntarios, marcada como prueba y fuera de las estadísticas. No crea una emergencia.</p>
      </div>

      @if (readiness.value(); as ready) {
        @if (ready.items.length) {
          <section class="flex max-w-3xl flex-col gap-2" aria-labelledby="readiness-title">
            <app-section-label id="readiness-title">{{ ready.ready ? 'Listo para operar, con avisos' : 'Antes de probar' }}</app-section-label>
            <ul class="bg-card border-border rounded-card flex flex-col border">
              @for (item of ready.items; track item.code) {
                <li class="border-border flex items-start gap-3 border-b px-4 py-3 last:border-b-0">
                  <app-icon
                    class="mt-0.5 shrink-0"
                    [class]="item.severity === 'BLOCKING' ? 'text-destructive' : 'text-warning'"
                    [name]="item.severity === 'BLOCKING' ? 'circle-x' : 'triangle-alert'"
                    [size]="20" />
                  <span class="flex min-w-0 grow flex-col gap-0.5">
                    <span class="text-body">
                      <b>{{ item.severity === 'BLOCKING' ? 'Impide operar' : 'Aviso' }}:</b>
                      {{ readinessText(item.code, item.count) }}
                    </span>
                    @if (item.targets.length && item.code !== 'NO_TEST_ALARM') {
                      <span class="text-caption text-muted-foreground">{{ targetsText(item.targets, item.count) }}</span>
                    }
                  </span>
                  @if (stepLink(item.step); as link) {
                    @if (item.code !== 'NO_TEST_ALARM') {
                      <a app-button variant="text" class="shrink-0" [routerLink]="link">Resolver</a>
                    }
                  }
                </li>
              }
            </ul>
          </section>
        }
      } @else if (readiness.isLoading()) {
        <app-skeleton class="h-24 max-w-3xl" />
      }

      @if (canManage) {
        <div class="flex max-w-3xl flex-col gap-2">
          @if ($open(); as alarm) {
            <div class="rounded-card bg-success-muted text-success-muted-foreground border-success flex min-h-15 items-center gap-3 border px-4 py-3" role="status">
              <app-icon name="bell-ring" [size]="22" />
              <span class="text-body-lg grow font-bold">Alarma de prueba enviada a las {{ time(alarm.sentAt) }}</span>
              <span class="text-caption">Se cierra sola a las {{ time(alarm.closesAt) }}</span>
            </div>
            <div class="flex flex-wrap gap-2">
              <button app-button type="button" variant="outline" [loading]="$closing()" (click)="close(alarm.id)">Cerrar la prueba</button>
            </div>
          } @else {
            <button app-button type="button" size="lg" variant="primary" [loading]="$sending()" [disabled]="!$audience()" (click)="send(false)">
              <app-icon name="bell-ring" [size]="22" />
              {{ $sendLabel() }}
            </button>
            @if ($audienceDetail(); as detail) {
              <p class="text-caption text-muted-foreground">{{ detail }}</p>
            }
          }
        </div>
      }

      @if (latest.value(); as alarm) {
        <section class="flex flex-col gap-3" aria-labelledby="results-title">
          <app-section-label id="results-title">{{ alarm.closedAt ? 'Última prueba · ' + day(alarm.sentAt) : 'Resultados en vivo' }}</app-section-label>
          <div class="grid max-w-3xl gap-3 md:grid-cols-3">
            <app-metric-card label="Recibieron la alarma" [value]="alarm.totals.received + ' de ' + alarm.totals.recipients" />
            <app-metric-card label="Respondieron 0-9 / 0-8" [value]="alarm.totals.responded">
              @if (alarm.totals.medianResponseSeconds !== null) {
                <span class="text-caption text-muted-foreground">La mitad respondió en menos de {{ seconds(alarm.totals.medianResponseSeconds) }}</span>
              }
            </app-metric-card>
            <app-metric-card label="Sin la app todavía" [value]="alarm.totals.withoutApp + alarm.totals.withoutAccount">
              <span class="text-caption text-muted-foreground">{{ withoutText(alarm) }}</span>
            </app-metric-card>
          </div>
          @if (alarm.totals.webOnly || alarm.totals.failed) {
            <p class="text-body text-muted-foreground max-w-3xl">
              @if (alarm.totals.webOnly) {
                {{ alarm.totals.webOnly === 1 ? '1 voluntario usa solo la web: le llegó sin el sonido de alarma.' : alarm.totals.webOnly + ' voluntarios usan solo la web: les llegó sin el sonido de alarma.' }}
              }
              @if (alarm.totals.failed) {
                {{ alarm.totals.failed === 1 ? '1 envío falló.' : alarm.totals.failed + ' envíos fallaron.' }}
              }
            </p>
          }

          @if ($needsAction().length) {
            <div class="flex max-w-3xl flex-col gap-2">
              <app-section-label>Quiénes necesitan algo</app-section-label>
              <ul class="bg-card border-border rounded-card flex flex-col border">
                @for (person of $needsAction(); track person.firefighterId) {
                  @let status = statusOf(person.status);
                  <li class="border-border flex min-h-16 flex-wrap items-center gap-x-3 gap-y-1 border-b px-4 py-2.5 last:border-b-0">
                    <span class="flex min-w-0 grow flex-col">
                      <span class="text-body-lg truncate font-bold">{{ person.name }}</span>
                      <span class="text-caption text-muted-foreground">{{ company(person.companyNumber) }}</span>
                    </span>
                    <app-chip [variant]="status.chip">
                      <app-icon [name]="status.icon" [size]="14" />
                      {{ status.label }}
                    </app-chip>
                    @if (person.status === 'WITHOUT_ACCOUNT') {
                      @if (accessLinkOf(person.firefighterId); as link) {
                        <a app-button variant="outline" target="_blank" rel="noopener" [href]="inviteUrl(link, person.name)">
                          <app-icon name="message-circle" [size]="18" />
                          Enviar acceso por WhatsApp
                        </a>
                      } @else {
                        <button app-button type="button" variant="outline" [loading]="$linking() === person.firefighterId" (click)="createLink(person.firefighterId)">Crear su enlace de acceso</button>
                      }
                    } @else if ((person.status === 'WITHOUT_APP' || person.status === 'WEB_ONLY') && installLink.value(); as install) {
                      <a app-button variant="outline" target="_blank" rel="noopener" [href]="installUrl(install.url, person.name, person.firefighterId)">
                        <app-icon name="message-circle" [size]="18" />
                        Reenviar la app por WhatsApp
                      </a>
                    }
                  </li>
                }
              </ul>
            </div>
          }
        </section>
      } @else if (latest.isLoading()) {
        <app-skeleton class="h-28 max-w-3xl" />
      }

      @if (error()) {
        <app-notice variant="critical">{{ error() }}</app-notice>
      }

      <ng-container tplFooter>
        <a app-button variant="outline" [routerLink]="backLink">Atrás</a>
        <p class="text-body text-muted-foreground grow">{{ $summary() }}</p>
        <a app-button variant="outline" routerLink="/tenant-setup/report">
          <app-icon name="file-text" [size]="18" />
          Ver el informe
        </a>
        <button app-button type="button" size="lg" (click)="finish()">Terminar</button>
      </ng-container>

      <ng-container tplAside>
        <app-section-label>Así se usa</app-section-label>
        <p class="text-body">Pide a los voluntarios que tengan la app abierta una vez antes de la prueba: así queda registrado su celular.</p>
        <div class="rounded-tile border-border bg-background flex flex-col gap-2 border p-3.5">
          <p class="text-body font-bold">Se puede repetir</p>
          <p class="text-body text-muted-foreground">Cuando instalen la app los que faltaban, envía otra prueba. Cada una se cierra sola a los 30 minutos.</p>
        </div>
      </ng-container>
    </app-tpl-setup-wizard>
  `,
})
export class TestAlarmStepComponent {
  readonly #progress = inject(SetupProgressService);
  readonly #onboarding = inject(OnboardingService);
  readonly #router = inject(Router);
  readonly #toast = inject(ToastService);
  readonly #confirm = inject(ConfirmService);

  readonly canManage = inject(SetupAccess).canManageSettings();
  readonly backLink = setupStepLink(previousSetupStep('test-alarm')!);
  readonly $steps = computed(() => this.#progress.steps('test-alarm'));
  readonly $substeps = computed(() => this.#progress.substeps('test-alarm'));
  readonly $subtitle = this.#progress.$subtitle;

  readonly readiness = rxResource({ stream: () => this.#onboarding.readiness() });
  readonly latest = rxResource({ stream: () => this.#onboarding.latestTestAlarm() });
  readonly accessLinks = rxResource({ stream: () => this.#onboarding.accessLinks('ACTIVE').pipe(catchError(() => of([] as AccessLink[]))) });
  readonly installLink = rxResource({ stream: () => this.#onboarding.installLink().pipe(catchError(() => of(null))) });

  /**
   * El celular de la ficha de quienes tienen cuenta pero no la app (o solo la web): el seguimiento no lo trae, así que
   * se lee de cada ficha para que WhatsApp abra directo a esa persona. Sin permiso para ver datos sensibles, queda
   * `null` y WhatsApp pide elegir el contacto.
   */
  readonly #firefighters = inject(FirefightersService);
  readonly phones = rxResource({
    params: () => {
      const ids = (this.latest.value()?.people ?? []).filter((p) => p.status === 'WITHOUT_APP' || p.status === 'WEB_ONLY').map((p) => p.firefighterId);
      return ids.length ? [...new Set(ids)].sort().join(',') : undefined;
    },
    stream: ({ params }) =>
      forkJoin(params.split(',').map((id) => this.#firefighters.get(id).pipe(map((f) => [id, f.phone ?? null] as const), catchError(() => of([id, null] as const))))).pipe(
        map((pairs) => new Map<string, string | null>(pairs)),
      ),
  });

  readonly error = signal<string | null>(null);
  readonly $sending = signal(false);
  readonly $closing = signal(false);
  readonly $linking = signal<string | null>(null);
  /** El mismo id si se reintenta o se envía igual: el backend no manda dos alarmas. */
  #sendId: string | null = null;

  constructor() {
    const realtime = inject(RealtimeService);
    realtime
      .watch({ rooms: () => [realtime.tenantRoom()], types: ['onboarding.test-alarm.updated'], pollMs: 15_000 })
      .pipe(
        skip(1),
        exhaustMap(() => (this.$open() || this.$sending() ? this.#onboarding.latestTestAlarm().pipe(catchError(() => EMPTY)) : EMPTY)),
        takeUntilDestroyed(),
      )
      .subscribe((alarm) => {
        if (alarm && alarm !== this.latest.value()) this.latest.set(alarm);
        if (alarm?.closedAt) this.readiness.reload();
      });
  }

  readonly $open = computed(() => {
    const alarm = this.latest.value();
    return alarm && !alarm.closedAt ? alarm : null;
  });
  readonly $audience = computed(() => this.readiness.value()?.testAlarmAudience.recipients ?? 0);
  readonly $sendLabel = computed(() => {
    const n = this.$audience();
    if (!this.readiness.hasValue()) return 'Enviar alarma de prueba';
    if (!n) return 'Nadie tiene cuenta todavía';
    return n === 1 ? 'Enviar alarma de prueba a 1 voluntario' : `Enviar alarma de prueba a los ${n} voluntarios`;
  });
  readonly $audienceDetail = computed(() => {
    const audience = this.readiness.value()?.testAlarmAudience;
    if (!audience) return null;
    const parts = [
      audience.withoutAccount ? `${audience.withoutAccount} sin cuenta (no les llega)` : '',
      audience.withoutApp ? `${audience.withoutApp} sin la app` : '',
      audience.webOnly ? `${audience.webOnly} solo en la web, sin sonido` : '',
    ].filter(Boolean);
    return parts.length ? `Además: ${parts.join(' · ')}.` : null;
  });

  readonly $needsAction = computed(() => {
    const people = this.latest.value()?.people ?? [];
    return people.filter((p) => ACTION_ORDER.includes(p.status)).sort((a, b) => ACTION_ORDER.indexOf(a.status) - ACTION_ORDER.indexOf(b.status) || a.name.localeCompare(b.name, 'es'));
  });

  readonly $summary = computed(() => {
    const alarm = this.latest.value();
    if (!alarm) return 'La prueba deja listo el último paso';
    return `${alarm.totals.responded} de ${alarm.totals.recipients} respondieron`;
  });

  readinessText(code: ReadinessCode, count: number): string {
    return READINESS_TEXT[code]?.(count) ?? '';
  }

  targetsText(targets: Readiness['items'][number]['targets'], count: number): string {
    const shown = targets.slice(0, 4).map((t) => t.label);
    const more = count - shown.length;
    return shown.join(', ') + (more > 0 ? ` y ${more} más` : '');
  }

  stepLink(code: Readiness['items'][number]['step']): string | null {
    const page = pageOfCode(code);
    return page ? setupStepLink(page.slug) : null;
  }

  statusOf(status: TestAlarmPersonStatus) {
    return STATUS[status];
  }

  company = companyShort;

  accessLinkOf(firefighterId: string): AccessLink | null {
    return this.accessLinks.value()?.find((link) => link.firefighterId === firefighterId && link.status === 'ACTIVE' && link.url) ?? null;
  }

  inviteUrl(link: AccessLink, name: string): string {
    return whatsappUrl(link.phone, inviteMessage(name, this.#progress.$tenantName(), link.url!));
  }

  installUrl(url: string, name: string, firefighterId: string): string {
    return whatsappUrl(this.phones.value()?.get(firefighterId) ?? null, installMessage(name, this.#progress.$tenantName(), url));
  }

  withoutText(alarm: TestAlarm): string {
    const { withoutApp, withoutAccount } = alarm.totals;
    if (!withoutApp && !withoutAccount) return 'Todos tienen la app';
    return [withoutAccount ? `${withoutAccount} sin cuenta` : '', withoutApp ? `${withoutApp} con cuenta, sin la app` : ''].filter(Boolean).join(' · ');
  }

  time(iso: string): string {
    return new Date(iso).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', hour12: false });
  }

  day(iso: string): string {
    const date = new Date(iso);
    return date.toDateString() === new Date().toDateString() ? `hoy ${this.time(iso)}` : `${date.toLocaleDateString('es-CL', { day: 'numeric', month: 'long' })} ${this.time(iso)}`;
  }

  seconds(total: number): string {
    if (total < 60) return `${Math.round(total)} s`;
    const minutes = Math.floor(total / 60);
    const rest = Math.round(total % 60);
    return rest ? `${minutes} min ${rest} s` : `${minutes} min`;
  }

  async send(force: boolean) {
    if (this.$sending()) return;
    this.#sendId ??= crypto.randomUUID();
    this.$sending.set(true);
    this.error.set(null);
    this.#onboarding.sendTestAlarm(this.#sendId, force).subscribe({
      next: (alarm) => {
        this.$sending.set(false);
        this.#sendId = null;
        this.latest.set(alarm);
        this.readiness.reload();
      },
      error: async (error) => {
        this.$sending.set(false);
        const { code, details } = readApiError(error);
        if (code === 'NOT_READY') {
          const items = (details['items'] as Readiness['items'] | undefined) ?? [];
          const blocking = items.filter((i) => i.severity === 'BLOCKING').map((i) => this.readinessText(i.code, i.count));
          const ok = await this.#confirm.ask({
            title: 'El cuerpo todavía no está listo',
            message: `${blocking.join(' ') || 'Faltan pasos para operar.'} Puedes enviar la prueba igual para revisar que la alarma suene.`,
            confirmText: 'Enviar igual',
          });
          if (ok) this.send(true);
          else this.#sendId = null;
          return;
        }
        this.#sendId = null;
        if (code === 'TEST_ALARM_OPEN') {
          this.latest.reload();
          this.#toast.show('Ya hay una prueba abierta. Ciérrala antes de enviar otra.', 'warning');
          return;
        }
        this.error.set(setupErrorMessage(error, 'No pudimos enviar la alarma de prueba. Inténtalo de nuevo.'));
      },
    });
  }

  close(id: string) {
    this.$closing.set(true);
    this.#onboarding.closeTestAlarm(id).subscribe({
      next: (alarm) => {
        this.$closing.set(false);
        this.latest.set(alarm);
        this.readiness.reload();
      },
      error: () => {
        this.$closing.set(false);
        this.#toast.show('No pudimos cerrar la prueba. Inténtalo de nuevo.', 'error');
      },
    });
  }

  createLink(firefighterId: string) {
    this.$linking.set(firefighterId);
    this.#onboarding.createAccessLinks([firefighterId]).subscribe({
      next: (links) => {
        this.$linking.set(null);
        this.accessLinks.update((current) => [...(current ?? []).filter((l) => l.firefighterId !== firefighterId), ...links]);
      },
      error: (error) => {
        this.$linking.set(null);
        const { code } = readApiError(error);
        this.#toast.show(code === 'FIREFIGHTER_HAS_ACCOUNT' ? 'Ya tiene cuenta: actualizamos la lista.' : 'No pudimos crear el enlace. Inténtalo de nuevo.', 'error');
        if (code === 'FIREFIGHTER_HAS_ACCOUNT') this.latest.reload();
      },
    });
  }

  /** `TEST_ALARM` lo marca el backend con el primer recibo: aquí no se marca a mano. */
  finish() {
    const done = !!this.#progress.$completedAt();
    this.#toast.show(done ? 'Puesta en marcha lista. Su cuerpo ya está operando.' : 'Avance guardado. Puedes volver a la puesta en marcha desde el menú de tu cuenta.');
    this.#router.navigate(['/home'], { replaceUrl: true });
  }
}
