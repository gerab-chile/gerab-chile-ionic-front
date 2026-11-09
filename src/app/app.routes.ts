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
    // Alarma del voluntario: pantalla completa (roja), fuera del marco con menú.
    path: 'alerts',
    canActivate: [authGuard],
    loadChildren: () => import('./modules/alerts/alerts.routes'),
  },
  {
    // Marcador del cuartel: tablet fija vinculada a un cuartel, sin sesión de usuario.
    path: 'kiosk',
    loadChildren: () => import('./modules/kiosk/kiosk.routes'),
  },
  {
    // Tablet del carro: vinculada a un carro, sin sesión de usuario (contrato 10).
    path: 'unit',
    loadChildren: () => import('./modules/unit/unit.routes'),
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
