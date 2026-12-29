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
    // Tablero de una búsqueda de personas (contrato 24): pantalla completa, como la central.
    path: 'search',
    canActivate: [authGuard],
    loadChildren: () => import('./modules/searches/searches.routes'),
  },
  {
    // Alarma del voluntario: pantalla completa (roja), fuera del marco con menú.
    path: 'alerts',
    canActivate: [authGuard],
    loadChildren: () => import('./modules/alerts/alerts.routes'),
  },
  {
    // Triage START de víctimas múltiples (T-150 · contrato 68): pantalla completa, fuera del marco con menú.
    path: 'triage',
    canActivate: [authGuard],
    loadChildren: () => import('./modules/triage/triage.routes'),
  },
  {
    // Celular del encargado de rehabilitación (T-153 · contrato 70): pantalla completa, fuera del marco con menú.
    path: 'rehab',
    canActivate: [authGuard],
    loadChildren: () => import('./modules/responder-health/responder-health.routes').then((m) => m.REHAB_ROUTES),
  },
  {
    // Repetición de una emergencia cerrada (T-155 · contrato 71): pantalla completa, desde la revisión post-emergencia.
    path: 'replay',
    canActivate: [authGuard],
    loadChildren: () => import('./modules/incident-replay/incident-replay.routes'),
  },
  {
    // Celular del oficial a cargo: pantalla completa, fuera del marco con menú (contrato 11).
    path: 'officer',
    canActivate: [authGuard],
    loadChildren: () => import('./modules/officer/officer.routes'),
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
    // Tablet de mando: emparejada al cuerpo, el oficial entra con su nombre y PIN (contrato 37).
    path: 'command',
    loadChildren: () => import('./modules/command/command.routes'),
  },
  {
    // Enlace de solo lectura para instituciones (contrato 43): sin sesión ni cuerpo; cualquiera con el token.
    path: 's',
    loadChildren: () => import('./modules/share/share.routes'),
  },
  {
    // Aviso a la comunidad (contrato 72): sin sesión; la instrucción para los vecinos de la zona, con el token.
    path: 'a',
    loadChildren: () => import('./modules/community-alert/community-alert.routes'),
  },
  {
    // Página para la familia de una búsqueda (contrato 62): sin sesión; solo el estado mínimo, con el token.
    path: 'f',
    loadChildren: () => import('./modules/family/family.routes'),
  },
  {
    // Contrato 53: el jefe de una unidad externa, sin cuenta. Anunciarse con el código de ingreso y su página.
    path: 'x/:code',
    loadComponent: () => import('./modules/external-unit/pages/check-in.component').then((m) => m.ExternalCheckInComponent),
  },
  {
    path: 'u/:token',
    loadComponent: () => import('./modules/external-unit/pages/unit-page.component').then((m) => m.ExternalUnitPageComponent),
  },
  {
    // T-157 · contrato 67: el enlace personal de acceso del voluntario (crear la cuenta o ligarla), sin sesión.
    path: 'acceso/:token',
    loadComponent: () => import('./modules/auth/pages/access-link/access-link.component').then((m) => m.AccessLinkComponent),
  },
  {
    // T-157 · contrato 67: destino del código QR del afiche del cuartel (instalar la app), sin sesión.
    path: 'instalar/:slug',
    loadComponent: () => import('./modules/install/install.component').then((m) => m.InstallComponent),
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
