import { booleanAttribute, ChangeDetectionStrategy, Component, computed, ElementRef, input, model, output, viewChild } from '@angular/core';

/**
 * Código de N dígitos (SMS, segundo paso). Es un único <input> real (autocompletado del SMS en iOS y Android,
 * pegar, lector de pantalla) dibujado como casillas.
 */
@Component({
  selector: 'app-otp-input',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'relative block' },
  template: `
    <input
      #field
      class="absolute inset-0 z-10 size-full cursor-text opacity-0"
      type="text"
      inputmode="numeric"
      autocomplete="one-time-code"
      [attr.maxlength]="$length()"
      [attr.aria-label]="$label()"
      [attr.aria-invalid]="$invalid() || null"
      [value]="$value()"
      (input)="onInput($event)"
      (focus)="focused = true"
      (blur)="focused = false" />
    <div class="grid gap-2" [style.grid-template-columns]="'repeat(' + $length() + ', minmax(0, 1fr))'" aria-hidden="true">
      @for (digit of $digits(); track $index) {
        <div
          class="rounded-field bg-card flex h-16 items-center justify-center border border-field-border"
          [class.border-2]="$index === $cursor() && focused"
          [class.border-foreground]="$index === $cursor() && focused"
          [class.border-destructive]="$invalid()">
          <span class="text-status-code font-mono">{{ digit }}</span>
          @if ($index === $cursor() && focused) {
            <span class="bg-primary h-7.5 w-0.5 animate-pulse"></span>
          }
        </div>
      }
    </div>
  `,
})
export class OtpInputComponent {
  readonly $length = input<number>(6, { alias: 'length' });
  readonly $label = input<string>('Código', { alias: 'label' });
  readonly $invalid = input(false, { alias: 'invalid', transform: booleanAttribute });
  readonly $value = model<string>('', { alias: 'value' });
  /** Se emite al completar todos los dígitos. */
  readonly $completed = output<string>({ alias: 'completed' });

  protected focused = false;
  private readonly field = viewChild.required<ElementRef<HTMLInputElement>>('field');

  protected readonly $digits = computed(() => Array.from({ length: this.$length() }, (_, i) => this.$value()[i] ?? ''));
  protected readonly $cursor = computed(() => Math.min(this.$value().length, this.$length() - 1));

  focus() {
    this.field().nativeElement.focus();
  }

  protected onInput(event: Event) {
    const input = event.target as HTMLInputElement;
    const value = input.value.replace(/\D/g, '').slice(0, this.$length());
    input.value = value;
    this.$value.set(value);
    if (value.length === this.$length()) this.$completed.emit(value);
  }
}
