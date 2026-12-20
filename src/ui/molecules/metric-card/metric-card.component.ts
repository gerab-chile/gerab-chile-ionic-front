import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/**
 * Cifra grande con su etiqueta arriba (PuestaEnMarcha.dc.html: «Recibieron la alarma · 76 de 81»). Tarjeta blanca con
 * borde; la cifra en Big Shoulders. El contenido opcional va debajo (por ejemplo, el detalle o una acción).
 */
@Component({
  selector: 'app-metric-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'bg-card text-card-foreground border-border rounded-card flex flex-col gap-1 border p-4' },
  template: `
    <span class="text-caption text-muted-foreground">{{ $label() }}</span>
    <span class="font-display text-alarm-title font-bold">{{ $value() }}</span>
    <ng-content />
  `,
})
export class MetricCardComponent {
  readonly $label = input.required<string>({ alias: 'label' });
  readonly $value = input.required<string | number>({ alias: 'value' });
}
