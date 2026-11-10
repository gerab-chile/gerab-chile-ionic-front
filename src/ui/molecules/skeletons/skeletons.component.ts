import { booleanAttribute, ChangeDetectionStrategy, Component, computed, input, numberAttribute } from '@angular/core';
import { SkeletonComponent } from '../../atoms';

/** Anchos que se repiten para que las líneas no se vean todas iguales. */
const WIDTHS = ['w-3/4', 'w-1/2', 'w-2/3', 'w-5/6', 'w-2/5', 'w-3/5'];
const range = (count: number) => Array.from({ length: count }, (_, index) => index);
const width = (index: number) => WIDTHS[index % WIDTHS.length]!;

/*
 * Esqueletos de carga con la forma de cada vista (docs/diseno/componentes.md · «Mientras carga»). Todos anuncian
 * «Cargando…» al lector de pantalla una sola vez (`role="status"`) y ocultan los bloques grises. El latido se apaga con
 * «reducir movimiento» (`app-skeleton`).
 */

/** Una tabla: encabezado y filas, dentro de la misma tarjeta que `app-table-card`. */
@Component({
  selector: 'app-table-skeleton',
  imports: [SkeletonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'bg-card border-border rounded-card block overflow-hidden border', role: 'status' },
  template: `
    <span class="sr-only">{{ $label() }}</span>
    <div class="border-border grid gap-4 border-b px-5 py-4" [style.grid-template-columns]="$template()">
      @for (column of $cols(); track column) {
        <app-skeleton size="text" class="w-1/2" />
      }
    </div>
    @for (row of $rowList(); track row) {
      <div class="border-border grid items-center gap-4 border-b px-5 py-4 last:border-b-0" [style.grid-template-columns]="$template()">
        @for (column of $cols(); track column) {
          <app-skeleton size="text" [class]="column === 0 ? 'w-2/3' : width(row + column)" />
        }
      </div>
    }
  `,
})
export class TableSkeletonComponent {
  readonly $rows = input(6, { alias: 'rows', transform: numberAttribute });
  readonly $columns = input(5, { alias: 'columns', transform: numberAttribute });
  readonly $label = input('Cargando…', { alias: 'label' });

  protected readonly width = width;
  protected readonly $rowList = computed(() => range(this.$rows()));
  protected readonly $cols = computed(() => range(this.$columns()));
  protected readonly $template = computed(() => `repeat(${this.$columns()}, minmax(0, 1fr))`);
}

