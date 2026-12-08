import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { WhoamiService } from 'src/app/core/services/whoami';
import { AuthService } from 'src/app/modules/auth/pages/data-access';
import { AfterFireApi, clock, incidentLabel, money, numberText, REPORT_STATUS_LABELS, WildfireReportRow } from 'src/app/shared/after-fire';
import { CentralHeaderComponent, ChipComponent, EmptyStateComponent, HeadingComponent, IconComponent, NoticeComponent, SegmentedComponent, SKELETONS, TplStationScreenComponent } from 'src/ui';
import { centralNavFor } from '../../data-access';
import { ReportsNavComponent } from '../reports/ui/reports-nav.component';

type Filter = 'real' | 'drill';

/**
 * Informes › «Incendios forestales» (contrato 56): cada emergencia con modo forestal, con su superficie, el estado del
 * informe y, cerrado, su total. Abre el informe con sus costos, la impresión, el CSV y la solicitud de reembolso.
 */
@Component({
  selector: 'app-wildfire-reports',
  imports: [...SKELETONS, CentralHeaderComponent, ChipComponent, EmptyStateComponent, HeadingComponent, IconComponent, NoticeComponent, ReportsNavComponent, RouterLink, SegmentedComponent, TplStationScreenComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-tpl-station-screen>
      <app-central-header tplHeader [tenantName]="$tenantName()" [crestUrl]="$crestUrl()" subtitle="Informes · incendios forestales" [nav]="$central().nav" [homeLink]="$central().homeLink" />
      <ng-container tplAside>
        <app-reports-nav />
        <p class="text-body text-muted-foreground">Cada emergencia con modo forestal arma su informe: superficie, horas, agua, material y costos. Quien estuvo a cargo lo cierra después del cierre operativo.</p>
      </ng-container>

      <div class="flex flex-wrap items-center justify-between gap-3">
        <h1 app-heading>Incendios forestales</h1>
        <app-segmented label="Mostrar" [options]="filters" [value]="$filter()" (valueChange)="$filter.set($event)" />
      </div>
      @if (rows.value(); as list) {
        <ul class="flex flex-col gap-2">
          @for (row of list; track row.incidentId) {
            <li>
              <a class="bg-card border-border rounded-card hover:bg-muted flex items-center gap-4 border p-4" [routerLink]="['/dispatch/reports/wildfires', row.incidentId]">
                <span class="text-card-title w-24 shrink-0 font-mono whitespace-nowrap">{{ label(row) }}</span>
                <span class="flex min-w-0 grow flex-col">
                  <span class="text-body-lg font-bold">{{ row.address ?? 'Sin dirección' }}</span>
                  <span class="text-caption text-muted-foreground">{{ when(row.alarmAt) }} · {{ number(row.hectares, 'ha') }}{{ row.totals ? ' · total ' + money(row.totals.total) : '' }}</span>
                </span>
                <app-chip [variant]="row.status === 'CLOSED' ? 'success' : 'warning'"><app-icon [name]="row.status === 'CLOSED' ? 'lock' : 'pencil'" [size]="14" />{{ statusLabels[row.status] }}</app-chip>
                <app-icon name="chevron-right" [size]="20" class="text-muted-foreground shrink-0" />
              </a>
            </li>
          } @empty {
            <app-empty-state icon="flame" title="Sin incendios forestales" [description]="$filter() === 'drill' ? 'Ningún simulacro forestal.' : 'Aquí aparecen las emergencias con modo forestal.'" />
          }
        </ul>
      } @else if (rows.error()) {
        <app-notice variant="warning">No pudimos cargar los informes.</app-notice>
      } @else {
        <app-list-skeleton rows="4" label="Cargando los informes…" />
      }
    </app-tpl-station-screen>
  `,
})
export class WildfireReportsComponent {
  readonly #api = inject(AfterFireApi);
  readonly #whoami = inject(WhoamiService);
  readonly #auth = inject(AuthService);
  protected readonly filters = [
    { value: 'real' as const, label: 'Reales' },
    { value: 'drill' as const, label: 'Simulacros' },
  ];
  protected readonly statusLabels = REPORT_STATUS_LABELS;
  protected readonly money = money;
  protected readonly number = numberText;
  protected readonly when = clock;
  protected readonly $filter = signal<Filter>('real');
  protected readonly rows = rxResource({ params: () => this.$filter(), stream: ({ params }) => this.#api.reports({ isDrill: params === 'drill' }) });
  readonly $tenantName = computed(() => this.#whoami.$whoami()?.user.tenantName ?? this.#auth.$user()?.tenantName ?? '');
  readonly $crestUrl = computed(() => this.#whoami.$whoami()?.user.tenantLogoUrl ?? null);
  readonly $central = computed(() => centralNavFor(this.#whoami.$permissions()));

  protected label(row: WildfireReportRow): string {
    return incidentLabel(row.number, row.isDrill);
  }
}
