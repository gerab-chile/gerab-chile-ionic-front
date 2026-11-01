import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { IconComponent } from '../../atoms';

/**
 * Barra superior de las pantallas de tarea.
 * iOS: «‹ Volver» en rojo, título centrado y acción de texto. Android y web: flecha, título a la izquierda.
 * La acción de la derecha va como contenido: <button action …>Bitácora</button>.
 */
@Component({
  selector: 'app-top-bar',
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'pt-safe block shrink-0 bg-background ios:border-b ios:border-border' },
  template: `
    <div class="ios:h-11 ios:px-2 flex h-16 items-center gap-1.5 px-1">
      <div class="ios:flex-1 ios:basis-0 flex">
      @if ($backLabel() !== null) {
        <button
          type="button"
          class="ios:text-accent ios:text-body-lg ios:w-auto ios:justify-start flex size-touch items-center justify-center"
          [attr.aria-label]="'Volver a ' + $backLabel()"
          (click)="$back.emit()">
          <app-icon class="ios:hidden" name="arrow-left" />
          <app-icon class="material:hidden" name="chevron-left" [size]="28" [strokeWidth]="2.4" />
          <span class="material:hidden">{{ $backLabel() }}</span>
        </button>
      }
      </div>
      <h1 class="ios:text-body-lg ios:font-bold ios:text-center material:grow truncate text-2xl">{{ $title() }}</h1>
      <div class="ios:flex-1 ios:basis-0 ios:text-accent ios:text-body-lg flex items-center justify-end"><ng-content select="[action]" /></div>
    </div>
  `,
})
export class TopBarComponent {
  readonly $title = input.required<string>({ alias: 'title' });
  /** Texto del botón volver en iOS («Inicio»). null = sin botón. */
  readonly $backLabel = input<string | null>(null, { alias: 'backLabel' });
  readonly $back = output<void>({ alias: 'back' });
}
