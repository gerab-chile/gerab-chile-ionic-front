import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { IconComponent } from 'src/ui';

/**
 * Tarjeta del inicio sin emergencias activas (estado en calma).
 * TODO: variante «emergencia en curso» (fondo rojo, clave, dirección, carros y «Voy en camino»).
 */
@Component({
  selector: 'app-emergency-status-card',
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'bg-card border-border rounded-card flex items-center gap-3 border p-4 material:border-0 material:shadow-xs' },
  template: `
    <span class="bg-success-muted text-success flex size-10 shrink-0 items-center justify-center rounded-xl">
      <app-icon name="shield-check" [size]="22" />
    </span>
    <div class="flex flex-col gap-0.5">
      <b class="text-body">Sin emergencias activas</b>
      @if ($lastEmergency()) {
        <span class="text-caption text-muted-foreground">Última: {{ $lastEmergency() }}</span>
      }
    </div>
  `,
})
export class EmergencyStatusCardComponent {
  /** «10-4 Rescate vehicular · ayer 17:42». */
  readonly $lastEmergency = input<string | null>(null, { alias: 'lastEmergency' });
}
