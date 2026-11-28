import { booleanAttribute, ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { IconComponent } from '../../atoms';

/**
 * Franja de contingencia (contrato 40): fija arriba en la central, el celular, la tablet y el marcador mientras el
 * cuerpo está en contingencia. Grado en número y texto, motivo y desde cuándo; nunca solo color. En simulacro lo dice
 * en mayúsculas. Con `actionable` es un botón (la central la abre para cambiar el grado o terminarla).
 */
@Component({
  selector: 'app-contingency-banner',
  imports: [IconComponent, NgTemplateOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <ng-template #content>
      <app-icon name="triangle-alert" [size]="$compact() ? 20 : 24" [strokeWidth]="2.4" class="text-warning shrink-0" />
      <span class="flex min-w-0 grow flex-col">
        <span class="text-label font-bold tracking-widest uppercase">{{ $drill() ? 'Simulacro · ' : '' }}Grado {{ $level() }} · {{ $name() }}</span>
        <span class="text-body">{{ $detail() }}</span>
      </span>
      @if ($actionable()) {
        <app-icon name="chevron-right" [size]="20" class="text-muted-foreground shrink-0" />
      }
    </ng-template>
    @if ($actionable()) {
      <button type="button" class="bg-warning-muted border-warning rounded-card min-h-touch flex w-full items-center gap-3 border-2 px-4 py-2.5 text-left" (click)="$open.emit()">
        <ng-container *ngTemplateOutlet="content" />
      </button>
    } @else {
      <p role="status" class="bg-warning-muted border-warning rounded-card flex w-full items-center gap-3 border-2 px-4 py-2.5">
        <ng-container *ngTemplateOutlet="content" />
      </p>
    }
  `,
})
export class ContingencyBannerComponent {
  readonly $level = input.required<number>({ alias: 'level' });
  /** «Contingencia», «Alerta»: el nombre que el cuerpo le dio al grado. */
  readonly $name = input.required<string>({ alias: 'name' });
  /** «Temporal · desde las 14:10». */
  readonly $detail = input.required<string>({ alias: 'detail' });
  readonly $drill = input(false, { alias: 'drill', transform: booleanAttribute });
  readonly $compact = input(false, { alias: 'compact', transform: booleanAttribute });
  readonly $actionable = input(false, { alias: 'actionable', transform: booleanAttribute });
  readonly $open = output<void>({ alias: 'open' });
}
