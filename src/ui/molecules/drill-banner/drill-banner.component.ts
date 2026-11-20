import { booleanAttribute, ChangeDetectionStrategy, Component, input } from '@angular/core';
import { IconComponent } from '../../atoms';

/**
 * Franja de simulacro (contrato 28): arriba de la alarma, la tablet, la central y cada pantalla de una emergencia que es
 * simulacro. Texto en mayúsculas y un ícono, nunca solo color, para que nadie la confunda con una emergencia real.
 * `compact` es una etiqueta para listas y tarjetas.
 */
@Component({
  selector: 'app-drill-banner',
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { role: 'note', '[class]': "$compact() ? 'inline-flex' : 'flex'" },
  template: `
    @if ($compact()) {
      <span class="bg-warning text-background text-label inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-bold tracking-widest uppercase">
        <app-icon name="flag" [size]="14" [strokeWidth]="2.4" />
        Simulacro
      </span>
    } @else {
      <p class="bg-warning text-background rounded-card flex w-full items-center gap-3 px-4 py-3">
        <app-icon name="flag" [size]="24" [strokeWidth]="2.4" />
        <span class="flex flex-col">
          <span class="text-label font-bold tracking-widest uppercase">Simulacro</span>
          <span class="text-body">{{ $text() }}</span>
        </span>
      </p>
    }
  `,
})
export class DrillBannerComponent {
  readonly $compact = input(false, { alias: 'compact', transform: booleanAttribute });
  readonly $text = input('No es una emergencia real.', { alias: 'text' });
}
