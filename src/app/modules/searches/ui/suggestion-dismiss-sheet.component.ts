import { ChangeDetectionStrategy, Component, computed, effect, input, output, signal, untracked } from '@angular/core';
import { DISMISS_REASON_LABELS, DISMISS_REASONS, SuggestionDismissReason } from 'src/app/shared/searches';
import { ButtonComponent, FieldComponent, FormSheetComponent, InputComponent, NoticeComponent } from 'src/ui';

export type SuggestionDismissInput = Readonly<{ reason: SuggestionDismissReason; note: string | null }>;

/**
 * «Descartar» un sector de «Dónde buscar» (contrato 64): por qué, y la nota si es otro motivo. Queda fuera de la
 * sugerencia 60 minutos, o hasta un indicio verificado o un cambio del punto de partida o del terreno.
 */
@Component({
  selector: 'app-suggestion-dismiss-sheet',
  imports: [ButtonComponent, FieldComponent, FormSheetComponent, InputComponent, NoticeComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    <app-form-sheet [open]="$open()" [title]="'Descartar ' + $code()" description="Sale de la sugerencia por 60 minutos, o hasta un indicio verificado o un cambio del punto de partida. Queda en la bitácora." (dismiss)="$dismiss.emit()">
      <div class="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Por qué">
        @for (reason of reasons; track reason) {
          <button app-button type="button" size="lg" role="radio" [attr.aria-checked]="$reason() === reason" [variant]="$reason() === reason ? 'primary' : 'tonal'" (click)="choose(reason)">{{ labels[reason] }}</button>
        }
      </div>
      @if ($reason() === 'OTHER') {
        <app-field label="Motivo" for="dismiss-note">
          <input app-input id="dismiss-note" maxlength="200" enterkeyhint="done" [value]="$note()" (input)="$note.set($any($event.target).value)" />
        </app-field>
      } @else {
        <app-field label="Nota (opcional)" for="dismiss-note">
          <input app-input id="dismiss-note" maxlength="200" enterkeyhint="done" [value]="$note()" (input)="$note.set($any($event.target).value)" />
        </app-field>
      }
      @if ($problem()) {
        <app-notice variant="critical">{{ $problem() }}</app-notice>
      }
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$dismiss.emit()">Cancelar</button>
        <button app-button type="button" [loading]="$busy()" [disabled]="!$ready()" (click)="confirm()">Descartar</button>
      </ng-container>
    </app-form-sheet>
  `,
})
export class SuggestionDismissSheetComponent {
  readonly $open = input(false, { alias: 'open' });
  readonly $code = input('', { alias: 'code' });
  readonly $busy = input(false, { alias: 'busy' });
  readonly $problem = input<string | null>(null, { alias: 'problem' });
  readonly $dismiss = output<void>({ alias: 'dismiss' });
  readonly confirmed = output<SuggestionDismissInput>();

  protected readonly reasons = DISMISS_REASONS;
  protected readonly labels = DISMISS_REASON_LABELS;
  protected readonly $reason = signal<SuggestionDismissReason | null>(null);
  protected readonly $note = signal('');
  protected readonly $ready = computed(() => !!this.$reason() && (this.$reason() !== 'OTHER' || !!this.$note().trim()));

  constructor() {
    effect(() => {
      if (!this.$open()) return;
      untracked(() => {
        this.$reason.set(null);
        this.$note.set('');
      });
    });
  }

  protected choose(reason: SuggestionDismissReason) {
    this.$reason.set(reason);
    if (reason === 'OTHER') setTimeout(() => document.getElementById('dismiss-note')?.focus());
  }

  protected confirm() {
    const reason = this.$reason();
    if (!reason || !this.$ready()) return;
    this.confirmed.emit({ reason, note: this.$note().trim() || null });
  }
}
