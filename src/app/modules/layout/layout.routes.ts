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
      { path: '', redirectTo: 'inicio', pathMatch: 'full' },
      { path: 'inicio', loadChildren: () => import('../dashboard/dashboard.routes') },
      { path: 'perfil', loadChildren: () => import('../profile/profile.routes') },
      { path: 'administracion', loadChildren: () => import('../administration/administration.routes') },
      // TODO: pantallas de emergencias, cuartel y citaciones.
      { path: 'emergencias', component: ComingSoonComponent, data: { title: 'Emergencias', icon: 'siren' } },
      { path: 'cuartel', component: ComingSoonComponent, data: { title: 'Cuartel', icon: 'landmark' } },
      { path: 'citaciones', component: ComingSoonComponent, data: { title: 'Citaciones', icon: 'calendar' } },
    ],
  },
];

export default routes;
