import { booleanAttribute, ChangeDetectionStrategy, Component, input } from '@angular/core';
import { IconComponent } from 'src/ui';

/**
 * Botón grande de evento del carro (`tablet-carro-03`: «Bomba en uso», «Conectado a grifo», «Pedir apoyo»…): ícono
 * arriba, título y detalle abajo. Activo va en verde con check, y `aria-pressed` lo dice al lector de pantalla.
 */
@Component({
  selector: 'button[app-unit-tile]',
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'rounded-card flex min-h-36 flex-col justify-between gap-3 border-2 p-5 text-left active:brightness-95 disabled:opacity-40',
    '[class.bg-card]': '!$active()',
    '[class.border-border]': '!$active()',
    '[class.bg-success-muted]': '$active()',
    '[class.border-success]': '$active()',
    '[attr.aria-pressed]': '$toggle() ? $active() : null',
  },
  template: `
    <span class="flex items-start justify-between">
      <app-icon [name]="$icon()" [size]="32" [class]="$active() ? 'text-success' : 'text-accent'" />
      @if ($active()) {
        <span class="bg-success text-background flex size-9 items-center justify-center rounded-full" aria-hidden="true"><app-icon name="check" [size]="20" [strokeWidth]="3" /></span>
      }
    </span>
    <span class="flex flex-col">
      <span class="text-card-title font-bold">{{ $title() }}</span>
      @if ($detail()) {
        <span class="text-body text-muted-foreground">{{ $detail() }}</span>
      }
    </span>
  `,
})
export class UnitTileComponent {
  readonly $icon = input.required<string>({ alias: 'icon' });
  readonly $title = input.required<string>({ alias: 'title' });
  readonly $detail = input<string | null>(null, { alias: 'detail' });
  readonly $active = input(false, { alias: 'active', transform: booleanAttribute });
  /** Botón de dos estados (la bomba): anuncia si está presionado. */
  readonly $toggle = input(false, { alias: 'toggle', transform: booleanAttribute });
}
