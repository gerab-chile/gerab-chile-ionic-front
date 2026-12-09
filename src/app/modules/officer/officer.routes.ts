import { OfficerBoardComponent } from './pages/board/officer-board.component';
import { OfficerPersonnelComponent } from './pages/personnel/officer-personnel.component';
import { OfficerLogisticsComponent } from './pages/logistics/officer-logistics.component';
import { OfficerReviewComponent } from './pages/review/officer-review.component';
import { OfficerAfterFireComponent } from './pages/after-fire/officer-after-fire.component';
import { Routes } from '@angular/router';
import { tenantGuard } from 'src/app/core';
import { OfficerFieldReportComponent } from './pages/field-report/officer-field-report.component';
import { OfficerMapComponent } from './pages/map/officer-map.component';
import { OfficerPanelComponent } from './pages/panel/officer-panel.component';
import { OfficerReportComponent } from './pages/report/officer-report.component';
import { OfficerVehicleLogComponent } from './pages/vehicle-log/officer-vehicle-log.component';

/** Celular del oficial a cargo (M7 y M8 · contrato 11): pantalla completa, sin el marco de la app, como la alarma. */
const routes: Routes = [
  {
    path: '',
    canActivate: [tenantGuard],
    children: [
      { path: ':incidentId', component: OfficerPanelComponent },
      { path: ':incidentId/field-report', component: OfficerFieldReportComponent },
      { path: ':incidentId/logs/:dispatchId', component: OfficerVehicleLogComponent },
      { path: ':incidentId/report', component: OfficerReportComponent },
      { path: ':incidentId/map', component: OfficerMapComponent },
      // Tablero de mando (T-056, contrato 34).
      { path: ':incidentId/board', component: OfficerBoardComponent },
      { path: ':incidentId/personnel', component: OfficerPersonnelComponent },
      // Logística (T-136, contrato 54): jefe de logística, quien está a cargo y voluntarios con tarea.
      { path: ':incidentId/logistics', component: OfficerLogisticsComponent },
      // Revisión post-emergencia (T-071, contrato 39).
      { path: ':incidentId/review', component: OfficerReviewComponent },
      // Después del incendio (T-138, contrato 56): daños, informe con costos y salud.
      { path: ':incidentId/after-fire', component: OfficerAfterFireComponent },
      { path: '**', redirectTo: '/home' },
    ],
  },
];

export default routes;
