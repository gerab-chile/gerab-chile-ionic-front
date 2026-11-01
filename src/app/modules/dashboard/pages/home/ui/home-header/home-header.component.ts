import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { HeadingComponent } from 'src/ui';

/** Saludo del inicio: compañía + «Hola, Pedro». El logo y la campana están en el navbar. */
@Component({
  selector: 'app-home-header',
  imports: [HeadingComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex min-w-0 flex-col' },
  template: `
    <span class="text-micro text-muted-foreground truncate font-bold tracking-wide uppercase">{{ $company() }}</span>
    <h1 app-heading class="truncate">Hola, {{ $firstName() }}</h1>
  `,
})
export class HomeHeaderComponent {
  readonly $company = input.required<string>({ alias: 'company' });
  readonly $firstName = input.required<string>({ alias: 'firstName' });
}
