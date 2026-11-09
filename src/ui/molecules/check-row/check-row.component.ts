import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { IconComponent } from '../../atoms';

export type CheckRowState = 'ok' | 'pending' | 'checking';

/**
 * Comprobación con resultado (docs/diseno/componentes.md: app-check-row · revisión de la tablet, recibir turno): ícono +
 * título + detalle + estado. El estado va con ícono y texto para el lector de pantalla, nunca solo por color. Una acción
 * («Probar», «Listo») se proyecta a la derecha.
 */
@Component({
  selector: 'app-check-row',
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'bg-card rounded-tile flex min-h-20 items-center gap-4 border px-5 py-3',
    '[class.border-border]': "$state() !== 'pending'",
    '[class.border-warning]': "$state() === 'pending'",
  },
  template: `
    <app-icon [name]="$icon()" [size]="26" class="text-muted-foreground shrink-0" />
    <div class="flex min-w-0 grow flex-col">
      <p class="text-body-lg font-bold">{{ $title() }}</p>
      @if ($detail()) {
        <p class="text-body text-muted-foreground">{{ $detail() }}</p>
      }
    </div>
    <ng-content />
    <span class="flex size-11 shrink-0 items-center justify-center rounded-full border-2" [class]="$stateClass()" role="img" [attr.aria-label]="$stateLabel()">
      @switch ($state()) {
        @case ('ok') {
          <app-icon name="check" [size]="22" [strokeWidth]="2.6" />
        }
        @case ('pending') {
          <span class="text-body-lg font-bold" aria-hidden="true">!</span>
        }
        @default {
          <span class="size-5 animate-spin rounded-full border-2 border-current border-r-transparent" aria-hidden="true"></span>
        }
      }
    </span>
  `,
})
export class CheckRowComponent {
  readonly $icon = input.required<string>({ alias: 'icon' });
  readonly $title = input.required<string>({ alias: 'title' });
  readonly $detail = input<string | null>(null, { alias: 'detail' });
  readonly $state = input<CheckRowState>('checking', { alias: 'state' });

  protected readonly $stateClass = computed(() => ({ ok: 'border-success text-success', pending: 'border-warning text-warning', checking: 'border-border text-muted-foreground' })[this.$state()]);
  protected readonly $stateLabel = computed(() => ({ ok: 'Listo', pending: 'Pendiente', checking: 'Revisando' })[this.$state()]);
}
