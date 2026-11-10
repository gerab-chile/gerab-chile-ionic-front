import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { ColumnChartComponent, ColumnPoint, LineChartComponent, LinePoint, SectionLabelComponent } from 'src/ui';
import { MonthTimes, segmentDuration, SEGMENTS } from '../../../data-access';

const MONTHS = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

/**
 * Tendencia de los últimos 6 meses (contrato 12): emergencias por mes en columnas y, en cuatro gráficos chicos (uno por
 * tramo, cada uno en su propia escala porque 6-3 → 6-7 dura veinte veces más que llamado → alarma), el promedio de cada
 * mes contra la meta del cuerpo.
 */
@Component({
  selector: 'app-trend-charts',
  imports: [ColumnChartComponent, LineChartComponent, SectionLabelComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'grid gap-4 xl:grid-cols-[2fr_3fr]' },
  template: `
    <section class="bg-card border-border rounded-card flex flex-col gap-3 border p-4" aria-labelledby="trend-count">
      <h2 id="trend-count"><app-section-label>Emergencias por mes</app-section-label></h2>
      <app-column-chart label="Emergencias por mes, últimos 6 meses" [points]="$counts()" [height]="11" />
    </section>
    <section class="bg-card border-border rounded-card flex flex-col gap-3 border p-4" aria-labelledby="trend-times">
      <h2 id="trend-times"><app-section-label>Tiempos clave · promedio por mes</app-section-label></h2>
      <div class="grid gap-x-5 gap-y-4 sm:grid-cols-2">
        @for (chart of $lines(); track chart.key) {
          <div class="flex flex-col gap-1">
            <p class="text-caption flex items-baseline justify-between gap-2">
              <b>{{ chart.label }}</b>
              <span class="text-muted-foreground font-mono">{{ chart.last }}</span>
            </p>
            <app-line-chart [label]="chart.label + ', promedio por mes'" [points]="chart.points" [target]="chart.target" [targetLabel]="chart.targetLabel" [height]="5" />
          </div>
        }
      </div>
    </section>
  `,
})
export class TrendChartsComponent {
  readonly $trend = input.required<readonly MonthTimes[]>({ alias: 'trend' });

  protected readonly $counts = computed<ColumnPoint[]>(() =>
    this.$trend().map(({ month, times }) => {
      const count = times.segments.find((segment) => segment.segment === 'CALL_TO_ALARM')?.count ?? 0;
      return { label: monthLabel(month), value: count, detail: `${count} ${count === 1 ? 'emergencia' : 'emergencias'}` };
    }),
  );

  protected readonly $lines = computed(() =>
    SEGMENTS.map((meta) => {
      const target = [...this.$trend()].reverse().map(({ times }) => times.segments.find((segment) => segment.segment === meta.segment)?.targetSeconds ?? null).find((value) => value !== null) ?? null;
      const points: LinePoint[] = this.$trend().map(({ month, times }) => {
        const summary = times.segments.find((segment) => segment.segment === meta.segment);
        const value = summary?.averageSeconds ?? null;
        const over = target !== null && value !== null && value > target;
        return {
          label: monthLabel(month),
          value,
          detail: value === null ? 'sin datos' : `${segmentDuration(value)} · ${summary?.count ?? 0} emerg.${over ? ' · sobre la meta' : ''}`,
        };
      });
      const last = [...points].reverse().find((point) => point.value !== null);
      return {
        key: meta.key,
        label: meta.label,
        points,
        target,
        targetLabel: target === null ? null : `meta ${segmentDuration(target)}`,
        last: last ? `${last.label} ${segmentDuration(last.value)}` : '—',
      };
    }),
  );
}

function monthLabel(month: string): string {
  return MONTHS[Number(month.slice(5, 7)) - 1] ?? month;
}
