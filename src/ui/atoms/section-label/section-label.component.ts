import { ChangeDetectionStrategy, Component } from '@angular/core';

/** Etiqueta de sección en mayúsculas («MI DISPONIBILIDAD»). */
@Component({
  selector: 'app-section-label',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'text-label text-muted-foreground block uppercase' },
  template: `<ng-content />`,
})
export class SectionLabelComponent {}
