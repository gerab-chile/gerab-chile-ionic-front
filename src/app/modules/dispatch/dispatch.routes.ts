import { Routes } from '@angular/router';
import { tenantGuard } from 'src/app/core';
import { PERMISSIONS, permissionGuard } from 'src/app/core/permissions';
import { AvailabilityComponent } from './pages/availability/availability.component';
import { BoardComponent } from './pages/board/board.component';
import { NewIncidentComponent } from './pages/new-incident/new-incident.component';

/** Central de alarmas (M2). Permiso `dispatch-center:operate` (dueño y operador de central). Contrato 06-new-call. */
const routes: Routes = [
  {
    path: '',
    canActivate: [tenantGuard, permissionGuard],
    data: { permission: PERMISSIONS.DISPATCH_CENTER.OPERATE },
    children: [
      { path: '', pathMatch: 'full', component: BoardComponent },
      { path: 'new', component: NewIncidentComponent },
      {
        path: 'availability',
        component: AvailabilityComponent,
        // Contrato 09 SOLICITADO: datos simulados, compartidos con el marcador (/kiosk) en el mismo navegador.
      },
      { path: '**', redirectTo: '' },
    ],
  },
];

export default routes;
