import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from 'src/app/modules/auth/pages/data-access';

/** Pantallas de auth: con sesión iniciada se va directo a la app. */
export const guestGuard: CanActivateFn = () => {
  const authService = inject(AuthService);
  const router = inject(Router);

  if (authService.isLogin()) return router.parseUrl('/');

  return true;
};
