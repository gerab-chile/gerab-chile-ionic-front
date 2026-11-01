import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { SUPERADMIN_ROLE } from 'src/app/core/permissions/permissions';
import { WhoamiService } from 'src/app/core/services/whoami';
import { AuthService } from 'src/app/modules/auth/pages/data-access';

/** ¿La cuenta ya pertenece a un cuerpo (o es SUPERADMIN, que no tiene)? Sin sesión guardada se pregunta a whoami. */
async function hasTenant(auth: AuthService, whoami: WhoamiService): Promise<boolean> {
  if (auth.$user()?.tenantId) return true;
  const me = await whoami.load();
  return !!me?.user.tenantId || !!me?.roles.some((role) => role.code === SUPERADMIN_ROLE);
}

/** La app necesita un cuerpo: una cuenta recién creada pasa primero por «Configura tu cuerpo». */
export const tenantGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const whoami = inject(WhoamiService);
  const router = inject(Router);
  if (!auth.isLogin()) return router.parseUrl('/auth/sign-in');
  return (await hasTenant(auth, whoami)) || router.parseUrl('/configurar-cuerpo');
};

/** «Configura tu cuerpo» solo para cuentas que todavía no tienen uno. */
export const withoutTenantGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const whoami = inject(WhoamiService);
  const router = inject(Router);
  if (!auth.isLogin()) return router.parseUrl('/auth/sign-in');
  return (await hasTenant(auth, whoami)) ? router.parseUrl('/inicio') : true;
};
