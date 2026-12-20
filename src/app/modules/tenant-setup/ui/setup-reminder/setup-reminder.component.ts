import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ButtonComponent, IconComponent, NoticeComponent } from 'src/ui';
import { SetupAccess } from '../../data-access/setup-access';
import { SetupProgressService } from '../../data-access/setup-progress.service';
import { setupStepLink } from '../../data-access/setup-steps';

/**
 * Aviso de Inicio mientras la puesta en marcha no termina (T-157): «Te faltan 2 pasos para que tu cuerpo quede
 * operando», con «Seguir» a la primera pantalla pendiente, para quien administra el cuerpo. A quien le asignaron un
 * paso (push `TENANT_SETUP`), «Te asignaron “Cargos y permisos”». Al crearse pide el avance (`GET /tenant-setup`);
 * sin permiso ni pasos asignados responde 403 y no se muestra nada.
 */
@Component({
  selector: 'app-setup-reminder',
  imports: [RouterLink, NoticeComponent, ButtonComponent, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    @for (page of progress.$myPendingSteps(); track page.slug) {
      <app-notice class="@2xl:col-span-full" variant="info" [title]="'Te asignaron «' + page.label + '» en la puesta en marcha'">
        Te lo pidieron para que el cuerpo quede operando.
        <a app-button actions variant="outline" [routerLink]="link(page.slug)">
          Abrir el paso
          <app-icon name="chevron-right" [size]="18" [strokeWidth]="2.4" />
        </a>
      </app-notice>
    }
    @if ($canManage() && progress.$pendingStages(); as pending) {
      <app-notice class="@2xl:col-span-full" variant="info" [title]="pending === 1 ? 'Te falta 1 paso para que tu cuerpo quede operando' : 'Te faltan ' + pending + ' pasos para que tu cuerpo quede operando'">
        La puesta en marcha guarda lo que llevas. Sigue donde quedaste.
        <a app-button actions variant="outline" [routerLink]="progress.$resumeLink()">
          Seguir con la puesta en marcha
          <app-icon name="chevron-right" [size]="18" [strokeWidth]="2.4" />
        </a>
      </app-notice>
    }
  `,
})
export class SetupReminderComponent {
  readonly progress = inject(SetupProgressService);
  readonly #access = inject(SetupAccess);
  protected readonly $canManage = computed(() => this.#access.canManageSettings());
  protected readonly link = setupStepLink;
}
