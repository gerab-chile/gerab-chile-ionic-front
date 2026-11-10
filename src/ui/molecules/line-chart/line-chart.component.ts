import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/** Un punto de la línea: su etiqueta en el eje, el valor (null si no hay dato) y cómo se lee en el recuadro. */
export type LinePoint = Readonly<{ label: string; value: number | null; detail?: string }>;

/**
 * Línea de una serie con su meta (tendencia de un tiempo clave mes a mes). La línea aparece de izquierda a derecha al
 * cargar y al cambiar los datos; los puntos sobre la meta van en rojo y más grandes (el estado no va solo por color: el
 * recuadro dice «sobre la meta»). Al pasar el cursor, una guía vertical y el recuadro del mes. Respeta «reducir
 * movimiento». Para el lector de pantalla, una tabla oculta con los mismos datos.
 * <app-line-chart label="Llamado → alarma" [points]="…" [target]="60" targetLabel="Meta 1:00" />
 */
@Component({
  selector: 'app-line-chart',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-1.5' },
  styles: `
    @keyframes line-draw {
      from {
        clip-path: inset(0 100% 0 0);
      }
      to {
        clip-path: inset(0 0 0 0);
      }
    }
    @keyframes dot-in {
      from {
        opacity: 0;
        transform: translate(-50%, -50%) scale(0.4);
      }
    }
    .sweep {
      animation: line-draw 900ms cubic-bezier(0.22, 1, 0.36, 1) both;
    }
    .dot {
      transform: translate(-50%, -50%);
      animation: dot-in 300ms ease-out both;
    }
    .tip,
    .guide {
      transition: opacity 150ms ease-out;
    }
    @media (prefers-reduced-motion: reduce) {
      .sweep,
      .dot {
        animation: none;
      }
      .tip,
      .guide {
        transition: none;
      }
    }
  `,
  template: `
    @for (version of [$points()]; track version) {
      <div class="border-border relative border-b" [style.height.rem]="$height()" aria-hidden="true">
        <svg class="sweep absolute inset-0 size-full overflow-visible" viewBox="0 0 100 100" preserveAspectRatio="none">
          @if ($targetY() !== null) {
            <line x1="0" x2="100" [attr.y1]="$targetY()" [attr.y2]="$targetY()" class="stroke-muted-foreground" stroke-width="1" stroke-dasharray="4 4" vector-effect="non-scaling-stroke" />
          }
          @for (segment of $segments(); track $index) {
            <path class="stroke-chart" [attr.d]="segment" fill="none" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke" />
          }
        </svg>
        @if ($targetY() !== null && $targetLabel()) {
          <span class="text-micro text-muted-foreground absolute right-0 -translate-y-full pb-0.5" [style.top.%]="$targetY()">{{ $targetLabel() }}</span>
        }
        @for (point of $dots(); track point.label; let i = $index) {
          @if (point.y !== null) {
            <span
              class="dot border-card absolute rounded-full border-2"
              [class]="point.over ? 'bg-destructive size-3' : 'bg-chart size-2.5'"
              [style.left.%]="point.x"
              [style.top.%]="point.y"
              [style.animation-delay.ms]="300 + i * 80"></span>
          }
        }
        <div class="absolute inset-0 flex">
          @for (point of $dots(); track point.label) {
            <div class="group relative h-full flex-1">
              <span class="guide bg-border absolute inset-y-0 left-1/2 w-px opacity-0 group-hover:opacity-100"></span>
              <span
                class="tip bg-card border-border text-caption pointer-events-none absolute left-1/2 z-10 -mt-2 -translate-x-1/2 -translate-y-full rounded-lg border px-2 py-1 whitespace-nowrap opacity-0 shadow group-hover:opacity-100"
                [style.top.%]="point.y === null ? 50 : point.y">
                <b>{{ point.label }}</b> · {{ point.detail }}
              </span>
            </div>
          }
        </div>
      </div>
    }
    <div class="text-caption text-muted-foreground flex" aria-hidden="true">
      @for (point of $dots(); track point.label) {
        <span class="flex-1 text-center">{{ point.label }}</span>
      }
    </div>
    <table class="sr-only">
      <caption>{{ $label() }}</caption>
      <tbody>
        @for (point of $dots(); track point.label) {
          <tr><th scope="row">{{ point.label }}</th><td>{{ point.detail }}</td></tr>
        }
      </tbody>
    </table>
  `,
})
export class LineChartComponent {
  readonly $points = input.required<readonly LinePoint[]>({ alias: 'points' });
  /** Nombre del gráfico para el lector de pantalla. */
  readonly $label = input.required<string>({ alias: 'label' });
  /** La meta en las mismas unidades que los valores; null sin meta. */
  readonly $target = input<number | null>(null, { alias: 'target' });
  readonly $targetLabel = input<string | null>(null, { alias: 'targetLabel' });
  /** Alto del área en rem. */
  readonly $height = input(7, { alias: 'height' });

  /** Escala: de 0 al mayor entre los valores y la meta, con aire arriba. */
  readonly #max = computed(() => Math.max(1, this.$target() ?? 0, ...this.$points().map((point) => point.value ?? 0)) * 1.15);
  protected readonly $targetY = computed(() => {
    const target = this.$target();
    return target === null ? null : 100 - (target / this.#max()) * 100;
  });
  protected readonly $dots = computed(() => {
    const points = this.$points();
    const target = this.$target();
    return points.map((point, index) => ({
      ...point,
      detail: point.detail ?? (point.value === null ? 'sin datos' : String(point.value)),
      x: ((index + 0.5) / points.length) * 100,
      y: point.value === null ? null : 100 - (point.value / this.#max()) * 100,
      over: target !== null && point.value !== null && point.value > target,
    }));
  });
  /** Tramos de la línea: un mes sin datos la corta. */
  protected readonly $segments = computed(() => {
    const segments: string[] = [];
    let current: string[] = [];
    for (const dot of this.$dots()) {
      if (dot.y === null) {
        if (current.length > 1) segments.push(current.join(' '));
        current = [];
        continue;
      }
      current.push(`${current.length ? 'L' : 'M'}${dot.x} ${dot.y}`);
    }
    if (current.length > 1) segments.push(current.join(' '));
    return segments;
  });
}
