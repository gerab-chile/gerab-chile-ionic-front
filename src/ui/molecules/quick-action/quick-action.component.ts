import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { IconComponent } from '../../atoms';

/** Acceso rápido del inicio: ícono rojo en cuadro + etiqueta. Se aplica sobre <button> o <a>. */
@Component({
  selector: 'button[app-quick-action], a[app-quick-action]',
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col items-center gap-1.5 text-center' },
  template: `
    <span
      class="rounded-tile bg-muted text-accent ios:bg-card ios:border ios:border-border flex size-14 items-center justify-center transition active:brightness-95">
      <app-icon [name]="$icon()" [size]="26" />
    </span>
    <span class="text-micro">{{ $label() }}</span>
  `,
})
export class QuickActionComponent {
  readonly $icon = input.required<string>({ alias: 'icon' });
  readonly $label = input.required<string>({ alias: 'label' });
}
