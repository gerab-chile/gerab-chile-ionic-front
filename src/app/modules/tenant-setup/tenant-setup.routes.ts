import { Routes } from '@angular/router';
import { tenantGuard, withoutTenantGuard } from 'src/app/core';
import { PERMISSIONS, permissionGuard } from 'src/app/core/permissions';
import { CreateTenantComponent } from './pages/create-tenant/create-tenant.component';
import { InviteStepComponent } from './pages/invite-step/invite-step.component';
import { RolesStepComponent } from './pages/roles-step/roles-step.component';
import { UpcomingStepComponent } from './pages/upcoming-step/upcoming-step.component';

/**
 * «Configura el cuerpo» (docs/diseno/pantallas/ingreso/escritorio-03). El paso 1 es para cuentas sin cuerpo;
 * los demás, para quien administra el cuerpo (invitar usuarios). Pasos sin backend: contrato 02-tenant-setup.
 */
const routes: Routes = [
  { path: '', pathMatch: 'full', component: CreateTenantComponent, canActivate: [withoutTenantGuard] },
  {
    path: '',
    canActivate: [tenantGuard, permissionGuard],
    data: { permission: PERMISSIONS.USERS.CREATE },
    children: [
      { path: 'companias', component: UpcomingStepComponent, data: { step: 'companias' } },
      { path: 'carros', component: UpcomingStepComponent, data: { step: 'carros' } },
      { path: 'voluntarios', component: UpcomingStepComponent, data: { step: 'voluntarios' } },
      { path: 'cargos', component: RolesStepComponent, canActivate: [permissionGuard], data: { permission: PERMISSIONS.ROLES.GET_ALL } },
      { path: 'claves', component: UpcomingStepComponent, data: { step: 'claves' } },
      { path: 'invitar', component: InviteStepComponent },
      { path: '**', redirectTo: 'companias' },
    ],
  },
];

export default routes;
