import { Routes } from '@angular/router';
import { tenantGuard } from 'src/app/core';
import { permissionGuard, SEARCH_BOARD_READ } from 'src/app/core/permissions';
import { SearchBoardComponent } from './pages/board/search-board.component';
import { MySearchComponent } from './pages/my-search/my-search.component';

/** Tablero de la búsqueda (contrato 24): pantalla completa, como la central. */
const routes: Routes = [
  {
    path: '',
    canActivate: [tenantGuard],
    children: [
      { path: ':incidentId', component: SearchBoardComponent, canActivate: [permissionGuard], data: { permission: SEARCH_BOARD_READ } },
      { path: '**', redirectTo: '/home' },
    ],
  },
];

export default routes;

/** La búsqueda en el celular del voluntario y del jefe de equipo, dentro del marco de la app. */
export const MY_SEARCH_ROUTES: Routes = [{ path: ':incidentId', component: MySearchComponent }];
