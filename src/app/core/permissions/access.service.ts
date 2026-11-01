import { computed, inject, Injectable } from '@angular/core';
import { WhoamiService } from '../services/whoami';
import { SUPERADMIN_ROLE } from './permissions';

/** ¿Puede el usuario hacer X? El SUPERADMIN pasa siempre (igual que el PermissionGuard del backend). */
@Injectable({ providedIn: 'root' })
export class AccessService {
  readonly #whoami = inject(WhoamiService);

  readonly $isSuperadmin = computed(() => this.#whoami.$roles().some((role) => role.code === SUPERADMIN_ROLE));

  can(permission: string | readonly string[], mode: 'any' | 'all' = 'any'): boolean {
    if (this.$isSuperadmin()) return true;
    const owned = this.#whoami.$permissions();
    const list = typeof permission === 'string' ? [permission] : permission;
    return mode === 'all' ? list.every((code) => owned.has(code)) : list.some((code) => owned.has(code));
  }
}
