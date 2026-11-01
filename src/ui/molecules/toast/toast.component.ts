import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { IconComponent } from 'src/ui/atoms';
import { ToastService } from './data-access';
import { ToastTypeEnum } from './enums';

const STYLES: Record<ToastTypeEnum, string> = {
  success: 'bg-success-muted text-success',
  warning: 'bg-warning-muted text-warning',
  error: 'bg-primary-muted text-accent',
};

/** Mensaje breve flotante. Frases cortas, sin signos de exclamación. */
@Component({
  selector: 'app-toast',
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (toast.$isVisible()) {
      <div
        class="bg-card text-card-foreground border-border rounded-card top-safe fixed inset-x-4 z-50 mx-auto flex max-w-sm animate-fade-in-down items-center gap-3 border p-3 shadow-lg"
        [attr.role]="toast.$type() === 'error' ? 'alert' : 'status'">
        <span class="rounded-tile flex size-10 shrink-0 items-center justify-center" [class]="$iconClass()">
          <app-icon [name]="toast.$icon()" [size]="22" />
        </span>
        <span class="text-body grow">{{ toast.$message() }}</span>
        <button type="button" class="flex size-touch shrink-0 items-center justify-center" aria-label="Cerrar" (click)="toast.$isVisible.set(false)">
          <app-icon name="x" [size]="20" />
        </button>
      </div>
    }
  `,
})
export class ToastComponent {
  readonly toast = inject(ToastService);

  protected readonly $iconClass = computed(() => STYLES[this.toast.$type()]);
}
