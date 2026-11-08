import { Routes } from '@angular/router';
import { authGuard } from './core';

export const routes: Routes = [
  {
    path: 'tenant-setup',
    canActivate: [authGuard],
    loadChildren: () => import('./modules/tenant-setup/tenant-setup.routes'),
  },
  {
    // Central de alarmas: pantalla completa en modo noche, fuera del marco con menú lateral.
    path: 'dispatch',
    canActivate: [authGuard],
    loadChildren: () => import('./modules/dispatch/dispatch.routes'),
  },
  {
    path: '',
    loadChildren: () => import('./modules/layout/layout.routes'),
  },
  {
    path: 'auth',
    loadChildren: () => import('./modules/auth/auth.routes'),
  },
  {
    path: 'errors',
    loadChildren: () => import('./modules/error/error.routes'),
  },
  { path: '**', redirectTo: 'errors/404' },
];
