import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

/**
 * Una pregunta del triage START (lámina VictimasTriage): «Paso N», la pregunta en Big Shoulders, la ayuda en una línea y
 * dos botones grandes de 88 px abajo, al alcance del pulgar. Un toque responde; el sí va lleno y el no con borde, así se
 * distinguen sin depender del color.
 */
@Component({
  selector: 'app-start-question',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex grow flex-col gap-3.5' },
  template: `
    <span class="text-caption text-muted-foreground">Paso {{ $step() }}</span>
    <h2 class="font-display text-alarm-title font-bold" aria-live="polite">{{ $question() }}</h2>
    <p class="text-body text-muted-foreground">{{ $help() }}</p>
    <div class="mt-auto grid grid-cols-2 gap-2.5">
      <button type="button" class="bg-foreground text-background rounded-tile text-card-title min-h-22 px-3 font-bold active:brightness-90" (click)="$answer.emit(true)">
        {{ $yes() }}
      </button>
      <button type="button" class="border-foreground text-foreground rounded-tile text-card-title active:bg-muted min-h-22 border-2 px-3 font-bold" (click)="$answer.emit(false)">
        {{ $no() }}
      </button>
    </div>
  `,
})
export class StartQuestionComponent {
  readonly $step = input.required<number>({ alias: 'step' });
  readonly $question = input.required<string>({ alias: 'question' });
  readonly $help = input<string>('', { alias: 'help' });
  readonly $yes = input('Sí', { alias: 'yes' });
  readonly $no = input('No', { alias: 'no' });
  /** true: el botón de la izquierda («Sí», «Más de 30»). */
  readonly $answer = output<boolean>({ alias: 'answer' });
}
