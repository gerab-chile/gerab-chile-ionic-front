import { ChangeDetectionStrategy, Component, effect, ElementRef, input, output, viewChild } from '@angular/core';
import { HeadingComponent, IconComponent } from '../../atoms';

let nextId = 0;

/**
 * Formulario en hoja (docs/diseno: tpl-mobile-sheet): abajo y a lo ancho en el celular, ventana centrada desde md.
 * Sobre <dialog> nativo: foco atrapado, Escape y lector de pantalla. Velo sólido, sin desenfoque.
 * <app-form-sheet [open]="…" title="Agregar carro" (dismiss)="…"> contenido <ng-container sheetActions>botones</ng-container></app-form-sheet>
 */
@Component({
  selector: 'app-form-sheet',
  imports: [HeadingComponent, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    <dialog
      #dialog
      class="bg-card text-card-foreground rounded-t-sheet backdrop:bg-scrim m-0 mt-auto max-h-dvh w-full max-w-none overflow-hidden p-0 shadow-xl md:m-auto md:max-w-xl md:rounded-sheet"
      [attr.aria-labelledby]="titleId"
      (cancel)="$event.preventDefault(); $dismiss.emit()">
      @if ($open()) {
        <div class="flex max-h-dvh flex-col">
          <header class="border-border flex shrink-0 items-start gap-3 border-b px-5 pt-5 pb-4">
            <div class="flex grow flex-col gap-1">
              <h2 app-heading level="card-title" [id]="titleId">{{ $title() }}</h2>
              @if ($description()) {
                <p class="text-body text-muted-foreground">{{ $description() }}</p>
              }
            </div>
            <button type="button" class="size-touch active:bg-muted -mt-2 -mr-2 flex shrink-0 items-center justify-center rounded-full" aria-label="Cerrar" (click)="$dismiss.emit()">
              <app-icon name="x" [size]="22" />
            </button>
          </header>
          <div class="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-5 py-4"><ng-content /></div>
          <footer class="pb-safe border-border flex shrink-0 flex-col-reverse gap-2 border-t px-5 py-4 md:flex-row md:justify-end"><ng-content select="[sheetActions]" /></footer>
        </div>
      }
    </dialog>
  `,
})
export class FormSheetComponent {
  readonly $open = input<boolean>(false, { alias: 'open' });
  readonly $title = input.required<string>({ alias: 'title' });
  readonly $description = input<string | null>(null, { alias: 'description' });
  readonly $dismiss = output<void>({ alias: 'dismiss' });

  protected readonly titleId = `form-sheet-${++nextId}`;
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  constructor() {
    effect(() => {
      const dialog = this.dialog().nativeElement;
      if (this.$open() && !dialog.open) dialog.showModal();
      if (!this.$open() && dialog.open) dialog.close();
    });
  }
}
