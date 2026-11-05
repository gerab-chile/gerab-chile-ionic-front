import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { HeadingComponent, NoticeComponent } from 'src/ui';

/**
 * Cabecera de un paso de «Configura el cuerpo» (escritorio-03): título grande, texto y acciones a la derecha.
 * Con `preview`, avisa que la pantalla usa datos de ejemplo hasta que el backend entregue su etapa.
 */
@Component({
  selector: 'app-step-header',
  imports: [HeadingComponent, NoticeComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-4' },
  template: `
    <div class="flex flex-col gap-4 lg:flex-row lg:items-end">
      <div class="flex grow flex-col gap-1.5">
        <h2 app-heading level="alarm-title">{{ $title() }}</h2>
        <p class="text-body-lg text-muted-foreground max-w-2xl">{{ $description() }}</p>
      </div>
      <div class="flex flex-wrap gap-2 empty:hidden lg:shrink-0 lg:flex-nowrap"><ng-content select="[stepActions]" /></div>
    </div>
    @if ($preview()) {
      <app-notice variant="info" title="Vista previa con datos de ejemplo">
        Puedes probar la pantalla, pero los cambios todavía no se guardan en GERAB: se pierden al recargar.
      </app-notice>
    }
  `,
})
export class StepHeaderComponent {
  readonly $title = input.required<string>({ alias: 'title' });
  readonly $description = input<string>('', { alias: 'description' });
  readonly $preview = input<boolean>(false, { alias: 'preview' });
}
