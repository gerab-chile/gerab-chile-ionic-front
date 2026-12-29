import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { WhoamiService } from 'src/app/core/services/whoami';
import { AuthService } from 'src/app/modules/auth/pages/data-access';
import { ResponderHealthApi } from 'src/app/shared/responder-health';
import { CentralHeaderComponent, DATA_TABLE, FieldComponent, HeadingComponent, NoticeComponent, SelectComponent, SKELETONS, TplStationScreenComponent } from 'src/ui';
import { centralNavFor } from '../../data-access';
import { ReportsNavComponent } from '../reports/ui/reports-nav.component';

type Count = Readonly<{ value: number | null; belowThreshold: boolean }>;
type Indicators = Readonly<{ rotations: Count; averageMinutesBeforeRotation: Count; toEms: Count; highImpactIncidents: Count; offersSent: Count; talkRequests: Count }>;

const COLUMNS: readonly Readonly<{ key: keyof Indicators; label: string; unit?: string }>[] = [
  { key: 'rotations', label: 'Rotaciones a rehabilitación' },
  { key: 'averageMinutesBeforeRotation', label: 'Minutos en la línea antes de rotar', unit: 'min' },
  { key: 'toEms', label: 'Salidas a SAMU' },
  { key: 'highImpactIncidents', label: 'Emergencias de alto impacto' },
  { key: 'offersSent', label: 'Ofertas de contención' },
  { key: 'talkRequests', label: '«Quiero conversar»' },
];

/**
 * Informes › «Salud del bombero» (T-153 · contrato 70, `reports:see`): por año y compañía, sin nombres. Cada cifra bajo 3
 * se muestra «menos de 3» para que no se pueda adivinar quién fue; el promedio se calcula solo con 3 rotaciones o más.
 * Los simulacros no cuentan.
 */
@Component({
  selector: 'app-responder-health-report',
  imports: [...SKELETONS, ...DATA_TABLE, CentralHeaderComponent, FieldComponent, HeadingComponent, NoticeComponent, ReportsNavComponent, SelectComponent, TplStationScreenComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-tpl-station-screen>
      <app-central-header tplHeader [tenantName]="$tenantName()" [crestUrl]="$crestUrl()" subtitle="Informes · salud del bombero" [nav]="$central().nav" [homeLink]="$central().homeLink" />
      <ng-container tplAside>
        <app-reports-nav />
        <p class="text-body text-muted-foreground">Cifras sin nombres. Bajo 3 se muestra «menos de 3» para cuidar la privacidad de cada voluntario. Los simulacros no cuentan.</p>
      </ng-container>

      <div class="flex flex-wrap items-end justify-between gap-3">
        <h1 app-heading>Salud del bombero</h1>
        <app-field label="Año" for="rh-year">
          <select app-select id="rh-year" (change)="$year.set(+$any($event.target).value)">
            @for (year of years; track year) {
              <option [value]="year" [selected]="year === $year()">{{ year }}</option>
            }
          </select>
        </app-field>
      </div>
      @if (report.value(); as data) {
        <div app-table-card>
          <table app-table>
            <thead>
              <tr>
                <th app-th class="whitespace-nowrap">Compañía</th>
                @for (column of columns; track column.key) {
                  <th app-th class="text-right">{{ column.label }}</th>
                }
              </tr>
            </thead>
            <tbody>
              @for (company of data.companies; track company.companyId) {
                <tr app-tr>
                  <td app-td class="whitespace-nowrap">{{ company.companyNumber ? company.companyNumber + 'ª · ' : '' }}{{ company.companyName }}</td>
                  @for (column of columns; track column.key) {
                    <td app-td class="text-right font-mono">{{ text(company[column.key], column.unit) }}</td>
                  }
                </tr>
              }
              <tr app-tr>
                <td app-td class="font-bold whitespace-nowrap">Total del cuerpo</td>
                @for (column of columns; track column.key) {
                  <td app-td class="text-right font-mono font-bold">{{ text(data.total[column.key], column.unit) }}</td>
                }
              </tr>
            </tbody>
          </table>
        </div>
      } @else if (report.error()) {
        <app-notice variant="warning">No pudimos cargar los indicadores.</app-notice>
      } @else {
        <app-table-skeleton [rows]="5" [columns]="7" label="Cargando los indicadores…" />
      }
    </app-tpl-station-screen>
  `,
})
export class ResponderHealthReportComponent {
  readonly #api = inject(ResponderHealthApi);
  readonly #whoami = inject(WhoamiService);
  readonly #auth = inject(AuthService);
  protected readonly columns = COLUMNS;
  readonly #thisYear = new Date().getFullYear();
  protected readonly years = [this.#thisYear, this.#thisYear - 1, this.#thisYear - 2];
  protected readonly $year = signal(this.#thisYear);
  protected readonly report = rxResource({ params: () => this.$year(), stream: ({ params }) => this.#api.report(params) });
  readonly $tenantName = computed(() => this.#whoami.$whoami()?.user.tenantName ?? this.#auth.$user()?.tenantName ?? '');
  readonly $crestUrl = computed(() => this.#whoami.$whoami()?.user.tenantLogoUrl ?? null);
  readonly $central = computed(() => centralNavFor(this.#whoami.$permissions()));

  protected text(count: Count, unit?: string): string {
    // El promedio bajo el umbral es «menos de 3 rotaciones»: no hay cifra que mostrar.
    if (count.belowThreshold || count.value === null) return unit ? 'pocas rotaciones' : 'menos de 3';
    return unit ? `${count.value} ${unit}` : String(count.value);
  }
}
