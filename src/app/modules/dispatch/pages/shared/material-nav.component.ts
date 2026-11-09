import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ButtonComponent } from 'src/ui';

/** Secciones de Material mayor en la central: las bitácoras de los carros y su material. */
@Component({
  selector: 'app-material-nav',
  imports: [ButtonComponent, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-wrap gap-2' },
  template: `
    <nav class="flex flex-wrap gap-2" aria-label="Material mayor">
      <a app-button [variant]="$active() === 'logs' ? 'tonal' : 'text'" routerLink="/dispatch/material/logs" [attr.aria-current]="$active() === 'logs' ? 'page' : null">Bitácoras</a>
      <a app-button [variant]="$active() === 'equipment' ? 'tonal' : 'text'" routerLink="/dispatch/material/equipment" [attr.aria-current]="$active() === 'equipment' ? 'page' : null">Material</a>
    </nav>
  `,
})
export class MaterialNavComponent {
  readonly $active = input.required<'logs' | 'equipment'>({ alias: 'active' });
}
