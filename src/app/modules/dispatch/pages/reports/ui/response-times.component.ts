import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { IconComponent } from 'src/ui';
import { segmentDuration, SEGMENTS, SegmentSummary } from '../../../data-access';

/**
 * Tiempos clave contra la meta del cuerpo (lienzo `16-PostEmergencia`, contrato 12): una barra por tramo con el
 * promedio, la mediana y cuántas emergencias entran. La línea vertical es la meta; sobre la meta, la barra va en rojo y
 * dice «sobre la meta» (el estado no va solo por color). Sin meta, solo los tiempos.
 */
@Component({
  selector: 'app-response-times',
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-3' },
  styles: `
    @keyframes bar-grow {
      from {
        transform: scaleX(0);
      }
    }
    .fill {
      transform-origin: left;
      animation: bar-grow 800ms cubic-bezier(0.22, 1, 0.36, 1) both;
    }
    @media (prefers-reduced-motion: reduce) {
      .fill {
        animation: none;
      }
    }
  `,
  template: `
    <ul class="flex flex-col gap-4" aria-label="Tiempos clave">
      @for (row of $rows(); track row.segment + '|' + row.averageSeconds + '|' + row.count; let i = $index) {
        <li class="flex flex-col gap-1.5">
          <div class="flex items-baseline justify-between gap-3">
            <span class="text-body">{{ row.label }}</span>
            <span class="text-body-lg flex items-center gap-1 font-mono" [class]="row.overTarget ? 'text-destructive' : ''">
              @if (row.overTarget) {
                <app-icon name="triangle-alert" [size]="16" />
              }
              {{ segmentDuration(row.averageSeconds) }}
            </span>
          </div>
          <span class="bg-muted relative block h-3 rounded-full" aria-hidden="true">
            @if (row.averageSeconds !== null) {
              <span class="fill absolute inset-y-0 left-0 rounded-full" [class]="row.overTarget ? 'bg-destructive' : 'bg-success'" [style.width.%]="row.barPercent" [style.animation-delay.ms]="i * 80"></span>
            }
            @if (row.targetPercent !== null) {
              <span class="bg-foreground absolute -inset-y-1 w-0.5" [style.left.%]="row.targetPercent"></span>
            }
          </span>
          <span class="text-caption text-muted-foreground">{{ row.detail }}</span>
        </li>
      }
    </ul>
    <p class="text-caption text-muted-foreground">
      Promedio de cada tramo; debajo, la mediana y cuántas emergencias entran. La línea vertical es la meta del cuerpo. Los tiempos salen de la bitácora, igual que en el parte.
    </p>
  `,
})
export class ResponseTimesComponent {
  readonly $segments = input.required<readonly SegmentSummary[]>({ alias: 'segments' });

  protected readonly segmentDuration = segmentDuration;
  protected readonly $rows = computed(() =>
    SEGMENTS.map((meta) => {
      const summary = this.$segments().find((segment) => segment.segment === meta.segment);
      const average = summary?.averageSeconds ?? null;
      const target = summary?.targetSeconds ?? null;
      // La escala deja la meta en un 70 % del ancho cuando el promedio no la pasa.
      const scale = Math.max(average ?? 0, target ? target / 0.7 : 0, 1);
      const count = summary?.count ?? 0;
      const parts = [
        `mediana ${segmentDuration(summary?.medianSeconds ?? null)}`,
        `${count} ${count === 1 ? 'emergencia' : 'emergencias'}`,
        target !== null ? (summary?.overTarget ? 'sobre la meta' : `meta ${segmentDuration(target)}`) : null,
      ];
      return {
        segment: meta.segment,
        label: summary?.label || meta.label,
        averageSeconds: average,
        targetSeconds: target,
        overTarget: !!summary?.overTarget,
        barPercent: average === null ? 0 : Math.min(100, (average / scale) * 100),
        targetPercent: target === null ? null : Math.min(100, (target / scale) * 100),
        detail: parts.filter(Boolean).join(' · '),
        count,
      };
    }),
  );
}
