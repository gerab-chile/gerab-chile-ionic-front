import { Routes } from '@angular/router';
import { tenantGuard } from 'src/app/core';
import { PERMISSIONS, permissionGuard } from 'src/app/core/permissions';
import { MyHealthComponent } from './pages/my-health/my-health.component';
import { RehabComponent } from './pages/rehab/rehab.component';
import { WellbeingRequestsComponent } from './pages/wellbeing-requests/wellbeing-requests.component';

/** «Mi salud» del voluntario (T-153 · contrato 70): sus mensajes del cuerpo y sus estadías en rehabilitación. */
export const MY_HEALTH_ROUTES: Routes = [{ path: '', component: MyHealthComponent }];

/** «Solicitudes de conversación» del contacto de apoyo (`wellbeing:support`). */
export const WELLBEING_REQUEST_ROUTES: Routes = [
  { path: '', canActivate: [permissionGuard], data: { permission: PERMISSIONS.WELLBEING.SUPPORT }, component: WellbeingRequestsComponent },
];

/** El celular del encargado de rehabilitación: pantalla completa, sin el marco de la app, como el triage. */
export const REHAB_ROUTES: Routes = [
  {
    path: '',
    canActivate: [tenantGuard],
    children: [
      { path: ':incidentId', component: RehabComponent },
      { path: '**', redirectTo: '/home' },
    ],
  },
];
