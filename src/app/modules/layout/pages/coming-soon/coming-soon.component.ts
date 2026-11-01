import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { EmptyStateComponent, HeadingComponent } from 'src/ui';

/** Pestaña que todavía no tiene pantalla. El título y el ícono vienen de la ruta (data). */
@Component({
  selector: 'app-coming-soon',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [HeadingComponent, EmptyStateComponent],
  template: `
    <h1 app-heading>{{ title() }}</h1>
    <app-empty-state [icon]="icon()" title="Disponible pronto" description="Esta sección todavía no está habilitada en tu cuerpo." />
  `,
  host: { class: 'flex flex-col gap-3.5' },
})
export class ComingSoonComponent {
  readonly title = input.required<string>();
  readonly icon = input.required<string>();
}
