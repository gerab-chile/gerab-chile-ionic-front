import { WildfireReportsComponent } from './pages/wildfire-reports/wildfire-reports.component';
import { WildfireReportPageComponent } from './pages/wildfire-reports/wildfire-report-page.component';
import { Routes } from '@angular/router';
import { tenantGuard } from 'src/app/core';
import { MATERIAL_ACCESS, PERMISSIONS, permissionGuard } from 'src/app/core/permissions';
import { AvailabilityComponent } from './pages/availability/availability.component';
import { BoardComponent } from './pages/board/board.component';
import { NewIncidentComponent } from './pages/new-incident/new-incident.component';
import { EquipmentComponent } from './pages/equipment/equipment.component';
import { FleetComponent } from './pages/fleet/fleet.component';
import { ReportsComponent } from './pages/reports/reports.component';
import { ResponderHealthReportComponent } from './pages/responder-health-report/responder-health-report.component';
import { ImprovementTasksComponent } from './pages/improvement-tasks/improvement-tasks.component';
import { ReviewComponent } from './pages/reviews/review.component';
import { ReviewsComponent } from './pages/reviews/reviews.component';
import { VehicleLogsComponent } from './pages/vehicle-logs/vehicle-logs.component';
import { CentralTacticalMapComponent } from './pages/tactical-map/central-tactical-map.component';

/**
 * Central de alarmas (M2). Permiso `dispatch-center:operate` (dueño y operador de central). Contrato 06-new-call.
 * Material mayor va aparte, con los permisos de cada sección (`MATERIAL_ACCESS`).
 */
/** Las revisiones (contrato 39): las lee `reports:see` y las escribe quien firma el parte (`incidents:close`). */
const REVIEW_ACCESS = [PERMISSIONS.REPORTS.SEE, PERMISSIONS.INCIDENTS.CLOSE];

const routes: Routes = [
  {
    path: '',
    canActivate: [tenantGuard],
    children: [
      {
        // Material mayor: la flota y su hoja de vida (contrato 12), las bitácoras (sin cerrar y por validar) y el material
        // (contrato 10). No pide la central: el teniente de máquinas y el capitán entran con su propio permiso.
        path: 'material',
        children: [
          { path: '', pathMatch: 'full', redirectTo: 'fleet' },
          { path: 'fleet', component: FleetComponent, canActivate: [permissionGuard], data: { permission: MATERIAL_ACCESS.FLEET } },
          { path: 'logs', component: VehicleLogsComponent, canActivate: [permissionGuard], data: { permission: MATERIAL_ACCESS.LOGS } },
          { path: 'equipment', component: EquipmentComponent, canActivate: [permissionGuard], data: { permission: MATERIAL_ACCESS.EQUIPMENT } },
        ],
      },
      // Informes (contrato 12): tiempos clave y emergencias, con `reports:see`. Las revisiones post-emergencia y sus
      // tareas de mejora (contrato 39) también para quien firma el parte.
      {
        path: 'reports',
        children: [
          { path: '', pathMatch: 'full', component: ReportsComponent, canActivate: [permissionGuard], data: { permission: PERMISSIONS.REPORTS.SEE } },
          { path: 'reviews', component: ReviewsComponent, canActivate: [permissionGuard], data: { permission: REVIEW_ACCESS } },
          { path: 'reviews/:incidentId', component: ReviewComponent, canActivate: [permissionGuard], data: { permission: REVIEW_ACCESS } },
          // Incendios forestales (contrato 56): informes con costos y daños.
          { path: 'wildfires', component: WildfireReportsComponent, canActivate: [permissionGuard], data: { permission: REVIEW_ACCESS } },
          { path: 'wildfires/:incidentId', component: WildfireReportPageComponent, canActivate: [permissionGuard], data: { permission: REVIEW_ACCESS } },
          // Salud del bombero (contrato 70): indicadores sin nombres, con umbral de 3.
          { path: 'responder-health', component: ResponderHealthReportComponent, canActivate: [permissionGuard], data: { permission: PERMISSIONS.REPORTS.SEE } },
          { path: 'tasks', component: ImprovementTasksComponent, canActivate: [permissionGuard], data: { permission: REVIEW_ACCESS } },
        ],
      },
      {
        path: '',
        canActivate: [permissionGuard],
        data: { permission: PERMISSIONS.DISPATCH_CENTER.OPERATE },
        children: [
          { path: '', pathMatch: 'full', component: BoardComponent },
          { path: 'new', component: NewIncidentComponent },
          // Mapa táctico de una emergencia (T-059, contrato 32).
          { path: 'incidents/:incidentId/map', component: CentralTacticalMapComponent },
          {
            path: 'availability',
            component: AvailabilityComponent,
            // Contrato 09 SOLICITADO: datos simulados, compartidos con el marcador (/kiosk) en el mismo navegador.
          },
          { path: 'vehicle-logs', redirectTo: 'material/logs' },
          { path: '**', redirectTo: '' },
        ],
      },
    ],
  },
];

export default routes;
