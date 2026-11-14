import { booleanAttribute, ChangeDetectionStrategy, Component, input } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { IconComponent, SectionLabelComponent } from '../../atoms';

/**
 * Primeras medidas de la clave (contrato 18): lista numerada que solo se lee. En la tablet en ruta va completa, donde el
 * mockup `tablet-carro-02` pone la tarjeta de ataque; `compact` la pliega (en el lugar, para no tapar la bitácora). Sin
 * medidas no se muestra. `expanded` la deja abierta al aparecer (en el panel del oficial, mientras la emergencia sigue).
 */
@Component({
  selector: 'app-first-actions',
  imports: [NgTemplateOutlet, IconComponent, SectionLabelComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'empty:hidden' },
  template: `
    @if ($actions().length) {
      @if ($compact()) {
        <details class="group" [open]="$expanded()">
          <summary class="min-h-touch active:bg-muted -mx-2 flex cursor-pointer list-none items-center gap-2 rounded-lg px-2">
            <h2 class="grow"><app-section-label>Primeras medidas · {{ $actions().length }}</app-section-label></h2>
            <app-icon name="chevron-down" [size]="18" class="text-muted-foreground transition group-open:rotate-180" />
          </summary>
          <ng-container *ngTemplateOutlet="list" />
        </details>
      } @else {
        <section class="flex flex-col gap-3" aria-labelledby="first-actions-title">
          <h2 id="first-actions-title"><app-section-label>Primeras medidas</app-section-label></h2>
          <ng-container *ngTemplateOutlet="list" />
        </section>
      }
    }

    <ng-template #list>
      <ol class="flex flex-col gap-2.5">
        @for (action of $actions(); track $index) {
          <li class="flex items-start gap-3" [class]="$compact() ? 'text-body' : 'text-body-lg'">
            <span class="bg-muted text-muted-foreground flex size-7 shrink-0 items-center justify-center rounded-full font-mono text-caption" aria-hidden="true">{{ $index + 1 }}</span>
            <span class="pt-0.5">{{ action }}</span>
          </li>
        }
      </ol>
    </ng-template>
  `,
})
export class FirstActionsComponent {
  readonly $actions = input.required<readonly string[]>({ alias: 'actions' });
  readonly $compact = input(false, { alias: 'compact', transform: booleanAttribute });
  readonly $expanded = input(false, { alias: 'expanded', transform: booleanAttribute });
}
