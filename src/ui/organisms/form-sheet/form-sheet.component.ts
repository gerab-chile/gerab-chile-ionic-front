import { ChangeDetectionStrategy, Component, effect, ElementRef, input, output, viewChild } from '@angular/core';
import { HeadingComponent, IconComponent } from '../../atoms';

let nextId = 0;

/**
 * Formulario en hoja (docs/diseno: tpl-mobile-sheet): abajo y a lo ancho en el celular, ventana centrada desde md.
 * Sobre <dialog> nativo: foco atrapado, Escape y lector de pantalla. Velo sólido, sin desenfoque.
 *
 * Menos toques: al abrir, si la hoja parte con un campo, queda listo para escribir (`autofocus`, activo por defecto), y Enter en un campo
 * de una línea toca la acción principal (el último botón de `sheetActions`) si está habilitada. No pisa a quien ya maneja
 * Enter (`preventDefault`, un autocompletado) ni a un `<form>`, que se envía solo.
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
      tabindex="-1"
      class="bg-card text-card-foreground rounded-t-sheet backdrop:bg-scrim m-0 mt-auto max-h-dvh w-full max-w-none overflow-hidden p-0 shadow-xl md:m-auto md:max-w-xl md:rounded-sheet"
      [attr.aria-labelledby]="titleId"
      (cancel)="$event.preventDefault(); $dismiss.emit()"
      (keydown)="onKey($event)">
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
          <div #content class="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-5 py-4"><ng-content /></div>
          <footer #actions class="pb-safe border-border flex shrink-0 flex-col-reverse gap-2 border-t px-5 py-4 md:flex-row md:justify-end"><ng-content select="[sheetActions]" /></footer>
        </div>
      }
    </dialog>
  `,
})
export class FormSheetComponent {
  readonly $open = input<boolean>(false, { alias: 'open' });
  readonly $title = input.required<string>({ alias: 'title' });
  readonly $description = input<string | null>(null, { alias: 'description' });
  /** El primer campo queda listo para escribir al abrir. `false` en una hoja donde el teclado taparía lo importante. */
  readonly $autofocus = input(true, { alias: 'autofocus' });
  readonly $dismiss = output<void>({ alias: 'dismiss' });

  protected readonly titleId = `form-sheet-${++nextId}`;
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly content = viewChild<ElementRef<HTMLElement>>('content');
  private readonly actions = viewChild<ElementRef<HTMLElement>>('actions');

  constructor() {
    effect(() => {
      const dialog = this.dialog().nativeElement;
      if (this.$open() && !dialog.open) {
        dialog.showModal();
        if (this.$autofocus()) setTimeout(() => this.focusFirstField());
      }
      if (!this.$open() && dialog.open) dialog.close();
    });
  }

  /** Enter en un campo de una línea: la acción principal, si está habilitada. */
  protected onKey(event: KeyboardEvent) {
    if (event.key !== 'Enter' || event.defaultPrevented || event.isComposing || event.shiftKey) return;
    const target = event.target;
    if (!(target instanceof HTMLInputElement) || target.form || ['checkbox', 'radio', 'button', 'submit', 'file'].includes(target.type)) return;
    const buttons = this.actions()?.nativeElement.querySelectorAll<HTMLButtonElement>('button');
    const primary = buttons?.[buttons.length - 1];
    if (!primary) return;
    event.preventDefault();
    if (!primary.disabled) primary.click();
  }

  /** Solo si la pantalla no eligió ya un campo de la hoja (el foco sigue en «Cerrar», en la hoja o en el botón que la abrió). */
  private focusFirstField() {
    const dialog = this.dialog().nativeElement;
    const active = document.activeElement;
    if (active && active !== dialog && dialog.contains(active) && !active.matches('[aria-label="Cerrar"]')) return;
    // Solo si lo primero de la hoja es un campo: si parte con opciones (botones, casillas), el teclado las taparía.
    const first = this.content()?.nativeElement.querySelector<HTMLElement>('button:not([disabled]), a[href], input:not([type=hidden]):not([disabled]), textarea:not([disabled]), select:not([disabled])');
    const isField = first instanceof HTMLTextAreaElement || first instanceof HTMLSelectElement || (first instanceof HTMLInputElement && !['checkbox', 'radio', 'file'].includes(first.type) && !first.readOnly);
    if (isField) first.focus();
  }
}
