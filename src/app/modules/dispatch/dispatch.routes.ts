import { Routes } from '@angular/router';
import { tenantGuard } from 'src/app/core';
import { PERMISSIONS, permissionGuard } from 'src/app/core/permissions';
import { AvailabilityComponent } from './pages/availability/availability.component';
import { BoardComponent } from './pages/board/board.component';
import { NewIncidentComponent } from './pages/new-incident/new-incident.component';
import { EquipmentComponent } from './pages/equipment/equipment.component';
import { VehicleLogsComponent } from './pages/vehicle-logs/vehicle-logs.component';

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
      {
        // Material mayor: bitácoras de los carros (sin cerrar y por validar) y su material (contrato 10).
        path: 'material',
        children: [
          { path: '', pathMatch: 'full', redirectTo: 'logs' },
          { path: 'logs', component: VehicleLogsComponent },
          { path: 'equipment', component: EquipmentComponent },
        ],
      },
      { path: 'vehicle-logs', redirectTo: 'material/logs' },
      { path: '**', redirectTo: '' },
    ],
  },
];

export default routes;
