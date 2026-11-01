import { ChangeDetectionStrategy, Component } from '@angular/core';

/** Separador de 1 px con el color de borde. */
@Component({
  selector: 'app-divider',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block h-px w-full bg-border', role: 'separator' },
  template: ``,
})
export class DividerComponent {}
