import { ChangeDetectionStrategy, Component, effect, input, output, signal } from '@angular/core';
import { ButtonComponent, ButtonVariant, FieldComponent, FormSheetComponent, InputComponent } from 'src/ui';

/** Lo que pide la hoja: el título, el texto, la etiqueta del campo y si el texto es obligatorio. */
export type NoteSheetRequest = Readonly<{
  title: string;
  description?: string | null;
  label: string;
  hint?: string | null;
  required?: boolean;
  confirm: string;
  variant?: ButtonVariant;
}>;

/**
 * Una acción con una nota (rechazar una licencia, mantener un reclamo, anular una academia o una entrega): la nota
 * queda lista para escribir y Enter confirma. Sin `required`, Enter confirma también sin escribir nada.
 */
@Component({
  selector: 'app-note-sheet',
  imports: [ButtonComponent, FieldComponent, FormSheetComponent, InputComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-form-sheet [open]="!!$request()" [title]="$request()?.title ?? ''" [description]="$request()?.description ?? null" (dismiss)="dismiss.emit()">
      <form id="note-sheet-form" class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); send()">
        <app-field [label]="$request()?.label ?? ''" for="note-sheet-text" [hint]="$request()?.hint ?? null" [error]="$error()">
          <input app-input id="note-sheet-text" autocomplete="off" maxlength="300" enterkeyhint="send" [value]="$text()" [invalid]="!!$error()" (input)="$text.set($any($event.target).value)" />
        </app-field>
      </form>
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="dismiss.emit()">Volver</button>
        <button app-button type="submit" form="note-sheet-form" [variant]="$request()?.variant ?? 'primary'" [loading]="$busy()">{{ $request()?.confirm }}</button>
      </ng-container>
    </app-form-sheet>
  `,
})
export class NoteSheetComponent {
  readonly $request = input<NoteSheetRequest | null>(null, { alias: 'request' });
  readonly $busy = input(false, { alias: 'busy' });
  readonly send$ = output<string | null>({ alias: 'send' });
  readonly dismiss = output<void>();

  protected readonly $text = signal('');
  protected readonly $error = signal<string | null>(null);

  constructor() {
    effect(() => {
      if (!this.$request()) return;
      this.$text.set('');
      this.$error.set(null);
    });
  }

  protected send() {
    const text = this.$text().trim();
    if (!text && this.$request()?.required) return this.$error.set('Escribe el motivo.');
    this.send$.emit(text || null);
  }
}
