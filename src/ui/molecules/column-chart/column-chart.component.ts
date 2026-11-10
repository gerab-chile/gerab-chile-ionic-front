import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/** Una columna: su etiqueta en el eje, el valor y cómo se lee en el recuadro (`detail`). */
export type ColumnPoint = Readonly<{ label: string; value: number; detail?: string }>;

/**
 * Gráfico de columnas de una serie (salidas por mes, emergencias por mes). Las columnas crecen desde la base al cargar y
 * al cambiar los datos; al pasar el cursor (o con el foco del teclado) aparece el recuadro con el valor. Respeta «reducir
 * movimiento». Para el lector de pantalla, una tabla oculta con los mismos datos.
 * <app-column-chart label="Emergencias por mes" [points]="…" />
 */
@Component({
  selector: 'app-column-chart',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-1.5' },
  styles: `
    @keyframes column-grow {
      from {
        transform: scaleY(0);
      }
    }
    .column {
      transform-origin: bottom;
      animation: column-grow 700ms cubic-bezier(0.22, 1, 0.36, 1) both;
    }
    .tip {
      transition: opacity 150ms ease-out, translate 150ms ease-out;
    }
    @media (prefers-reduced-motion: reduce) {
      .column {
        animation: none;
      }
      .tip {
        transition: none;
      }
    }
  `,
  template: `
    @for (version of [$points()]; track version) {
      <div class="border-border flex items-end gap-0.5 border-b" [style.height.rem]="$height()" aria-hidden="true">
        @for (bar of $bars(); track bar.label; let i = $index) {
          <div class="group relative flex h-full flex-1 flex-col justify-end px-1">
            <div class="column bg-chart rounded-t transition-opacity group-hover:opacity-80" [style.height.%]="bar.percent" [style.animation-delay.ms]="i * 50"></div>
            <span
              class="tip bg-card border-border text-caption pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 -translate-x-1/2 translate-y-1 rounded-lg border px-2 py-1 whitespace-nowrap opacity-0 shadow group-hover:translate-y-0 group-hover:opacity-100">
              <b>{{ bar.label }}</b> · {{ bar.detail }}
            </span>
          </div>
        }
      </div>
    }
    <div class="text-caption text-muted-foreground flex gap-0.5" aria-hidden="true">
      @for (bar of $bars(); track bar.label) {
        <span class="flex-1 text-center">{{ bar.label }}</span>
      }
    </div>
    <table class="sr-only">
      <caption>{{ $label() }}</caption>
      <tbody>
        @for (bar of $bars(); track bar.label) {
          <tr><th scope="row">{{ bar.label }}</th><td>{{ bar.detail }}</td></tr>
        }
      </tbody>
    </table>
  `,
})
export class ColumnChartComponent {
  readonly $points = input.required<readonly ColumnPoint[]>({ alias: 'points' });
  /** Nombre del gráfico para el lector de pantalla. */
  readonly $label = input.required<string>({ alias: 'label' });
  /** Alto del área en rem. */
  readonly $height = input(9, { alias: 'height' });

  protected readonly $bars = computed(() => {
    const points = this.$points();
    const max = Math.max(1, ...points.map((point) => point.value));
    return points.map((point) => ({ ...point, detail: point.detail ?? String(point.value), percent: (point.value / max) * 100 }));
  });
}
