import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { WhoamiService } from 'src/app/core/services/whoami';
import { AuthService } from 'src/app/modules/auth/pages/data-access';
import { DamagesComponent, WildfireReportComponent } from 'src/app/shared/after-fire';
import { ButtonComponent, CentralHeaderComponent, HeadingComponent, IconComponent, SegmentedComponent } from 'src/ui';
import { centralNavFor } from '../../data-access';

/** El informe de un incendio forestal en Informes (contrato 56), con su catastro de daños de solo lectura. */
@Component({
  selector: 'app-wildfire-report-page',
  imports: [ButtonComponent, CentralHeaderComponent, DamagesComponent, HeadingComponent, IconComponent, RouterLink, SegmentedComponent, WildfireReportComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'ion-page bg-background text-foreground' },
  template: `
    <app-central-header [tenantName]="$tenantName()" [crestUrl]="$crestUrl()" subtitle="Informes · incendio forestal" [nav]="$central().nav" [homeLink]="$central().homeLink" />
    <div class="min-h-0 flex-1 overflow-y-auto">
      <div class="mx-auto flex max-w-4xl flex-col gap-4 p-5">
        <div class="flex flex-wrap items-center gap-3">
          <a app-button variant="outline" routerLink="/dispatch/reports/wildfires"><app-icon name="arrow-left" [size]="20" />Incendios forestales</a>
          <h1 app-heading class="grow">Informe del incendio</h1>
          <app-segmented label="Sección" [options]="tabs" [value]="$tab()" (valueChange)="$tab.set($event)" />
        </div>
        @if ($tab() === 'report') {
          <app-wildfire-report [incidentId]="incidentId()" />
        } @else {
          <app-damages [incidentId]="incidentId()" />
        }
      </div>
    </div>
  `,
})
export class WildfireReportPageComponent {
  readonly #whoami = inject(WhoamiService);
  readonly #auth = inject(AuthService);
  readonly incidentId = input.required<string>();
  protected readonly tabs = [
    { value: 'report' as const, label: 'Informe' },
    { value: 'damages' as const, label: 'Daños' },
  ];
  protected readonly $tab = signal<'report' | 'damages'>('report');
  readonly $tenantName = computed(() => this.#whoami.$whoami()?.user.tenantName ?? this.#auth.$user()?.tenantName ?? '');
  readonly $crestUrl = computed(() => this.#whoami.$whoami()?.user.tenantLogoUrl ?? null);
  readonly $central = computed(() => centralNavFor(this.#whoami.$permissions()));
}
