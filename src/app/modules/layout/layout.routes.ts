import { Routes } from '@angular/router';
import { authGuard, tenantGuard } from 'src/app/core';
import { LayoutComponent } from './layout.component';
import { ComingSoonComponent } from './pages/coming-soon/coming-soon.component';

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
      // TODO: pantallas de emergencias, cuartel y citaciones.
      { path: 'incidents', component: ComingSoonComponent, data: { title: 'Emergencias', icon: 'siren' } },
      { path: 'station', component: ComingSoonComponent, data: { title: 'Cuartel', icon: 'landmark' } },
      { path: 'meetings', component: ComingSoonComponent, data: { title: 'Citaciones', icon: 'calendar' } },
    ],
  },
];

export default routes;
