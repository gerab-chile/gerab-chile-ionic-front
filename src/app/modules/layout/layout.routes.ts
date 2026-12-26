import { Routes } from '@angular/router';
import { authGuard, tenantGuard } from 'src/app/core';
import { LayoutComponent } from './layout.component';

const routes: Routes = [
  {
    path: '',
    component: LayoutComponent,
    // Sin cuerpo no hay app: la cuenta pasa por «Configura tu cuerpo».
    canActivate: [authGuard, tenantGuard],
    canActivateChild: [authGuard],
    children: [
      { path: '', redirectTo: 'home', pathMatch: 'full' },
      { path: 'home', loadChildren: () => import('../home/home.routes') },
      { path: 'profile', loadChildren: () => import('../profile/profile.routes') },
      { path: 'admin', loadChildren: () => import('../admin/admin.routes') },
      // «Emergencias» y «Cuartel» del voluntario (contrato 14).
      { path: 'incidents', loadChildren: () => import('../company/company.routes').then((m) => m.INCIDENT_ROUTES) },
      { path: 'station', loadChildren: () => import('../company/company.routes').then((m) => m.STATION_ROUTES) },
      // La búsqueda en la que estoy en terreno (contrato 24).
      { path: 'my-searches', loadChildren: () => import('../searches/searches.routes').then((m) => m.MY_SEARCH_ROUTES) },
      // La guardia nocturna del cuartel (contrato 42).
      { path: 'night-guards', loadChildren: () => import('../night-guard/night-guard.routes') },
      // La hoja de servicios del voluntario y la asistencia de la compañía (contrato 44).
      { path: 'service-record', loadChildren: () => import('../service-record/service-record.routes').then((m) => m.SERVICE_RECORD_ROUTES) },
      { path: 'attendance', loadChildren: () => import('../service-record/service-record.routes').then((m) => m.ATTENDANCE_ROUTES) },
      // Cursos y certificaciones (contrato 48).
      { path: 'my-courses', loadChildren: () => import('../courses/courses.routes').then((m) => m.MY_COURSES_ROUTES) },
      { path: 'company-courses', loadChildren: () => import('../courses/courses.routes').then((m) => m.COMPANY_COURSES_ROUTES) },
      // Inventario y prendas de cargo (contrato 50).
      { path: 'my-equipment', loadChildren: () => import('../equipment/equipment.routes').then((m) => m.MY_EQUIPMENT_ROUTES) },
      { path: 'company-equipment', loadChildren: () => import('../equipment/equipment.routes').then((m) => m.COMPANY_EQUIPMENT_ROUTES) },
      // Tesorería, cuotas y rendiciones (contrato 51).
      { path: 'my-dues', loadChildren: () => import('../treasury/treasury.routes').then((m) => m.MY_DUES_ROUTES) },
      { path: 'treasury', loadChildren: () => import('../treasury/treasury.routes').then((m) => m.TREASURY_ROUTES) },
      // Salud del bombero (contrato 70): mis mensajes y estadías, y las solicitudes del contacto de apoyo.
      { path: 'my-health', loadChildren: () => import('../responder-health/responder-health.routes').then((m) => m.MY_HEALTH_ROUTES) },
      { path: 'wellbeing-requests', loadChildren: () => import('../responder-health/responder-health.routes').then((m) => m.WELLBEING_REQUEST_ROUTES) },
      // Citaciones y comunicados (contrato 45).
      { path: 'meetings', loadChildren: () => import('../meetings/meetings.routes').then((m) => m.MEETING_ROUTES) },
      { path: 'notices', loadChildren: () => import('../meetings/meetings.routes').then((m) => m.NOTICE_ROUTES) },
    ],
  },
];

export default routes;
