import { inject, Injectable } from '@angular/core';
import { AccessService } from 'src/app/core/permissions';
import { WhoamiService } from 'src/app/core/services/whoami';
import { StationDto } from './operations.models';

/**
 * Quién puede editar cada paso (contrato 02), según `scopedPermissions` de whoami:
 * - compañías, cuarteles, carros y claves: tenant-settings:manage con alcance de cuerpo (TENANT);
 * - voluntarios: personnel:manage en la compañía de la fila (COMPANY), en las compañías del cuartel (STATION) o en todo el cuerpo.
 */
@Injectable({ providedIn: 'root' })
export class SetupAccess {
  readonly #access = inject(AccessService);
  readonly #whoami = inject(WhoamiService);

  #scoped = (permission: string) => (this.#whoami.$whoami()?.scopedPermissions ?? []).filter((p) => p.permission === permission);

  canManageSettings(): boolean {
    return this.#scoped('tenant-settings:manage').some((p) => p.scopeType === 'TENANT');
  }

  /** El backend oculta los datos sensibles de cada fila; esto solo ajusta textos (por ejemplo, buscar por RUT). */
  canSeeSensitive(): boolean {
    return this.#access.can('personnel:see-sensitive');
  }

  /** `stations` permite resolver el alcance de cuartel: vale para las compañías que tienen ese cuartel. */
  canManageFirefighter(companyId: string, stations: readonly StationDto[] = []): boolean {
    return this.#scoped('personnel:manage').some(
      (p) =>
        p.scopeType === 'TENANT' ||
        (p.scopeType === 'COMPANY' && p.scopeId === companyId) ||
        (p.scopeType === 'STATION' && !!stations.find((s) => s.id === p.scopeId)?.companyIds.includes(companyId)),
    );
  }

  canManageAnyFirefighter(): boolean {
    return this.#scoped('personnel:manage').length > 0;
  }
}
