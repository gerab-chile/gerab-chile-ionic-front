import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/**
 * Decisión con consecuencias (docs/diseno/componentes.md): título + texto + selección. Va sobre un <label> con el
 * `input[app-radio]` proyectado, así todo el recuadro es el área táctil y el lector de pantalla lee la opción completa.
 * <label app-option-card heading="…" description="…"><input app-radio type="radio" … /></label>
 */
@Component({
  selector: 'label[app-option-card]',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class:
      'rounded-tile border-field-border bg-card has-checked:border-primary has-checked:bg-primary-muted min-h-touch flex cursor-pointer items-start gap-3.5 border p-4',
  },
  template: `
    <span class="pt-0.5"><ng-content /></span>
    <span class="flex flex-col gap-1">
      <span class="text-body-lg font-bold">{{ $heading() }}</span>
      <span class="text-body text-muted-foreground">{{ $description() }}</span>
    </span>
  `,
})
export class OptionCardComponent {
  readonly $heading = input.required<string>({ alias: 'heading' });
  readonly $description = input<string>('', { alias: 'description' });
}
