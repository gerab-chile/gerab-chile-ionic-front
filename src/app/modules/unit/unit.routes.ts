import { inject } from '@angular/core';
import { Router, Routes } from '@angular/router';
import { HttpVehicleTabletApi, UnitAeds, UnitDeviceStore, UnitHydrants, UnitOutbox, UnitStore, UnitTacticalMap, UnitCommandBoard, UnitPersonnel, UnitWildfire, UnitTaskForce, UnitLogisticsStore, VehicleTabletApi } from './data-access';
import { UnitCheckComponent } from './pages/check/unit-check.component';
import { UnitCloseComponent } from './pages/close/unit-close.component';
import { UnitEquipmentComponent } from './pages/equipment/unit-equipment.component';
import { UnitHomeComponent } from './pages/home/unit-home.component';
import { UnitIncidentsComponent } from './pages/incidents/unit-incidents.component';
import { UnitPairComponent } from './pages/pair/unit-pair.component';

/** Sin vínculo con un carro, la tablet va a vincularse. */
const pairedGuard = async () => {
  const device = inject(UnitDeviceStore);
  const router = inject(Router);
  await device.load();
  return !!device.$pairing() || router.createUrlTree(['/unit/pair']);
};
const unpairedGuard = async () => {
  const device = inject(UnitDeviceStore);
  const router = inject(Router);
  await device.load();
  return !device.$pairing() || router.createUrlTree(['/unit']);
};
/** Antes de usarla, la revisión del equipo (`ingreso/tablet-02`). */
const checkedGuard = () => !!inject(UnitDeviceStore).$checkedAt() || inject(Router).createUrlTree(['/unit/check']);

/**
 * Tablet del carro (M6 · T-044/T-045/T-046 · contrato 10). Como el marcador, no usa sesión de usuario: va con el token
 * del equipo (`HttpVehicleTabletApi`).
 */
const routes: Routes = [
  {
    path: '',
    providers: [{ provide: VehicleTabletApi, useClass: HttpVehicleTabletApi }],
    children: [
      { path: 'pair', canActivate: [unpairedGuard], component: UnitPairComponent },
      {
        path: '',
        canActivate: [pairedGuard],
        providers: [UnitOutbox, UnitStore, UnitHydrants, UnitAeds, UnitTacticalMap, UnitCommandBoard, UnitPersonnel, UnitWildfire, UnitTaskForce, UnitLogisticsStore],
        children: [
          { path: '', pathMatch: 'full', canActivate: [checkedGuard], component: UnitHomeComponent },
          { path: 'check', component: UnitCheckComponent },
          { path: 'incidents', canActivate: [checkedGuard], component: UnitIncidentsComponent },
          { path: 'close/:dispatchId', canActivate: [checkedGuard], component: UnitCloseComponent },
          { path: 'equipment', canActivate: [checkedGuard], component: UnitEquipmentComponent },
        ],
      },
      { path: '**', redirectTo: '' },
    ],
  },
];

export default routes;
