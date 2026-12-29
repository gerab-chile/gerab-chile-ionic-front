import { registerPullToRefresh } from 'src/app/core/services/pull-to-refresh';
import { ChangeDetectionStrategy, Component, effect, inject, input, signal, untracked } from '@angular/core';
import { finalize } from 'rxjs';
import { RouterLink } from '@angular/router';
import { ButtonComponent, FormSkeletonComponent, IconComponent, NoticeComponent } from 'src/ui';
import { CompanyApi, errorText, MyIncidentDetail } from '../../data-access';
import { MyIncidentDetailComponent } from '../../ui/my-incident-detail.component';

/** Detalle de solo lectura de una emergencia (contrato 14). 404 si mi compañía no fue y yo no respondí. */
@Component({
  selector: 'app-incident',
  imports: [RouterLink, ButtonComponent, IconComponent, NoticeComponent, FormSkeletonComponent, MyIncidentDetailComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'grid items-start gap-3.5 @4xl:grid-cols-2' },
  template: `
    <a app-button variant="text" routerLink="/incidents" class="col-span-full -ml-2 self-start justify-self-start">
      <app-icon name="arrow-left" [size]="20" />
      Emergencias
    </a>
    @if ($incident(); as incident) {
      @if (incident.massCasualty?.active) {
        <!-- Contrato 68: víctimas múltiples activo en esta emergencia; el triage START. -->
        <app-notice class="col-span-full" variant="critical" icon="ambulance" title="Víctimas múltiples">
          El triage START está activo en esta emergencia.
          <a app-button actions [routerLink]="['/triage', incident.incidentId]">
            <app-icon name="scan-qr-code" [size]="20" />
            Triage
          </a>
        </app-notice>
      }
      <app-my-incident-detail [incident]="incident" />
    } @else if ($error(); as error) {
      <app-notice class="col-span-full" [variant]="error.offline ? 'warning' : 'info'">{{ error.text }}</app-notice>
    } @else {
      <app-form-skeleton class="col-span-full" fields="5" label="Cargando la emergencia…" />
    }
  `,
})
export class IncidentComponent {
  readonly #api = inject(CompanyApi);

  /** De la ruta `incidents/:incidentId`. */
  readonly incidentId = input.required<string>();

  protected readonly $incident = signal<MyIncidentDetail | null>(null);
  protected readonly $error = signal<{ text: string; offline: boolean } | null>(null);

  constructor() {
    effect(() => {
      const id = this.incidentId();
      this.$incident.set(null);
      untracked(() => this.#load(id));
    });
    registerPullToRefresh(() => new Promise<void>((done) => this.#load(this.incidentId(), done)));
  }

  #load(id: string, done?: () => void) {
    this.$error.set(null);
    this.#api
      .incident(id)
      .pipe(finalize(() => done?.()))
      .subscribe({ next: (incident) => this.$incident.set(incident), error: (error) => this.$error.set(errorText(error)) });
  }
}
