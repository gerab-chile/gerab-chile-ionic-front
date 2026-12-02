import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { ChipComponent } from '../../atoms/chip';
import { IconComponent } from '../../atoms/icon';

/** Cómo quedó la opción en la revisión de una evaluación (contrato 49). */
export type AnswerVerdict = 'correct' | 'wrong' | 'missed' | null;

/**
 * Una opción de respuesta de una evaluación (contrato 49): toda la tarjeta es el área táctil, sobre un radio (una
 * correcta, verdadero o falso) o una casilla nativa (varias correctas), así funcionan el teclado y el lector de
 * pantalla. Elegida: borde y fondo de marca. En la revisión: «Correcta», «Tu respuesta» (incorrecta) o «Era correcta»,
 * siempre con texto e ícono.
 */
@Component({
  selector: 'app-answer-option',
  imports: [ChipComponent, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex' },
  template: `
    <label
      class="rounded-tile min-h-touch has-focus-visible:outline-foreground flex grow cursor-pointer items-center gap-3.5 border-2 p-4 has-disabled:cursor-default has-focus-visible:outline-2 has-focus-visible:outline-offset-2"
      [class]="frame()">
      <input
        class="peer sr-only"
        [type]="$multiple() ? 'checkbox' : 'radio'"
        [name]="$name()"
        [checked]="$checked()"
        [disabled]="$disabled()"
        (change)="changed.emit($any($event.target).checked)" />
      <span
        class="border-muted-foreground peer-checked:border-primary text-primary-foreground peer-checked:bg-primary flex size-6 shrink-0 items-center justify-center border-2"
        [class]="$multiple() ? 'rounded-md' : 'rounded-full'"
        aria-hidden="true">
        @if ($checked()) {
          @if ($multiple()) {
            <app-icon name="check" [size]="15" [strokeWidth]="3" />
          } @else {
            <span class="bg-primary-foreground size-2.5 rounded-full"></span>
          }
        }
      </span>
      <span class="text-body-lg grow">{{ $text() }}</span>
      @switch ($verdict()) {
        @case ('correct') {
          <app-chip variant="success"><app-icon name="circle-check" [size]="14" />Correcta</app-chip>
        }
        @case ('wrong') {
          <app-chip variant="critical"><app-icon name="x" [size]="14" />Tu respuesta</app-chip>
        }
        @case ('missed') {
          <app-chip variant="success"><app-icon name="check" [size]="14" />Era correcta</app-chip>
        }
      }
    </label>
  `,
})
export class AnswerOptionComponent {
  readonly $text = input.required<string>({ alias: 'text' });
  /** El grupo de la pregunta (para los radios). */
  readonly $name = input.required<string>({ alias: 'name' });
  readonly $multiple = input(false, { alias: 'multiple' });
  readonly $checked = input(false, { alias: 'checked' });
  readonly $disabled = input(false, { alias: 'disabled' });
  readonly $verdict = input<AnswerVerdict>(null, { alias: 'verdict' });
  readonly changed = output<boolean>();

  /** En la revisión manda el resultado, no la marca de «elegida». */
  readonly $review = input(false, { alias: 'review' });

  protected readonly frame = computed(() => {
    if (!this.$review()) return 'border-field-border bg-card has-checked:border-primary has-checked:bg-primary-muted';
    const verdict = this.$verdict();
    return verdict === 'correct' ? 'border-success bg-success-muted' : verdict === 'missed' ? 'border-success bg-card' : verdict === 'wrong' ? 'border-accent bg-card' : 'border-field-border bg-card';
  });
}
