import { Routes } from '@angular/router';

/** Página para la familia de una búsqueda (contrato 62): sin sesión, fuera del marco de la app. */
const routes: Routes = [{ path: ':token', loadComponent: () => import('./pages/public-family/public-family.component').then((m) => m.PublicFamilyComponent) }];

export default routes;
