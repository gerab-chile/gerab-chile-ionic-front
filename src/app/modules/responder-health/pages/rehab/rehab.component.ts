import { ChangeDetectionStrategy, Component, computed, effect, inject, input } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { CompanyApi } from 'src/app/modules/company/data-access';
import { ResponderHealthBoardComponent, ResponderHealthStore } from 'src/app/shared/responder-health';
import { NoticeComponent, TopBarComponent } from 'src/ui';

/**
 * El celular del encargado de rehabilitación (T-153 · contrato 70): la misma lista de la pestaña «Salud» del mando, con
 * «Enviar a rehabilitación», los signos con un toque, la hidratación y la salida, por la cola sin señal. Escribe solo en
 * esta emergencia y mientras sea el encargado (si no, `NOT_REHAB_LEAD`).
 */
@Component({
  selector: 'app-rehab',
  imports: [NoticeComponent, ResponderHealthBoardComponent, TopBarComponent],
  providers: [ResponderHealthStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'ion-page bg-background text-foreground' },
  template: `
    <app-top-bar title="Rehabilitación" backLabel="Inicio" (back)="back()" />
    <div class="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-4">
      <p class="text-body text-muted-foreground">{{ $incidentLine() }}</p>
      @if (store.$forbidden()) {
        <app-notice variant="warning">No estás en esta emergencia o ya no eres el encargado de rehabilitación.</app-notice>
      } @else if (store.$data() && !store.$enabled()) {
        <app-notice variant="info">La rehabilitación no está activa en esta emergencia.</app-notice>
      } @else {
        @if (store.$data() && !store.$data()!.canCommand && !store.$data()!.canSeeVitals) {
          <app-notice variant="info">Solo el encargado de rehabilitación registra aquí. Si te designaron, espera a que llegue el cambio.</app-notice>
        }
        <app-responder-health-board [open]="$open()" [myFirefighterId]="null" />
      }
    </div>
  `,
})
export class RehabComponent {
  readonly #router = inject(Router);
  readonly #company = inject(CompanyApi);
  protected readonly store = inject(ResponderHealthStore);

  /** De la ruta `/rehab/:incidentId`. */
  readonly incidentId = input.required<string>();

  protected readonly incident = rxResource({ params: () => this.incidentId(), stream: ({ params }) => this.#company.incident(params) });
  protected readonly $incidentLine = computed(() => {
    const incident = this.incident.hasValue() ? this.incident.value() : null;
    if (!incident) return 'Emergencia';
    return [incident.type ? `${incident.type.code} · ${incident.type.name}` : `Emergencia ${incident.number}`, incident.address].filter(Boolean).join(' · ');
  });
  protected readonly $open = computed(() => {
    const incident = this.incident.hasValue() ? this.incident.value() : null;
    return !incident || incident.status !== 'CLOSED';
  });

  constructor() {
    effect(() => this.store.connect(this.incidentId()));
  }

  back() {
    void this.#router.navigateByUrl('/home');
  }
}
