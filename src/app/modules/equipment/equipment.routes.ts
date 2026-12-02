import { Routes } from '@angular/router';
import { PERMISSIONS, permissionGuard } from 'src/app/core/permissions';
import { CompanyEquipmentComponent } from './pages/company-equipment/company-equipment.component';
import { EquipmentUnitComponent } from './pages/equipment-unit/equipment-unit.component';
import { FirefighterEquipmentComponent } from './pages/firefighter-equipment/firefighter-equipment.component';
import { MyEquipmentComponent } from './pages/my-equipment/my-equipment.component';

/** «Mi equipo» del voluntario (T-078 · contrato 50). */
export const MY_EQUIPMENT_ROUTES: Routes = [{ path: '', component: MyEquipmentComponent }];

/** «Equipo» de la compañía: la tabla de EPP, el inventario, las inspecciones, los reportes y cada voluntario y pieza. */
export const COMPANY_EQUIPMENT_ROUTES: Routes = [
  {
    path: '',
    canActivate: [permissionGuard],
    data: { permission: PERMISSIONS.EQUIPMENT.MANAGE },
    children: [
      { path: '', component: CompanyEquipmentComponent },
      { path: 'firefighters/:id', component: FirefighterEquipmentComponent },
      { path: 'units/:id', component: EquipmentUnitComponent },
    ],
  },
];
