import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { SectionLabelComponent } from 'src/ui';

/** «Instrucciones para el llamante»: las `callerInstructions` de la clave elegida, para leerlas por teléfono. */
@Component({
  selector: 'app-caller-instructions-card',
  imports: [SectionLabelComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'bg-card border-border rounded-card flex flex-col gap-2 border p-4', role: 'region', 'aria-label': 'Instrucciones para el llamante' },
  template: `
    <app-section-label>Instrucciones para el llamante</app-section-label>
    @if ($instructions().length) {
      <ol class="text-body-lg list-decimal pl-5">
        @for (instruction of $instructions(); track $index) {
          <li>{{ instruction }}</li>
        }
      </ol>
    } @else {
      <p class="text-body text-muted-foreground">Esta clave no tiene instrucciones.</p>
    }
  `,
})
export class CallerInstructionsCardComponent {
  readonly $instructions = input.required<readonly string[]>({ alias: 'instructions' });
}
