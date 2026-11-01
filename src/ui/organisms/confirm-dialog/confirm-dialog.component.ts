import { ChangeDetectionStrategy, Component, effect, ElementRef, inject, viewChild } from '@angular/core';
import { ButtonComponent, HeadingComponent } from '../../atoms';
import { ConfirmService } from './confirm.service';

/**
 * Diálogo de confirmación sobre <dialog> nativo (foco atrapado, Escape y lector de pantalla incluidos).
 * Velo sólido, sin desenfoque. Se usa a través de ConfirmService.ask().
 */
@Component({
  selector: 'app-confirm-dialog',
  imports: [ButtonComponent, HeadingComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <dialog
      #dialog
      class="bg-card text-card-foreground rounded-sheet backdrop:bg-scrim m-auto w-full max-w-md p-0 shadow-xl"
      aria-labelledby="confirm-title"
      aria-describedby="confirm-message"
      (cancel)="$event.preventDefault(); confirm.close(false)">
      @if (confirm.$pending(); as pending) {
        <div class="flex flex-col gap-4 p-5">
          <h2 app-heading level="card-title" id="confirm-title">{{ pending.title }}</h2>
          <p class="text-body text-muted-foreground" id="confirm-message">{{ pending.message }}</p>
          <div class="grid grid-cols-2 gap-2">
            <button app-button variant="tonal" type="button" (click)="confirm.close(false)">{{ pending.cancelText ?? 'Cancelar' }}</button>
            <button app-button [variant]="pending.destructive ? 'destructive' : 'primary'" type="button" (click)="confirm.close(true)">
              {{ pending.confirmText ?? 'Confirmar' }}
            </button>
          </div>
        </div>
      }
    </dialog>
  `,
  host: { class: 'contents' },
})
export class ConfirmDialogComponent {
  readonly confirm = inject(ConfirmService);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  constructor() {
    effect(() => {
      const dialog = this.dialog().nativeElement;
      if (this.confirm.$pending() && !dialog.open) dialog.showModal();
      if (!this.confirm.$pending() && dialog.open) dialog.close();
    });
  }
}
