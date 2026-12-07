import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { AccessService, PERMISSIONS } from 'src/app/core/permissions';
import { CommandSettingsSectionComponent } from 'src/app/modules/tenant-setup/pages/codes-step/command-settings-section.component';
import { HeadingComponent } from 'src/ui';

/**
 * «Mando en la emergencia» en Administración: la misma sección del paso «Claves y tipos de emergencia» (contratos 33, 53
 * y 54: SCI, equipos del mando, relevo y logística), sin entrar al asistente de configuración.
 */
@Component({
  selector: 'app-command-admin',
  imports: [CommandSettingsSectionComponent, HeadingComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex max-w-3xl flex-col gap-3.5' },
  template: `
    <h1 app-heading>Mando en la emergencia</h1>
    <app-command-settings-section [canManage]="$canManage()" />
  `,
})
export class CommandAdminComponent {
  readonly #access = inject(AccessService);
  protected readonly $canManage = computed(() => this.#access.can(PERMISSIONS.TENANT_SETTINGS.MANAGE));
}
