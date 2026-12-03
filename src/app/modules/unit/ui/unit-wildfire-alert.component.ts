import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, untracked } from '@angular/core';
import { AlarmToneService } from 'src/app/core/services/alarm-tone/alarm-tone.service';
import { clockTime } from 'src/app/modules/dispatch/data-access/dispatch-labels';
import { ALERT_KIND_LABELS } from 'src/app/shared/wildfire/wildfire';
import { ButtonComponent, HeadingComponent, IconComponent } from 'src/ui';
import { UnitWildfire } from '../data-access/unit-wildfire';

/**
 * La alerta forestal en la tablet del carro (contrato 52): a pantalla completa, con el tono de dos pitidos repitiéndose
 * (distinto del MAYDAY), hasta tocar «Visto». Si hay varias, una tras otra. Funciona sin señal: el «Visto» sale por la
 * cola y la alerta calculada en la tablet también se muestra aquí.
 */
@Component({
  selector: 'app-unit-wildfire-alert',
  imports: [ButtonComponent, HeadingComponent, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    @if ($alert(); as alert) {
      <div class="bg-warning text-background fixed inset-0 z-50 flex flex-col gap-6 overflow-y-auto p-8" role="alertdialog" aria-modal="true" aria-labelledby="wildfire-alert-title" aria-describedby="wildfire-alert-text">
        <p class="text-label inline-flex items-center gap-2 font-bold tracking-widest uppercase">
          <app-icon name="flame" [size]="24" [strokeWidth]="2.4" />
          Alerta forestal · {{ clock(alert.raisedAt) }}{{ alert.local ? ' · calculada en esta tablet' : '' }}
        </p>
        <h1 app-heading level="alarm-title" id="wildfire-alert-title">{{ kind(alert.kind) }}</h1>
        <p id="wildfire-alert-text" class="text-body-lg font-bold">{{ alert.text }}</p>
        <p class="text-body-lg inline-flex items-center gap-2"><app-icon name="route" [size]="22" />Revisa tu ruta de escape y tu zona segura. Avisa por radio al mando.</p>
        @if ($count() > 1) {
          <p class="text-body">{{ $count() - 1 }} {{ $count() === 2 ? 'alerta más' : 'alertas más' }} después de esta.</p>
        }
        <button app-button type="button" variant="inverse" size="xl" class="mt-auto" (click)="acknowledge(alert.id)">
          <app-icon name="check" [size]="24" />
          Visto
        </button>
      </div>
    }
  `,
})
export class UnitWildfireAlertComponent {
  readonly #wildfire = inject(UnitWildfire);
  readonly #tone = inject(AlarmToneService);

  protected readonly $alert = computed(() => this.#wildfire.$alerts()[0] ?? null);
  protected readonly $count = computed(() => this.#wildfire.$alerts().length);

  constructor() {
    // Suena mientras haya una alerta a la vista; para al tocar «Visto» la última.
    let playing = false;
    effect(() => {
      const showing = !!this.$alert();
      untracked(() => {
        if (showing && !playing) void this.#tone.play('DOUBLE', { repeat: true });
        if (!showing && playing) this.#tone.stop();
        playing = showing;
      });
    });
    inject(DestroyRef).onDestroy(() => playing && this.#tone.stop());
  }

  protected acknowledge(alertId: string) {
    this.#wildfire.acknowledge(alertId);
  }

  protected kind = (kind: keyof typeof ALERT_KIND_LABELS) => ALERT_KIND_LABELS[kind];
  protected clock = clockTime;
}
