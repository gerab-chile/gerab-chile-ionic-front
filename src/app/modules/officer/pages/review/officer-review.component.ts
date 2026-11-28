import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { IncidentReviewComponent } from 'src/app/shared/reviews';
import { TopBarComponent } from 'src/ui';

/**
 * La revisión post-emergencia en el celular del oficial (contrato 39), apilada: nace sola con el cierre operativo y la
 * completa quien estuvo a cargo o quien firma el parte. Le llega «Revisión lista» al cerrar.
 */
@Component({
  selector: 'app-officer-review',
  imports: [IncidentReviewComponent, TopBarComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'ion-page bg-background' },
  template: `
    <app-top-bar title="Revisión post-emergencia" backLabel="Panel" (back)="back()" />
    <div class="flex min-h-0 flex-1 flex-col overflow-y-auto p-4">
      <app-incident-review layout="stacked" [incidentId]="incidentId()" />
    </div>
  `,
})
export class OfficerReviewComponent {
  readonly #router = inject(Router);
  readonly #route = inject(ActivatedRoute);
  readonly incidentId = input.required<string>();

  protected back() {
    void this.#router.navigate(['..'], { relativeTo: this.#route });
  }
}
