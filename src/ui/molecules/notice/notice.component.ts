import { booleanAttribute, ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { cx } from 'src/app/shared/utils/classnames';
import { IconComponent } from '../../atoms';

export type NoticeVariant = 'warning' | 'critical' | 'success' | 'info';

const VARIANTS: Record<NoticeVariant, { box: string; icon: string; name: string }> = {
  warning: { box: 'bg-warning-muted border-warning/40', icon: 'text-warning', name: 'circle-alert' },
  critical: { box: 'bg-primary-muted border-accent/40', icon: 'text-accent', name: 'triangle-alert' },
  success: { box: 'bg-success-muted border-success/40', icon: 'text-success', name: 'circle-check' },
  info: { box: 'bg-info-muted border-info/40', icon: 'text-info', name: 'info' },
};

/**
 * Aviso en línea: «Q-2 espera maquinista», llamado duplicado, sin conexión.
 * Las acciones van como contenido con el atributo `actions`: <button app-button actions …>.
 */
@Component({
  selector: 'app-notice',
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class]': '$box()', '[attr.role]': "$variant() === 'critical' ? 'alert' : 'status'" },
  template: `
    <app-icon [name]="$icon() ?? $style().name" [size]="22" [class]="$style().icon" />
    <div class="flex min-w-0 grow flex-col gap-0.5">
      @if ($title()) {
        <b class="text-body">{{ $title() }}</b>
      }
      <span class="text-caption">
        <ng-content />
      </span>
      <div class="mt-2 flex flex-wrap gap-2 empty:hidden"><ng-content select="[actions]" /></div>
    </div>
    @if ($dismissible()) {
      <button type="button" class="-m-2 flex size-touch shrink-0 items-center justify-center" aria-label="Cerrar aviso" (click)="$dismissed.emit()">
        <app-icon name="x" [size]="20" />
      </button>
    }
  `,
})
export class NoticeComponent {
  readonly $variant = input<NoticeVariant>('info', { alias: 'variant' });
  readonly $title = input<string | null>(null, { alias: 'title' });
  /** Ícono distinto al de la variante. */
  readonly $icon = input<string | null>(null, { alias: 'icon' });
  readonly $dismissible = input(false, { alias: 'dismissible', transform: booleanAttribute });

  readonly $dismissed = output<void>({ alias: 'dismissed' });

  protected readonly $style = computed(() => VARIANTS[this.$variant()]);
  protected readonly $box = computed(() =>
    cx('rounded-card text-foreground flex items-start gap-3 border px-4 py-3.5', this.$style().box),
  );
}
