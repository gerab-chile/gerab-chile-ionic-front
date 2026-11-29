import { Routes } from '@angular/router';

/** Vista pública de un enlace para instituciones (contrato 43): sin sesión, fuera del marco de la app. */
const routes: Routes = [{ path: ':token', loadComponent: () => import('./pages/public-share/public-share.component').then((m) => m.PublicShareComponent) }];

export default routes;
