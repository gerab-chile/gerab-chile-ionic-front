import { Routes } from '@angular/router';

/** Aviso a la comunidad (contrato 72): página pública sin sesión, fuera del marco de la app. */
const routes: Routes = [{ path: ':token', loadComponent: () => import('./pages/public-alert/public-alert.component').then((m) => m.PublicCommunityAlertComponent) }];

export default routes;
