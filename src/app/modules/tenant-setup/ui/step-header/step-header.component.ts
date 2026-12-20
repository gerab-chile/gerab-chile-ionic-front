import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { HeadingComponent } from 'src/ui';

/**
 * Cabecera de un paso de «Configura el cuerpo» (escritorio-03): título grande, texto y acciones a la derecha.
 */
@Component({
  selector: 'app-step-header',
  imports: [HeadingComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-4 2xl:flex-row 2xl:items-end' },
  template: `
    <div class="flex grow flex-col gap-1.5">
      <h2 app-heading level="alarm-title">{{ $title() }}</h2>
      <p class="text-body-lg text-muted-foreground max-w-2xl">{{ $description() }}</p>
    </div>
    <div class="flex flex-wrap gap-2 empty:hidden 2xl:shrink-0 2xl:flex-nowrap"><ng-content select="[stepActions]" /></div>
  `,
})
export class StepHeaderComponent {
  readonly $title = input.required<string>({ alias: 'title' });
  readonly $description = input<string>('', { alias: 'description' });
}
