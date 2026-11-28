import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { WhoamiService } from 'src/app/core/services/whoami';
import { AuthService } from 'src/app/modules/auth/pages/data-access';
import { IncidentReviewComponent } from 'src/app/shared/reviews';
import { ButtonComponent, CentralHeaderComponent, HeadingComponent, IconComponent } from 'src/ui';
import { centralNavFor } from '../../data-access';

/** La revisión de una emergencia en la central (contrato 39), a dos columnas: lo que GERAB sabe y lo que se escribe. */
@Component({
  selector: 'app-review',
  imports: [ButtonComponent, CentralHeaderComponent, HeadingComponent, IconComponent, IncidentReviewComponent, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'ion-page bg-background text-foreground' },
  template: `
    <app-central-header [tenantName]="$tenantName()" [crestUrl]="$crestUrl()" subtitle="Informes · revisión post-emergencia" [nav]="$central().nav" [homeLink]="$central().homeLink" />
    <div class="min-h-0 flex-1 overflow-y-auto">
      <div class="flex flex-col gap-4 p-5">
        <div class="flex flex-wrap items-center gap-3">
          <a app-button variant="outline" routerLink="/dispatch/reports/reviews">
            <app-icon name="arrow-left" [size]="20" />
            Revisiones
          </a>
          <h1 app-heading>Revisión post-emergencia</h1>
        </div>
        <app-incident-review [incidentId]="incidentId()" />
      </div>
    </div>
  `,
})
export class ReviewComponent {
  readonly #whoami = inject(WhoamiService);
  readonly #auth = inject(AuthService);
  readonly incidentId = input.required<string>();
  readonly $tenantName = computed(() => this.#whoami.$whoami()?.user.tenantName ?? this.#auth.$user()?.tenantName ?? '');
  readonly $crestUrl = computed(() => this.#whoami.$whoami()?.user.tenantLogoUrl ?? null);
  readonly $central = computed(() => centralNavFor(this.#whoami.$permissions()));
}
