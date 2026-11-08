import { Routes } from '@angular/router';
import { tenantGuard } from 'src/app/core';
import { PERMISSIONS, permissionGuard } from 'src/app/core/permissions';
import { PreAlertApi, PreAlertMockApi } from './data-access';
import { BoardComponent } from './pages/board/board.component';
import { NewIncidentComponent } from './pages/new-incident/new-incident.component';

/** Central de alarmas (M2). Permiso `dispatch-center:operate` (dueño y operador de central). Contrato 06-new-call. */
const routes: Routes = [
  {
    path: '',
    canActivate: [tenantGuard, permissionGuard],
    data: { permission: PERMISSIONS.DISPATCH_CENTER.OPERATE },
    // Contrato 08 SOLICITADO: el preaviso responde con datos simulados hasta que el backend lo implemente.
    providers: [{ provide: PreAlertApi, useClass: PreAlertMockApi }],
    children: [
      { path: '', pathMatch: 'full', component: BoardComponent },
      { path: 'new', component: NewIncidentComponent },
      { path: '**', redirectTo: '' },
    ],
  },
];

export default routes;
