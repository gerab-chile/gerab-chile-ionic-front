import { ChangeDetectionStrategy, Component, DestroyRef, effect, inject, input, output, signal } from '@angular/core';
import { speechRecognitionClass, SpeechRecognitionLike } from 'src/app/core/utils';
import { ButtonComponent, FieldComponent, FormSheetComponent, IconComponent, InputComponent } from 'src/ui';

export type OfficerNote = Readonly<{ text: string; dictated: boolean; critical: boolean }>;

/**
 * «Dictar a la bitácora»: una nota de la emergencia desde el celular del oficial, como en la tablet. Dictar usa el
 * reconocimiento de voz del equipo si lo tiene (empieza a escuchar al abrir); si no, se escribe.
 */
@Component({
  selector: 'app-officer-note-sheet',
  imports: [ButtonComponent, FieldComponent, FormSheetComponent, IconComponent, InputComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    <app-form-sheet [open]="$open()" title="Nota a la bitácora" description="La ve la central y queda en el parte." (dismiss)="$dismiss.emit()">
      <app-field label="Qué pasó" for="officer-note" [hint]="canDictate ? 'Habla y revisa el texto antes de guardar.' : null">
        <textarea app-input id="officer-note" rows="4" maxlength="2000" [value]="$text()" (input)="$text.set($any($event.target).value)"></textarea>
      </app-field>
      @if (canDictate) {
        <button app-button type="button" variant="tonal" [attr.aria-pressed]="$listening()" (click)="dictate()">
          <app-icon name="mic" [size]="20" />
          {{ $listening() ? 'Escuchando… toca para terminar' : 'Dictar' }}
        </button>
      }
      <label class="text-body flex min-h-touch items-center gap-3">
        <input type="checkbox" class="size-5" [checked]="$critical()" (change)="$critical.set($any($event.target).checked)" />
        Es crítico: la central lo ve resaltado
      </label>
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$dismiss.emit()">Cancelar</button>
        <button app-button type="button" [disabled]="!$text().trim()" (click)="save()">Guardar</button>
      </ng-container>
    </app-form-sheet>
  `,
})
export class OfficerNoteSheetComponent {
  readonly $open = input(false, { alias: 'open' });
  readonly $saved = output<OfficerNote>({ alias: 'saved' });
  readonly $dismiss = output<void>({ alias: 'dismiss' });

  protected readonly canDictate = !!speechRecognitionClass();
  protected readonly $text = signal('');
  protected readonly $critical = signal(false);
  protected readonly $listening = signal(false);
  #dictated = false;
  #recognition: SpeechRecognitionLike | null = null;

  constructor() {
    // Cada vez que se abre, parte en blanco y, si se puede, escuchando.
    effect(() => {
      const open = this.$open();
      this.$text.set('');
      this.$critical.set(false);
      this.#dictated = false;
      this.#recognition?.stop();
      if (open && this.canDictate) queueMicrotask(() => this.dictate());
    });
    inject(DestroyRef).onDestroy(() => this.#recognition?.stop());
  }

  protected save() {
    this.#recognition?.stop();
    this.$saved.emit({ text: this.$text().trim(), dictated: this.#dictated, critical: this.$critical() });
  }

  protected dictate() {
    if (this.$listening()) return this.#recognition?.stop();
    const Recognition = speechRecognitionClass();
    if (!Recognition) return;
    const recognition = new Recognition();
    recognition.lang = 'es-CL';
    recognition.interimResults = false;
    const before = this.$text();
    recognition.onresult = ({ results }) => {
      const said = Array.from(results, (result) => result[0]?.transcript ?? '').join(' ').trim();
      this.$text.set([before, said].filter(Boolean).join(' '));
      this.#dictated = true;
    };
    recognition.onend = () => this.$listening.set(false);
    this.#recognition = recognition;
    this.$listening.set(true);
    try {
      recognition.start();
    } catch {
      this.$listening.set(false);
    }
  }
}
