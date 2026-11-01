import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { Citation } from '../../data-access';

/** Próxima citación de la compañía. */
@Component({
  selector: 'app-citation-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'bg-card border-border rounded-card flex items-center gap-3 border p-4 material:border-0 material:shadow-xs' },
  template: `
    @let citation = $citation();
    <span class="bg-background border-border flex h-12 w-11 shrink-0 flex-col items-center justify-center rounded-lg border" aria-hidden="true">
      <span class="text-accent text-micro font-bold">{{ citation.weekday }}</span>
      <span class="font-display text-card-title leading-none font-bold">{{ citation.day }}</span>
    </span>
    <div class="flex flex-col gap-0.5">
      <b class="text-body">{{ citation.title }}</b>
      <span class="text-caption text-muted-foreground">{{ citation.detail }}</span>
    </div>
  `,
})
export class CitationCardComponent {
  readonly $citation = input.required<Citation>({ alias: 'citation' });
}
