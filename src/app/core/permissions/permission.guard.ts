import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { ToastService } from 'src/ui';
import { WhoamiService } from '../services/whoami';
import { AccessService } from './access.service';

/**
 * Pide un permiso en `route.data.permission`. Espera a whoami si aún no cargó.
 * Sin permiso: aviso y se queda donde está (o va al inicio si se entró directo por URL).
 * Todo inject() va antes del await: después ya no hay contexto de inyección.
 */
export const permissionGuard: CanActivateFn = async (route) => {
  const permission = route.data['permission'] as string | string[] | undefined;
  if (!permission) return true;
  const whoami = inject(WhoamiService);
  const access = inject(AccessService);
  const router = inject(Router);
  const toast = inject(ToastService);

  await whoami.load();
  if (access.can(permission)) return true;
  if (router.navigated) {
    toast.show('No tienes permiso para ver esta pantalla.', 'warning');
    return false;
  }
  return router.parseUrl('/inicio');
};
