import { Routes } from '@angular/router';
import { tenantGuard } from 'src/app/core';
import { AlarmComponent } from './pages/alarm/alarm.component';
import { EnRouteComponent } from './pages/en-route/en-route.component';

/** Alarma del voluntario (M4 · contrato 08): pantalla completa, sin el marco de la app. */
const routes: Routes = [
  {
    path: '',
    canActivate: [tenantGuard],
    children: [
      { path: ':alertId', component: AlarmComponent },
      { path: ':alertId/en-route', component: EnRouteComponent },
      { path: '**', redirectTo: '/home' },
    ],
  },
];

export default routes;
