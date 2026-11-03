import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ButtonComponent, HeadingComponent, IconComponent, NoticeComponent, SectionLabelComponent, TplSetupWizardComponent } from 'src/ui';
import { nextSetupStep, previousSetupStep, SETUP_STEPS, SetupProgressService, SetupStepSlug, setupStepLink } from '../../data-access';

/**
 * Pasos de «Configura el cuerpo» que el backend todavía no tiene (compañías, carros, voluntarios, claves):
 * explica qué traerán y deja seguir. Contrato pedido: 02-tenant-setup (SOLICITADO).
 */
@Component({
  selector: 'app-upcoming-step',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, TplSetupWizardComponent, HeadingComponent, IconComponent, NoticeComponent, SectionLabelComponent, ButtonComponent],
  template: `
    <app-tpl-setup-wizard [title]="$title()" [steps]="$steps()">
      <div class="flex flex-col gap-1.5">
        <h2 app-heading level="alarm-title">{{ $step().label }}</h2>
        <p class="text-body-lg text-muted-foreground max-w-2xl">{{ $step().upcoming?.intro }}</p>
      </div>

      <app-notice class="max-w-2xl" variant="info" title="Llega en la próxima etapa de GERAB">
        Por ahora puedes saltar este paso. Cuando esté listo, aparecerá aquí mismo y podrás volver desde el menú de tu cuenta.
      </app-notice>

      <ul class="flex max-w-2xl flex-col gap-3">
        @for (item of $step().upcoming?.items; track item) {
          <li class="text-body-lg flex gap-3">
            <app-icon class="text-muted-foreground mt-0.5" name="check" [size]="20" />
            {{ item }}
          </li>
        }
      </ul>

      <ng-container tplFooter>
        @if ($previous(); as previous) {
          <a app-button variant="outline" [routerLink]="previous">Atrás</a>
        }
        <p class="text-body text-muted-foreground grow">Puedes volver a este paso cuando quieras.</p>
        <a app-button size="lg" [routerLink]="$next()">
          Saltar por ahora
          <app-icon name="chevron-right" [size]="20" [strokeWidth]="2.4" />
        </a>
      </ng-container>

      <ng-container tplAside>
        <app-section-label>Así se usa</app-section-label>
        <p class="text-body">{{ $step().upcoming?.aside }}</p>
      </ng-container>
    </app-tpl-setup-wizard>
  `,
})
export class UpcomingStepComponent {
  readonly #progress = inject(SetupProgressService);

  /** Viene de `data.step` de la ruta (withComponentInputBinding). */
  readonly $slug = input.required<SetupStepSlug>({ alias: 'step' });
  readonly $step = computed(() => SETUP_STEPS.find((step) => step.slug === this.$slug())!);
  readonly $steps = computed(() => this.#progress.steps(this.$slug()));
  readonly $title = computed(() => `Configura ${this.#progress.$tenantName() ?? 'tu cuerpo'}`);
  readonly $previous = computed(() => {
    const previous = previousSetupStep(this.$slug());
    // El paso 1 ya quedó cerrado: «Atrás» no vuelve a él.
    return previous && previous !== 'details' ? setupStepLink(previous) : null;
  });
  readonly $next = computed(() => {
    const next = nextSetupStep(this.$slug());
    return next ? setupStepLink(next) : '/home';
  });
}
