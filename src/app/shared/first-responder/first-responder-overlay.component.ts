import { ChangeDetectionStrategy, Component, computed, effect, inject, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { filter } from 'rxjs';
import { AlarmToneService } from 'src/app/core/services/alarm-tone';
import { RealtimeService } from 'src/app/core/services/realtime';
import { WhoamiService } from 'src/app/core/services/whoami';
import { AuthService } from 'src/app/modules/auth/pages/data-access';
import { ButtonComponent, HeadingComponent, IconComponent, TplFullscreenAlertComponent } from 'src/ui';
import { aedAccessText, aedTitle, callTitle, firstResponderEtaMinutes } from './first-responder';
import { FirstResponderCallService } from './first-responder-call.service';

/** Los pasos de RCP en el orden de la cadena de supervivencia, cortos para leer corriendo. */
const CPR_STEPS: readonly string[] = [
  'Mira que el lugar sea seguro y si la persona responde o respira normal.',
  'Si no respira normal: compresiones al centro del pecho, 5 a 6 cm, 100 a 120 por minuto.',
  'Apenas llegue el DEA, enciéndelo y sigue su voz. No dejes de comprimir mientras lo instalan.',
  'No pares hasta que llegue el carro o la persona se mueva.',
];

/**
 * Primer respondedor (contrato 60, T-069) en el celular del voluntario, encima de cualquier pantalla:
 * - el aviso con tono: «Paro a 450 m», la dirección, el DEA en el camino con su horario y su acceso, y «Voy», «Voy con
 *   el DEA» y «No puedo»;
 * - yendo: los pasos de RCP, el DEA, «Cómo llegar», «Tengo el DEA», «Llegué» y «Me retiro»; se puede ocultar y queda
 *   un botón para volver;
 * - el cierre: «Ya van 2 voluntarios. Gracias.», «Se canceló» o «Llegó el carro».
 *
 * En la web también escucha `first-responder.updated` del cuerpo (sin push): pregunta el aviso y suena si corresponde.
 */
@Component({
  selector: 'app-first-responder-overlay',
  imports: [ButtonComponent, HeadingComponent, IconComponent, TplFullscreenAlertComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    @if (service.$call(); as call) {
      @if (service.$minimized() && service.$phase() === 'GOING') {
        <div class="pb-safe pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center px-4">
          <button
            type="button"
            class="bg-alarm text-alarm-foreground text-body min-h-touch border-alarm-foreground pointer-events-auto mb-20 flex items-center gap-2 rounded-full border-2 px-4 font-bold"
            (click)="service.$minimized.set(false)">
            <app-icon name="heart-pulse" [size]="20" />Primer respondedor · volver
          </button>
        </div>
      } @else {
        <div class="fixed inset-0 z-50 flex flex-col" role="alertdialog" aria-modal="true" aria-labelledby="fr-title">
          <app-tpl-fullscreen-alert>
            <div tplHeader class="flex items-center gap-2.5">
              <span class="bg-alarm text-alarm-foreground text-label flex items-center gap-2 rounded-full px-3 py-1.5 tracking-widest">
                <app-icon name="heart-pulse" [size]="16" />{{ call.isDrill ? 'SIMULACRO · ' : '' }}PRIMER RESPONDEDOR
              </span>
              <span class="grow"></span>
              @if (service.$phase() === 'RINGING' && tones.$playing()) {
                <button type="button" class="bg-primary-deep size-touch flex items-center justify-center rounded-full" aria-label="Silenciar el sonido" (click)="tones.stop()">
                  <app-icon name="volume-x" [size]="22" />
                </button>
              }
            </div>
            @if (service.$phase() === 'RINGING' && tones.$blocked()) {
              <button type="button" class="bg-primary-deep rounded-card text-body-lg min-h-touch flex items-center justify-center gap-2 px-4 font-bold" (click)="tones.unlock()">
                <app-icon name="volume-2" [size]="22" />Toca para activar el sonido
              </button>
            }

            @switch (service.$phase()) {
              @case ('ENDED') {
                <h1 app-heading level="alarm-title" id="fr-title">{{ service.$endedText() }}</h1>
                <p class="text-body-lg">{{ call.address ?? 'Emergencia N° ' + call.number }}</p>
              }
              @default {
                <h1 app-heading level="alarm-title" id="fr-title">{{ title() }}</h1>
                <p class="text-body-lg flex items-start gap-2">
                  <app-icon name="map-pin" [size]="22" class="mt-0.5 shrink-0" />
                  <span>
                    {{ call.address ?? 'Sin dirección: mira el mapa' }}
                    <span class="text-body block font-mono opacity-90">{{ call.isDrill ? 'S-' : 'N° ' }}{{ call.number }}{{ eta() ? ' · ' + eta() + ' min a pie' : '' }}</span>
                  </span>
                </p>

                @if (service.$aed(); as aed) {
                  <div class="bg-primary-deep rounded-card flex items-start gap-3 p-3">
                    <app-icon name="heart-pulse" [size]="26" class="mt-0.5 shrink-0" />
                    <div class="flex min-w-0 flex-col">
                      <b class="text-body-lg">{{ aedLine() }}</b>
                      <span class="text-body">{{ access(aed) }}</span>
                      @if (service.$phase() === 'RINGING' && aed.fromMeM !== null) {
                        <span class="text-body opacity-90">{{ aed.detourM < 50 ? 'Está en tu camino.' : 'Te alarga el camino ' + aed.detourM + ' m.' }}</span>
                      }
                    </div>
                  </div>
                } @else {
                  <p class="text-body-lg flex items-center gap-2"><app-icon name="heart-off" [size]="22" class="shrink-0" />Sin DEA cerca. Ve directo y comienza la RCP.</p>
                }

                @if (service.$phase() === 'RINGING') {
                  @if (call.going > 0) {
                    <p class="text-body-lg font-bold" role="status">Ya {{ call.going === 1 ? 'va 1 voluntario' : 'van ' + call.going + ' voluntarios' }} de {{ call.enough }}.</p>
                  }
                  <p class="text-body opacity-90">Tu ubicación se comparte con la central solo si dices «Voy», y hasta que llegue el carro.</p>
                } @else {
                  <section class="flex flex-col gap-2" aria-labelledby="fr-cpr">
                    <h2 id="fr-cpr" class="text-label tracking-widest">RCP</h2>
                    <ol class="text-body-lg flex list-decimal flex-col gap-1.5 pl-6">
                      @for (step of cpr; track $index) {
                        <li>{{ step }}</li>
                      }
                    </ol>
                  </section>
                  <p class="text-body opacity-90" role="status">
                    {{ service.$pending() ? 'Sin señal: tu respuesta sale apenas haya. Avisa por radio si puedes.' : 'La central te ve en el mapa hasta que llegue el carro.' }}
                  </p>
                }
              }
            }

            <ng-container tplActions>
              @switch (service.$phase()) {
                @case ('RINGING') {
                  <button app-button variant="inverse" size="xl" full type="button" [loading]="service.$busy() === 'GOING'" (click)="service.answer('GOING')">
                    <app-icon name="footprints" [size]="26" [strokeWidth]="2.6" />Voy
                  </button>
                  @if (service.$aed()) {
                    <button app-button variant="outline-inverse" size="lg" full type="button" [loading]="service.$busy() === 'GOING_WITH_AED'" (click)="service.answer('GOING_WITH_AED')">
                      <app-icon name="heart-pulse" [size]="22" />Voy con el DEA
                    </button>
                  }
                  <button app-button variant="outline-inverse" size="lg" full type="button" [loading]="service.$busy() === 'NOT_AVAILABLE'" (click)="service.answer('NOT_AVAILABLE')">No puedo</button>
                }
                @case ('GOING') {
                  <a app-button variant="inverse" size="lg" full [href]="routeUrl()" target="_blank" rel="noopener"><app-icon name="navigation" [size]="22" />Cómo llegar</a>
                  <div class="grid grid-cols-2 gap-2.5">
                    @if (service.$response() === 'GOING_WITH_AED' && service.$aed()) {
                      <button app-button variant="outline-inverse" size="lg" type="button" [disabled]="service.$done().has('HAS_AED')" [loading]="service.$busy() === 'HAS_AED'" (click)="service.event('HAS_AED')">
                        <app-icon [name]="service.$done().has('HAS_AED') ? 'check' : 'heart-pulse'" [size]="20" />{{ service.$done().has('HAS_AED') ? 'Con el DEA' : 'Tengo el DEA' }}
                      </button>
                    }
                    <button
                      app-button
                      variant="outline-inverse"
                      size="lg"
                      type="button"
                      [class.col-span-2]="service.$response() !== 'GOING_WITH_AED' || !service.$aed()"
                      [disabled]="service.$done().has('ARRIVED')"
                      [loading]="service.$busy() === 'ARRIVED'"
                      (click)="service.event('ARRIVED')">
                      <app-icon [name]="service.$done().has('ARRIVED') ? 'check' : 'map-pin-check'" [size]="20" />{{ service.$done().has('ARRIVED') ? 'En el lugar' : 'Llegué' }}
                    </button>
                  </div>
                  <div class="grid grid-cols-2 gap-2.5">
                    <button app-button variant="outline-inverse" type="button" (click)="service.$minimized.set(true)"><app-icon name="minimize-2" [size]="20" />Ocultar</button>
                    <button app-button variant="outline-inverse" type="button" [loading]="service.$busy() === 'LEFT'" (click)="service.event('LEFT')"><app-icon name="log-out" [size]="20" />Me retiro</button>
                  </div>
                }
                @case ('ENDED') {
                  <button app-button variant="inverse" size="lg" full type="button" (click)="service.dismiss()">Cerrar</button>
                }
              }
            </ng-container>
          </app-tpl-fullscreen-alert>
        </div>
      }
    }
  `,
})
export class FirstResponderOverlayComponent {
  protected readonly service = inject(FirstResponderCallService);
  protected readonly tones = inject(AlarmToneService);
  protected readonly cpr = CPR_STEPS;

  constructor() {
    this.service.start();
    // Web y respaldo: el voluntario escucha el cambio del llamado en la sala del cuerpo y pregunta si era para él.
    const realtime = inject(RealtimeService);
    const whoami = inject(WhoamiService);
    // Con sesión de voluntario: se recupera el aviso en curso. Al cerrar sesión, se limpia.
    effect(() => {
      if (whoami.$permissions().has('alerts:respond')) untracked(() => this.service.restore());
    });
    inject(AuthService).onBeforeLogout(async () => this.service.reset());
    realtime
      .watch({ rooms: () => (whoami.$permissions().has('alerts:respond') ? [realtime.tenantRoom()] : []), types: ['first-responder.updated'], pollMs: 30_000 })
      .pipe(takeUntilDestroyed())
      .subscribe(() => void this.service.refresh());
    realtime.events$
      .pipe(
        filter((event) => event.type === 'first-responder.updated'),
        takeUntilDestroyed(),
      )
      .subscribe((event) => void this.service.updated(event.data['callId'] as string | undefined));
  }

  protected readonly title = computed(() => {
    const call = this.service.$call();
    if (!call) return '';
    if (this.service.$phase() === 'GOING') return `Vas a ${call.typeName?.toLowerCase() ?? 'la emergencia'}`;
    return callTitle(call, this.service.$distanceM());
  });
  protected readonly aedLine = computed(() => {
    const aed = this.service.$aed();
    return aed ? aedTitle(aed) : '';
  });
  protected readonly eta = computed(() => {
    const distance = this.service.$distanceM();
    if (distance === null) return null;
    const aed = this.service.$response() === 'GOING_WITH_AED' && !this.service.$done().has('HAS_AED') ? this.service.$aed() : null;
    return firstResponderEtaMinutes(distance, aed?.detourM ?? 0);
  });
  /** A pie hasta el lugar; si va con el DEA, pasando por él. */
  protected readonly routeUrl = computed(() => {
    const call = this.service.$call();
    if (!call) return '';
    const aed = this.service.$response() === 'GOING_WITH_AED' && !this.service.$done().has('HAS_AED') ? this.service.$aed() : null;
    const waypoint = aed ? `&waypoints=${aed.point.lat},${aed.point.lng}` : '';
    return `https://www.google.com/maps/dir/?api=1&destination=${call.point.lat},${call.point.lng}${waypoint}&travelmode=walking`;
  });

  protected access(aed: Parameters<typeof aedAccessText>[0]) {
    return aedAccessText(aed);
  }

}
