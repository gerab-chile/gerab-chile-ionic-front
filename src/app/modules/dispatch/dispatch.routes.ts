import { Routes } from '@angular/router';
import { tenantGuard } from 'src/app/core';
import { PERMISSIONS, permissionGuard } from 'src/app/core/permissions';
import { NewIncidentComponent } from './pages/new-incident/new-incident.component';

/** Central de alarmas (M2). Permiso `dispatch-center:operate` (dueño y operador de central). Contrato 06-new-call. */
const routes: Routes = [
  {
    path: '',
    canActivate: [tenantGuard, permissionGuard],
    data: { permission: PERMISSIONS.DISPATCH_CENTER.OPERATE },
    children: [
      { path: 'new', component: NewIncidentComponent },
      { path: '**', redirectTo: 'new' },
    ],
  },
];

export default routes;
