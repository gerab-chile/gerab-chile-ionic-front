import { Routes } from '@angular/router';
import { PERMISSIONS, permissionGuard } from 'src/app/core/permissions';
import { HydrantsComponent } from './pages/hydrants/hydrants.component';
import { ModulesComponent } from './pages/modules/modules.component';
import { PermissionsComponent } from './pages/permissions/permissions.component';
import { RolesComponent } from './pages/roles/roles.component';
import { StationsComponent } from './pages/stations/stations.component';
import { UsersComponent } from './pages/users/users.component';

/** Administración del cuerpo y de la plataforma (backend de auth). Cada pantalla pide el permiso que usa su lista. */
const routes: Routes = [
  { path: '', redirectTo: 'users', pathMatch: 'full' },
  { path: 'users', component: UsersComponent, canActivate: [permissionGuard], data: { permission: PERMISSIONS.USERS.GET_ALL } },
  { path: 'roles', component: RolesComponent, canActivate: [permissionGuard], data: { permission: PERMISSIONS.ROLES.GET_ALL } },
  {
    path: 'permissions',
    component: PermissionsComponent,
    canActivate: [permissionGuard],
    // El backend lista el catálogo con roles-permissions:get-role-permissions; editarlo es de la plataforma.
    data: { permission: [PERMISSIONS.PERMISSIONS.SEE, PERMISSIONS.PERMISSIONS.GET_ALL] },
  },
  {
    path: 'stations',
    component: StationsComponent,
    canActivate: [permissionGuard],
    data: { permission: [PERMISSIONS.TENANT_SETTINGS.SEE, PERMISSIONS.TENANT_SETTINGS.MANAGE] },
  },
  {
    // GET /hydrants pide tenant-settings:see (contrato 20).
    path: 'hydrants',
    component: HydrantsComponent,
    canActivate: [permissionGuard],
    data: { permission: [PERMISSIONS.TENANT_SETTINGS.SEE, PERMISSIONS.TENANT_SETTINGS.MANAGE] },
  },
  { path: 'modules', component: ModulesComponent, canActivate: [permissionGuard], data: { permission: [PERMISSIONS.MODULES.SEE, PERMISSIONS.MODULES.GET_ALL] } },
];

export default routes;
