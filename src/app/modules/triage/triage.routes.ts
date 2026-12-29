import { Routes } from '@angular/router';
import { tenantGuard } from 'src/app/core';
import { TriageComponent } from './pages/triage/triage.component';

/** Triage START del voluntario (T-150 · contrato 68): pantalla completa, sin el marco de la app, como la alarma. */
const routes: Routes = [
  {
    path: '',
    canActivate: [tenantGuard],
    children: [
      { path: ':incidentId', component: TriageComponent },
      { path: '**', redirectTo: '/home' },
    ],
  },
];

export default routes;
