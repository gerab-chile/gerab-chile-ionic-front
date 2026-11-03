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
      { path: 'companies', component: UpcomingStepComponent, data: { step: 'companies' } },
      { path: 'vehicles', component: UpcomingStepComponent, data: { step: 'vehicles' } },
      { path: 'firefighters', component: UpcomingStepComponent, data: { step: 'firefighters' } },
      { path: 'roles', component: RolesStepComponent, canActivate: [permissionGuard], data: { permission: PERMISSIONS.ROLES.GET_ALL } },
      { path: 'codes', component: UpcomingStepComponent, data: { step: 'codes' } },
      { path: 'invite', component: InviteStepComponent },
      { path: '**', redirectTo: 'companies' },
    ],
  },
];

export default routes;
