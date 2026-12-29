import { Routes } from '@angular/router';
import { tenantGuard } from 'src/app/core';
import { PERMISSIONS, permissionGuard } from 'src/app/core/permissions';
import { IncidentReplayComponent } from './pages/replay/replay.component';

/**
 * La repetición de una emergencia cerrada (T-155 · contrato 71), a pantalla completa y fuera del marco con menú. La
 * leen quienes leen la revisión: `reports:see`, `incidents:close` o quien estuvo a cargo (`incidents:command`); el
 * backend responde 404 si no estuvo a cargo de esa emergencia.
 */
const routes: Routes = [
  {
    path: '',
    canActivate: [tenantGuard, permissionGuard],
    data: { permission: [PERMISSIONS.REPORTS.SEE, PERMISSIONS.INCIDENTS.CLOSE, PERMISSIONS.INCIDENTS.COMMAND] },
    children: [
      { path: ':incidentId', component: IncidentReplayComponent },
      { path: '**', redirectTo: '/home' },
    ],
  },
];

export default routes;
