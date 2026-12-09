import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { AlarmToneService } from 'src/app/core/services/alarm-tone';
import { ButtonComponent, HeadingComponent, IconComponent, TplFullscreenAlertComponent } from 'src/ui';
import { clockText } from './responder-positions';
import { ResponderSafetyService } from './responder-safety.service';
import { ResponderTrackingService } from './responder-tracking.service';
import { SosButtonComponent } from './sos-button.component';

/**
 * Pantalla completa del celular (contrato 58), encima de cualquier pantalla:
 * - «¿Estás bien?» con tono y vibración, «Estoy bien» grande y, si el cuerpo lo permite, el SOS;
 * - el SOS: 5 s para cancelar, «Sin señal: usa la radio» mientras espera red, y «MAYDAY declarado».
 */
@Component({
  selector: 'app-responder-safety-overlay',
  imports: [ButtonComponent, HeadingComponent, IconComponent, SosButtonComponent, TplFullscreenAlertComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    @if (safety.$sos(); as sos) {
      <div class="fixed inset-0 z-50 flex flex-col" role="alertdialog" aria-modal="true" aria-labelledby="sos-title">
        <app-tpl-fullscreen-alert>
          <div tplHeader class="flex items-center gap-2.5">
            <span class="bg-alarm text-alarm-foreground text-label flex items-center gap-2 rounded-full px-3 py-1.5 tracking-widest">
              <app-icon name="siren" [size]="16" />SOS
            </span>
            <span class="grow"></span>
            @if (sos.state === 'SENT' && tones.$playing()) {
              <button type="button" class="bg-primary-deep size-touch flex items-center justify-center rounded-full" aria-label="Silenciar el sonido" (click)="tones.stop()">
                <app-icon name="volume-x" [size]="22" />
              </button>
            }
          </div>
          @switch (sos.state) {
            @case ('COUNTDOWN') {
              <h1 app-heading level="alarm-title" id="sos-title">MAYDAY en {{ countdown() }} s</h1>
              <p class="text-body-lg">Se declara un MAYDAY con tu nombre y tu última posición. Si fue un error, cancélalo.</p>
            }
            @case ('SENDING') {
              <h1 app-heading level="alarm-title" id="sos-title">Enviando el SOS</h1>
              <p class="text-body-lg">Usa la radio mientras tanto.</p>
            }
            @case ('QUEUED') {
              <h1 app-heading level="alarm-title" id="sos-title">Sin señal: usa la radio</h1>
              <p class="text-body-lg">El SOS sale apenas haya señal, con la hora en que lo apretaste. Tu ubicación se guarda cada 5 s.</p>
            }
            @case ('SENT') {
              <h1 app-heading level="alarm-title" id="sos-title">MAYDAY declarado</h1>
              <p class="text-body-lg">{{ sos.merged ? 'Ya había un MAYDAY sobre ti: el mando lo tiene.' : 'El mando y la central recibieron tu SOS con tu posición.' }} Usa la radio. Tu ubicación se envía cada 5 s.</p>
            }
            @case ('REFUSED') {
              <h1 app-heading level="alarm-title" id="sos-title">Usa la radio</h1>
              <p class="text-body-lg">No se pudo declarar el MAYDAY desde el celular.</p>
            }
          }
          <ng-container tplActions>
            @if (sos.state === 'COUNTDOWN') {
              <button app-button variant="inverse" size="xl" full type="button" (click)="safety.cancelSos()"><app-icon name="x" [size]="26" [strokeWidth]="2.6" />Cancelar</button>
            } @else if (sos.state !== 'SENDING') {
              <button app-button variant="outline-inverse" size="lg" full type="button" (click)="safety.dismissSos()">Cerrar</button>
            }
          </ng-container>
        </app-tpl-fullscreen-alert>
      </div>
    } @else if (safety.$question(); as question) {
      <div class="fixed inset-0 z-50 flex flex-col" role="alertdialog" aria-modal="true" aria-labelledby="are-you-ok-title">
        <app-tpl-fullscreen-alert>
          <div tplHeader class="flex items-center gap-2.5">
            <span class="bg-alarm text-alarm-foreground text-label flex items-center gap-2 rounded-full px-3 py-1.5 tracking-widest">
              <app-icon name="hourglass" [size]="16" />{{ drill() ? 'SIMULACRO · ' : '' }}SIN MOVIMIENTO
            </span>
          </div>
          @if (tones.$blocked()) {
            <button type="button" class="bg-primary-deep rounded-card text-body-lg min-h-touch flex items-center justify-center gap-2 px-4 font-bold" (click)="tones.unlock()">
              <app-icon name="volume-2" [size]="22" />Toca para activar el sonido
            </button>
          }
          <h1 app-heading level="alarm-title" id="are-you-ok-title">¿Estás bien?</h1>
          <p class="text-body-lg">No te has movido desde las {{ since() }}.</p>
          <p class="text-body-lg font-bold" role="status">
            {{ question.reported ? 'Avisamos al mando que no respondes. Si estás bien, respóndelo.' : 'Si no respondes en ' + left() + ' s, avisamos al mando.' }}
          </p>
          <ng-container tplActions>
            <button app-button variant="inverse" size="xl" full type="button" (click)="safety.answerOk()"><app-icon name="check" [size]="26" [strokeWidth]="2.6" />Estoy bien</button>
            @if (safety.$sosEnabled()) {
              <app-sos-button variant="outline-inverse" size="lg" />
            }
          </ng-container>
        </app-tpl-fullscreen-alert>
      </div>
    }
  `,
})
export class ResponderSafetyOverlayComponent {
  protected readonly safety = inject(ResponderSafetyService);
  protected readonly tones = inject(AlarmToneService);
  readonly #tracking = inject(ResponderTrackingService);

  protected readonly drill = computed(() => !!this.#tracking.$session()?.isDrill);
  protected readonly since = computed(() => {
    const question = this.safety.$question();
    return question ? clockText(new Date(question.since).toISOString()) : '';
  });
  protected readonly left = computed(() => {
    const question = this.safety.$question();
    return question ? Math.max(0, Math.ceil((question.answerUntil - this.safety.$now()) / 1000)) : 0;
  });
  protected readonly countdown = computed(() => {
    const sos = this.safety.$sos();
    return sos ? Math.max(0, Math.ceil((sos.cancelUntil - this.safety.$now()) / 1000)) : 0;
  });
}