/** Una lista: cada fila con un cuadro de ícono (opcional), título, detalle y una acción a la derecha (opcional). */
@Component({
  selector: 'app-list-skeleton',
  imports: [SkeletonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col', role: 'status' },
  template: `
    <span class="sr-only">{{ $label() }}</span>
    @for (row of $rowList(); track row) {
      <div class="border-border flex items-center gap-3 py-3" [class.border-t]="row > 0">
        @if ($icon()) {
          <app-skeleton size="sm" shape="tile" class="w-10 shrink-0" />
        }
        <div class="flex grow flex-col gap-2">
          <app-skeleton size="text" [class]="width(row)" />
          <app-skeleton size="text" [class]="row % 2 ? 'w-1/3' : 'w-1/2'" />
        </div>
        @if ($action()) {
          <app-skeleton size="text" class="w-16 shrink-0" />
        }
      </div>
    }
  `,
})
export class ListSkeletonComponent {
  readonly $rows = input(4, { alias: 'rows', transform: numberAttribute });
  readonly $icon = input(false, { alias: 'icon', transform: booleanAttribute });
  readonly $action = input(false, { alias: 'action', transform: booleanAttribute });
  readonly $label = input('Cargando…', { alias: 'label' });

  protected readonly width = width;
  protected readonly $rowList = computed(() => range(this.$rows()));
}

/** Un formulario: etiqueta y campo por cada uno (un campo largo opcional al inicio). */
@Component({
  selector: 'app-form-skeleton',
  imports: [SkeletonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-5', role: 'status' },
  template: `
    <span class="sr-only">{{ $label() }}</span>
    @for (field of $fieldList(); track field) {
      <div class="flex flex-col gap-2">
        <app-skeleton size="text" [class]="field % 2 ? 'w-1/3' : 'w-1/4'" />
        <app-skeleton [size]="field === 0 && $long() ? 'lg' : 'md'" />
      </div>
    }
  `,
})
export class FormSkeletonComponent {
  readonly $fields = input(4, { alias: 'fields', transform: numberAttribute });
  /** El primer campo es un texto largo. */
  readonly $long = input(false, { alias: 'long', transform: booleanAttribute });
  readonly $label = input('Cargando…', { alias: 'label' });

  protected readonly $fieldList = computed(() => range(this.$fields()));
}

/** Cifras en cuadros (`app-stat`): una cifra y su etiqueta. */
@Component({
  selector: 'app-stats-skeleton',
  imports: [SkeletonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'grid gap-2', role: 'status', '[style.grid-template-columns]': '$template()' },
  template: `
    <span class="sr-only">{{ $label() }}</span>
    @for (stat of $statList(); track stat) {
      <div class="bg-background flex flex-col gap-2 rounded-xl p-2.5">
        <app-skeleton size="xs" class="w-2/3" />
        <app-skeleton size="text" class="w-1/2" />
      </div>
    }
  `,
})
export class StatsSkeletonComponent {
  readonly $count = input(3, { alias: 'count', transform: numberAttribute });
  readonly $columns = input(3, { alias: 'columns', transform: numberAttribute });
  readonly $label = input('Cargando…', { alias: 'label' });

  protected readonly $statList = computed(() => range(this.$count()));
  protected readonly $template = computed(() => `repeat(${this.$columns()}, minmax(0, 1fr))`);
}

/** Un gráfico: columnas de distinta altura, o una banda para una línea. */
@Component({
  selector: 'app-chart-skeleton',
  imports: [SkeletonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-1.5', role: 'status' },
  template: `
    <span class="sr-only">{{ $label() }}</span>
    <div class="border-border flex items-end gap-2 border-b px-1" [style.height.rem]="$height()">
      @if ($kind() === 'columns') {
        @for (bar of bars; track $index) {
          <div class="bg-muted flex-1 animate-pulse rounded-t motion-reduce:animate-none" [style.height.%]="bar"></div>
        }
      } @else {
        <app-skeleton size="text" class="w-full self-center" />
      }
    </div>
    <div class="flex gap-2">
      @for (bar of bars; track $index) {
        <app-skeleton size="text" class="flex-1" />
      }
    </div>
  `,
})
export class ChartSkeletonComponent {
  readonly $kind = input<'columns' | 'line'>('columns', { alias: 'kind' });
  readonly $height = input(9, { alias: 'height' });
  readonly $label = input('Cargando el gráfico…', { alias: 'label' });

  protected readonly bars = [55, 80, 40, 65, 90, 50];
}

/** Una tarjeta con título y líneas de texto (detalle, resumen, aviso). */
@Component({
  selector: 'app-card-skeleton',
  imports: [SkeletonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'bg-card border-border rounded-card flex flex-col gap-3 border p-4', role: 'status' },
  template: `
    <span class="sr-only">{{ $label() }}</span>
    <app-skeleton size="xs" class="w-2/5" />
    @for (line of $lineList(); track line) {
      <app-skeleton size="text" [class]="width(line)" />
    }
  `,
})
export class CardSkeletonComponent {
  readonly $lines = input(3, { alias: 'lines', transform: numberAttribute });
  readonly $label = input('Cargando…', { alias: 'label' });

  protected readonly width = width;
  protected readonly $lineList = computed(() => range(this.$lines()));
}

/** Todo lo de carga en un import: `imports: [...SKELETONS]` (incluye el bloque suelto `app-skeleton`). */
export const SKELETONS = [SkeletonComponent, TableSkeletonComponent, ListSkeletonComponent, FormSkeletonComponent, StatsSkeletonComponent, ChartSkeletonComponent, CardSkeletonComponent] as const;
