import { ChangeDetectionStrategy, Component, DestroyRef, inject } from '@angular/core';
import { AlarmTone, AlarmToneService, TONE_LABELS } from 'src/app/core/services/alarm-tone';
import { ButtonComponent, IconComponent, SectionLabelComponent } from 'src/ui';

/**
 * Escuchar los tonos de alarma (T-041): cada prioridad suena distinto, para reconocer un riesgo vital solo por el sonido.
 * Suena un ciclo de cada uno, con el volumen del teléfono.
 */
@Component({
  selector: 'app-alarm-tones',
  imports: [ButtonComponent, IconComponent, SectionLabelComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'bg-card border-border rounded-card flex flex-col gap-3 border p-4 material:border-0 material:shadow-xs', role: 'region', 'aria-labelledby': 'tones-title' },
  template: `
    <app-section-label id="tones-title">Tonos de alarma</app-section-label>
    <p class="text-body text-muted-foreground">Cada prioridad suena distinto. Escúchalos para reconocer un riesgo vital solo por el sonido.</p>
    <div class="flex flex-col gap-2">
      @for (tone of tones; track tone) {
        <button app-button variant="tonal" type="button" class="justify-between!" [attr.aria-pressed]="tonesService.$playing() === tone" (click)="listen(tone)">
          <span>{{ labels[tone] }}</span>
          <app-icon name="volume-2" [size]="20" />
        </button>
      }
    </div>
  `,
})
export class AlarmTonesComponent {
  protected readonly tonesService = inject(AlarmToneService);
  protected readonly tones: AlarmTone[] = ['SIREN', 'TRIPLE', 'DOUBLE', 'CHIME'];
  protected readonly labels = TONE_LABELS;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.tonesService.stop());
  }

  protected listen(tone: AlarmTone) {
    if (this.tonesService.$playing() === tone) return this.tonesService.stop();
    void this.tonesService.play(tone, { repeat: false });
  }
}
