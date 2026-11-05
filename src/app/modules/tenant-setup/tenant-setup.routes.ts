import { Routes } from '@angular/router';
import { tenantGuard, withoutTenantGuard } from 'src/app/core';
import { PERMISSIONS, permissionGuard } from 'src/app/core/permissions';
import { CreateTenantComponent } from './pages/create-tenant/create-tenant.component';
import { InviteStepComponent } from './pages/invite-step/invite-step.component';
import { RolesStepComponent } from './pages/roles-step/roles-step.component';
import { CodesStepComponent } from './pages/codes-step/codes-step.component';
import { CompaniesStepComponent } from './pages/companies-step/companies-step.component';
import { FirefightersStepComponent } from './pages/firefighters-step/firefighters-step.component';
import { VehiclesStepComponent } from './pages/vehicles-step/vehicles-step.component';

/**
 * «Configura el cuerpo» (docs/diseno/pantallas/ingreso/escritorio-03). El paso 1 es para cuentas sin cuerpo;
 * los demás, para quien administra el cuerpo. Pasos 2, 3, 4 y 6: contrato 02-tenant-setup (el 2 ya integrado; 3, 4 y 6 en vista previa hasta las etapas B y C).
 */
const routes: Routes = [
  { path: '', pathMatch: 'full', component: CreateTenantComponent, canActivate: [withoutTenantGuard] },
  {
    path: '',
    canActivate: [tenantGuard, permissionGuard],
    data: { permission: PERMISSIONS.USERS.CREATE },
    children: [
      { path: 'companies', component: CompaniesStepComponent },
      { path: 'vehicles', component: VehiclesStepComponent },
      { path: 'firefighters', component: FirefightersStepComponent },
      { path: 'roles', component: RolesStepComponent, canActivate: [permissionGuard], data: { permission: PERMISSIONS.ROLES.GET_ALL } },
      { path: 'codes', component: CodesStepComponent },
      { path: 'invite', component: InviteStepComponent },
      { path: '**', redirectTo: 'companies' },
    ],
  },
];

export default routes;
