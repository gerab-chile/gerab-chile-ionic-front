import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { RolesService } from 'src/app/modules/admin/data-access';
import { adminErrorMessage } from 'src/app/modules/admin/shared/admin-error-message';
import {
  ButtonComponent,
  CodeComponent,
  HeadingComponent,
  IconComponent,
  NoticeComponent,
  SectionLabelComponent,
  SkeletonComponent,
  TplSetupWizardComponent,
} from 'src/ui';
import { nextSetupStep, SetupProgressService, setupStepLink } from '../../data-access';
import { StepAssigneeComponent } from '../../ui/step-assignee/step-assignee.component';

/** Paso 5 · Cargos y permisos: muestra los cargos con que nació el cuerpo; se ajustan en Administración › Roles. */
@Component({
  selector: 'app-roles-step',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    StepAssigneeComponent,RouterLink, TplSetupWizardComponent, HeadingComponent, IconComponent, NoticeComponent, SectionLabelComponent, ButtonComponent, CodeComponent, SkeletonComponent],
  template: `
    <app-tpl-setup-wizard title="Puesta en marcha" [subtitle]="$subtitle()" [steps]="$steps()" [substeps]="$substeps()">
      <app-step-assignee tplStepMeta step="ROLES" label="Cargos y permisos" />
      <div class="flex flex-col gap-1.5 md:flex-row md:items-end md:gap-4">
        <div class="flex grow flex-col gap-1.5">
          <h2 app-heading level="alarm-title">Cargos y permisos</h2>
          <p class="text-body-lg text-muted-foreground max-w-2xl">El cuerpo partió con estos cargos. Cada cargo trae sus permisos; quien tenga varios cargos suma los permisos de todos.</p>
        </div>
        <a app-button variant="outline" routerLink="/admin/roles">
          <app-icon name="pencil" [size]="18" />
          Ajustar en Roles
        </a>
      </div>

      @if (roles.error()) {
        <app-notice variant="critical">{{ $error() }}</app-notice>
      } @else {
        <ul class="bg-card border-border rounded-card flex max-w-3xl flex-col border" aria-label="Cargos del cuerpo">
          @if (roles.isLoading()) {
            @for (i of [1, 2, 3, 4]; track i) {
              <li class="border-border flex items-center gap-4 border-t px-4.5 py-3.5 first:border-t-0"><app-skeleton class="w-full max-w-48" /></li>
            }
          } @else {
            @for (role of roles.value(); track role.id) {
              <li class="border-border flex min-h-14 items-center gap-4 border-t px-4.5 py-3 first:border-t-0">
                <span class="text-body-lg grow">{{ role.name }}</span>
                <app-code size="s">{{ role.code }}</app-code>
              </li>
            } @empty {
              <li class="text-body text-muted-foreground px-4.5 py-4">El cuerpo todavía no tiene cargos. Créalos en Administración › Roles.</li>
            }
          }
        </ul>
      }

      <ng-container tplFooter>
        <a app-button variant="outline" routerLink="/tenant-setup/codes">Atrás</a>
        <p class="text-body text-muted-foreground grow">{{ $summary() }}</p>
        <button app-button type="button" size="lg" (click)="continue()">
          Guardar y seguir
          <app-icon name="chevron-right" [size]="20" [strokeWidth]="2.4" />
        </button>
      </ng-container>

      <ng-container tplAside>
        <app-section-label>Así se usa</app-section-label>
        <p class="text-body">Los permisos se asignan al cargo, nunca a la persona. Para dar o quitar un permiso, cambias el cargo y se aplica a todos los que lo tienen.</p>
        <div class="rounded-tile border-border bg-background flex flex-col gap-2 border p-3.5">
          <p class="text-body font-bold">Tú eres Dueño</p>
          <p class="text-body text-muted-foreground">Es el cargo de quien administra el cuerpo. No se puede asignar a otras personas.</p>
        </div>
      </ng-container>
    </app-tpl-setup-wizard>
  `,
})
export class RolesStepComponent {
  readonly #progress = inject(SetupProgressService);
  readonly #router = inject(Router);

  readonly #roles = inject(RolesService);
  readonly roles = rxResource({ stream: () => this.#roles.options() });

  readonly $steps = computed(() => this.#progress.steps('roles'));
  readonly $substeps = computed(() => this.#progress.substeps('roles'));
  readonly $subtitle = this.#progress.$subtitle;
  readonly $error = computed(() => adminErrorMessage(this.roles.error(), 'No pudimos cargar los cargos. Inténtalo de nuevo.'));
  readonly $summary = computed(() => {
    const count = this.roles.value()?.length ?? 0;
    return count === 1 ? '1 cargo · puedes volver a este paso cuando quieras' : `${count} cargos · puedes volver a este paso cuando quieras`;
  });

  continue() {
    this.#progress.markDone('roles');
    this.#router.navigateByUrl(setupStepLink(nextSetupStep('roles')!));
  }
}
