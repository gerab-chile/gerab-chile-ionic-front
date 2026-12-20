import { inject } from '@angular/core';
import { CanActivateFn, Router, Routes } from '@angular/router';
import type { TenantSetupStep } from 'src/app/core/api/operations';
import { pageOfCode, setupStepLink } from './data-access/setup-steps';
import { tenantGuard, withoutTenantGuard } from 'src/app/core';
import { PERMISSIONS, permissionGuard } from 'src/app/core/permissions';
import { CreateTenantComponent } from './pages/create-tenant/create-tenant.component';
import { InviteStepComponent } from './pages/invite-step/invite-step.component';
import { RolesStepComponent } from './pages/roles-step/roles-step.component';
import { CodesStepComponent } from './pages/codes-step/codes-step.component';
import { DevicesStepComponent } from './pages/devices-step/devices-step.component';
import { TestAlarmStepComponent } from './pages/test-alarm-step/test-alarm-step.component';
import { OnboardingReportComponent } from './pages/report/onboarding-report.component';
import { InstallPosterComponent } from './pages/poster/install-poster.component';
import { CompaniesStepComponent } from './pages/companies-step/companies-step.component';
import { FirefightersStepComponent } from './pages/firefighters-step/firefighters-step.component';
import { VehiclesStepComponent } from './pages/vehicles-step/vehicles-step.component';

/** El push `TENANT_SETUP` abre `/tenant-setup?step=ROLES` (contrato 67): lleva a la pantalla de ese paso. */
const stepFromPush: CanActivateFn = (route) => {
  const step = route.queryParamMap.get('step') as TenantSetupStep | null;
  const page = step ? pageOfCode(step) : null;
  return page && page.slug !== 'details' ? inject(Router).parseUrl(setupStepLink(page.slug)) : true;
};

/**
 * Puesta en marcha (T-157; antes «Configura el cuerpo», escritorio-03). El paso 1 es para cuentas sin cuerpo;
 * los demás, para quien administra el cuerpo o tiene un paso asignado. Contratos 02 y 67.
 */
const routes: Routes = [
  { path: '', pathMatch: 'full', component: CreateTenantComponent, canActivate: [stepFromPush, withoutTenantGuard] },
  {
    path: '',
    canActivate: [tenantGuard, permissionGuard],
    // Quien administra el cuerpo, o quien puede hacer algún paso (a quien se lo asignaron, contrato 67).
    data: { permission: [PERMISSIONS.USERS.CREATE, 'tenant-settings:manage', 'personnel:manage', 'positions:manage', 'fleet:manage'] },
    children: [
      { path: 'companies', component: CompaniesStepComponent },
      { path: 'vehicles', component: VehiclesStepComponent },
      { path: 'firefighters', component: FirefightersStepComponent },
      { path: 'roles', component: RolesStepComponent, canActivate: [permissionGuard], data: { permission: PERMISSIONS.ROLES.GET_ALL } },
      { path: 'codes', component: CodesStepComponent },
      { path: 'invite', component: InviteStepComponent },
      { path: 'devices', component: DevicesStepComponent },
      { path: 'test-alarm', component: TestAlarmStepComponent },
      { path: 'report', component: OnboardingReportComponent },
      { path: 'poster', component: InstallPosterComponent },
      { path: '**', redirectTo: 'companies' },
    ],
  },
];

export default routes;
