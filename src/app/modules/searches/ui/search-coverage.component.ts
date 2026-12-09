import { ChangeDetectionStrategy, Component, computed, input, model, output } from '@angular/core';
import {
  COVERAGE_LEGEND,
  COVERAGE_WINDOW_LABELS,
  coverageStatusText,
  mismatchText,
  SearchCoverage,
  SearchCoverageWindow,
  SECTOR_STATUS_LABELS,
  sectorCoverageDetail,
  SectorCoverage,
} from 'src/app/shared/searches';
import { ChoiceChipComponent, IconComponent, SectionLabelComponent, SegmentedComponent, SegmentedOption } from 'src/ui';

/**
 * «Cobertura» del tablero de la búsqueda (contrato 59): cuánto se recorrió de cada sector junto a la evaluación del jefe
 * de equipo, los sectores marcados cubiertos con poco recorrido, y el mapa de calor (encenderlo, «todo» o «últimas 6
 * horas», y su leyenda). Lo sin recorrer va con trama en el mapa y en la leyenda: no depende del color.
 */
@Component({
  selector: 'app-search-coverage',
  imports: [ChoiceChipComponent, IconComponent, SectionLabelComponent, SegmentedComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-2' },
  template: `
    @let coverage = $coverage();
    <div class="flex flex-wrap items-center gap-2">
      <app-section-label id="search-coverage">Cobertura{{ coverage?.computedAt ? ' · ' + coverage!.totals.pct + ' % recorrido' : '' }}</app-section-label>
      <span class="grow"></span>
      <button app-choice-chip type="button" [selected]="showMap()" [attr.aria-pressed]="showMap()" (click)="showMap.set(!showMap())">Mapa de calor</button>
      <app-segmented class="shrink-0" label="Rango de la cobertura" [options]="windows" [value]="window()" (valueChange)="window.set($event)" />
    </div>
    @if (coverage) {
      <p class="text-caption text-muted-foreground" role="status">{{ status() }}{{ widthText() }}</p>
      @for (sector of $mismatches(); track sector.sectorId) {
        <p class="text-body text-warning flex items-center gap-1.5 font-bold" role="alert"><app-icon name="triangle-alert" [size]="18" />{{ mismatch(sector) }}</p>
      }
      @if (showMap()) {
        <ul class="text-caption flex flex-wrap gap-x-4 gap-y-1" aria-label="Leyenda del mapa de calor">
          @for (item of legend; track item.key) {
            <li class="flex items-center gap-1.5">
              @if (item.hatch) {
                <svg class="text-warning border-border bg-warning-muted size-4 rounded-sm border" viewBox="0 0 16 16" aria-hidden="true">
                  <path d="M-2 6 L6 -2 M-2 14 L14 -2 M6 18 L18 6" stroke="currentColor" stroke-width="2" />
                </svg>
              } @else {
                <span class="border-border size-4 rounded-sm border" [class]="swatch[item.key]" aria-hidden="true"></span>
              }
              {{ item.label }}
            </li>
          }
        </ul>
      }
      @if (coverage.sectors.length) {
        <ul class="flex flex-col" aria-labelledby="search-coverage">
          @for (sector of coverage.sectors; track sector.sectorId) {
            <li>
              <button type="button" class="border-border min-h-touch active:bg-muted flex w-full flex-col items-start border-t py-1.5 text-left" (click)="open.emit(sector.sectorId)">
                <span class="text-body flex w-full items-center gap-2">
                  <b class="font-mono">{{ sector.code }}</b>
                  <span class="bg-muted h-2 min-w-12 grow overflow-hidden rounded-full" aria-hidden="true"><span class="bg-info block h-full" [style.width.%]="sector.pct"></span></span>
                  <b>{{ sector.pct }} %</b>
                </span>
                <span class="text-caption text-muted-foreground">{{ statusLabels[sector.status] }} · {{ detail(sector) }}</span>
              </button>
            </li>
          }
        </ul>
      }
    } @else {
      <p class="text-caption text-muted-foreground" role="status">Cargando la cobertura…</p>
    }
  `,
})
export class SearchCoverageComponent {
  readonly $coverage = input<SearchCoverage | null>(null, { alias: 'coverage' });
  /** El mapa de calor encendido en el mapa de la página. */
  readonly showMap = model(true);
  readonly window = model<SearchCoverageWindow>('ALL');
  /** Tocar un sector abre su hoja. */
  readonly open = output<string>();

  protected readonly legend = COVERAGE_LEGEND;
  protected readonly statusLabels = SECTOR_STATUS_LABELS;
  /** La muestra de la leyenda con el mismo tono y trama del mapa (tokens). */
  protected readonly swatch: Record<string, string> = { one: 'bg-info/40', more: 'bg-success/40' };
  protected readonly windows: SegmentedOption<SearchCoverageWindow>[] = (['ALL', 'LAST_6H'] as const).map((value) => ({ value, label: COVERAGE_WINDOW_LABELS[value] }));
  protected readonly $mismatches = computed(() => (this.$coverage()?.sectors ?? []).filter((sector) => sector.mismatch));
  protected readonly status = computed(() => {
    const coverage = this.$coverage();
    return coverage ? coverageStatusText(coverage) : '';
  });
  protected readonly widthText = computed(() => {
    const sweep = this.$coverage()?.settings.sweepMeters;
    return sweep ? ` · Ancho de barrido: a pie ${sweep.FOOT} m, con perro ${sweep.K9} m.` : '';
  });

  protected detail(sector: SectorCoverage) {
    return sectorCoverageDetail(sector);
  }

  protected mismatch(sector: SectorCoverage) {
    return mismatchText(sector);
  }
}
