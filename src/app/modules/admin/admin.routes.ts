import { Routes } from '@angular/router';
import { AEDS_ACCESS, HYDRANTS_ACCESS, INTERFACE_ZONES_ACCESS, PERMISSIONS, permissionGuard, PREMISES_ACCESS } from 'src/app/core/permissions';
import { AedsComponent } from './pages/aeds/aeds.component';
import { AttendanceSettingsComponent } from './pages/attendance/attendance-settings.component';
import { PositionsComponent } from './pages/positions/positions.component';
import { CoursesCatalogComponent } from './pages/courses/courses-catalog.component';
import { LearningContentComponent } from './pages/courses/content/learning-content.component';
import { LearningSpacesComponent } from './pages/courses/content/learning-spaces.component';
import { HydrantsComponent } from './pages/hydrants/hydrants.component';
import { PremisesComponent } from './pages/premises/premises.component';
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
    // GET /hydrants acepta tenant-settings:see, tenant-settings:manage o hydrants:manage (contrato 22).
    path: 'hydrants',
    component: HydrantsComponent,
    canActivate: [permissionGuard],
    data: { permission: HYDRANTS_ACCESS },
  },
  {
    // GET /aeds acepta tenant-settings:see, tenant-settings:manage o aeds:manage (contrato 31).
    path: 'aeds',
    component: AedsComponent,
    canActivate: [permissionGuard],
    data: { permission: AEDS_ACCESS },
  },
  {
    // GET /premises acepta premises:manage, tenant-settings:manage o dispatch-center:operate (contrato 30).
    path: 'premises',
    component: PremisesComponent,
    canActivate: [permissionGuard],
    data: { permission: PREMISES_ACCESS },
  },
  {
    // Asistencia y premios (contrato 44): la configuración, los premios por entregar y los años.
    path: 'attendance',
    component: AttendanceSettingsComponent,
    canActivate: [permissionGuard],
    data: { permission: PERMISSIONS.TENANT_SETTINGS.MANAGE },
  },
  {
    // Directorio, cargos y permisos (contrato 47): ocupantes, subrogancias e historial.
    path: 'positions',
    component: PositionsComponent,
    canActivate: [permissionGuard],
    data: { permission: PERMISSIONS.POSITIONS.MANAGE },
  },
  {
    // El catálogo de cursos y los avisos de vencimiento (contrato 48).
    path: 'courses',
    component: CoursesCatalogComponent,
    canActivate: [permissionGuard],
    data: { permission: PERMISSIONS.TENANT_SETTINGS.MANAGE },
  },
  {
    // El material de estudio de cada curso (contrato 49).
    path: 'learning',
    component: LearningSpacesComponent,
    canActivate: [permissionGuard],
    data: { permission: PERMISSIONS.LEARNING.MANAGE },
  },
  {
    // El catálogo de equipo, los juegos de tallas y los avisos (contrato 50).
    path: 'equipment',
    loadComponent: () => import('./pages/equipment/equipment-admin.component').then((m) => m.EquipmentAdminComponent),
    canActivate: [permissionGuard],
    data: { permission: PERMISSIONS.TENANT_SETTINGS.MANAGE },
  },
  {
    // «Mando en la emergencia» (contratos 33, 53 y 54): la sección del paso «Claves», a mano en Administración.
    path: 'command',
    loadComponent: () => import('./pages/command/command-admin.component').then((m) => m.CommandAdminComponent),
    canActivate: [permissionGuard],
    data: { permission: [PERMISSIONS.TENANT_SETTINGS.SEE, PERMISSIONS.TENANT_SETTINGS.MANAGE] },
  },
  {
    // Fuentes de agua permanentes y ajustes de las alertas del modo forestal (contrato 52).
    path: 'wildfire',
    loadComponent: () => import('./pages/wildfire/wildfire-admin.component').then((m) => m.WildfireAdminComponent),
    canActivate: [permissionGuard],
    data: { permission: [PERMISSIONS.TENANT_SETTINGS.MANAGE, PERMISSIONS.HYDRANTS.MANAGE] },
  },
  {
    // Ubicación de los voluntarios y pruebas de terreno (contrato 57).
    path: 'responder-tracking',
    loadComponent: () => import('./pages/responder-tracking/responder-tracking-admin.component').then((m) => m.ResponderTrackingAdminComponent),
    canActivate: [permissionGuard],
    data: { permission: PERMISSIONS.TENANT_SETTINGS.MANAGE },
  },
  {
    // Cómo despacha cada compañía, la dotación mínima por tipo y la espera del reemplazo (contrato 66).
    path: 'crew-forecast',
    loadComponent: () => import('./pages/crew-forecast/crew-forecast-admin.component').then((m) => m.CrewForecastAdminComponent),
    canActivate: [permissionGuard],
    data: { permission: [PERMISSIONS.TENANT_SETTINGS.SEE, PERMISSIONS.TENANT_SETTINGS.MANAGE] },
  },
  {
    // Avisos a la comunidad (contrato 72): los destinos a los que se envía el aviso con un toque.
    path: 'community-alerts',
    loadComponent: () => import('./pages/community-alerts/community-alerts-admin.component').then((m) => m.CommunityAlertsAdminComponent),
    canActivate: [permissionGuard],
    data: { permission: PERMISSIONS.TENANT_SETTINGS.MANAGE },
  },
  {
    // Repetición de emergencias (contrato 71): cuánto se guardan los recorridos, las notas sin nombres y el registro.
    path: 'replay',
    loadComponent: () => import('./pages/replay/replay-admin.component').then((m) => m.ReplayAdminComponent),
    canActivate: [permissionGuard],
    data: { permission: [PERMISSIONS.TENANT_SETTINGS.SEE, PERMISSIONS.TENANT_SETTINGS.MANAGE] },
  },
  {
    // Salud del bombero (contrato 70): rehabilitación en terreno y apoyo al voluntario, cada una con su interruptor.
    path: 'responder-health',
    loadComponent: () => import('./pages/responder-health/responder-health-admin.component').then((m) => m.ResponderHealthAdminComponent),
    canActivate: [permissionGuard],
    data: { permission: [PERMISSIONS.TENANT_SETTINGS.SEE, PERMISSIONS.TENANT_SETTINGS.MANAGE] },
  },
  {
    // Primer respondedor cercano con DEA (contrato 60).
    path: 'first-responder',
    loadComponent: () => import('./pages/first-responder/first-responder-admin.component').then((m) => m.FirstResponderAdminComponent),
    canActivate: [permissionGuard],
    data: { permission: PERMISSIONS.TENANT_SETTINGS.MANAGE },
  },
  {
    // Apoyo entre cuerpos: convenios, clave de apoyo y equivalencias de claves (contrato 61).
    path: 'mutual-aid',
    loadComponent: () => import('./pages/mutual-aid/mutual-aid-admin.component').then((m) => m.MutualAidAdminComponent),
    canActivate: [permissionGuard],
    data: { permission: PERMISSIONS.TENANT_SETTINGS.MANAGE },
  },
  {
    // Zonas de interfaz con su pre-plan (contrato 55).
    path: 'interface-zones',
    loadComponent: () => import('./pages/interface-zones/interface-zones.component').then((m) => m.InterfaceZonesComponent),
    canActivate: [permissionGuard],
    data: { permission: INTERFACE_ZONES_ACCESS },
  },
  {
    // Ajustes de la tesorería, categorías y todas las tesorerías (contrato 51).
    path: 'treasury',
    loadComponent: () => import('./pages/treasury/treasury-admin.component').then((m) => m.TreasuryAdminComponent),
    canActivate: [permissionGuard],
    data: { permission: PERMISSIONS.TENANT_SETTINGS.MANAGE },
  },
  {
    // Tarjetas QR para el triage de víctimas múltiples: lotes para imprimir y reimprimir (contrato 68).
    path: 'triage-cards',
    loadComponent: () => import('./pages/triage-cards/triage-cards.component').then((m) => m.TriageCardsComponent),
    canActivate: [permissionGuard],
    data: { permission: PERMISSIONS.TENANT_SETTINGS.MANAGE },
  },
  {
    // Hospitales para el traslado de víctimas múltiples (contrato 68).
    path: 'hospitals',
    loadComponent: () => import('./pages/hospitals/hospitals.component').then((m) => m.HospitalsComponent),
    canActivate: [permissionGuard],
    data: { permission: PERMISSIONS.TENANT_SETTINGS.MANAGE },
  },
  { path: 'learning/:courseId', component: LearningContentComponent, canActivate: [permissionGuard], data: { permission: PERMISSIONS.LEARNING.MANAGE } },
  { path: 'modules', component: ModulesComponent, canActivate: [permissionGuard], data: { permission: [PERMISSIONS.MODULES.SEE, PERMISSIONS.MODULES.GET_ALL] } },
];

export default routes;
