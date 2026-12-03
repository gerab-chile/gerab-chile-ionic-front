import { Routes } from '@angular/router';
import { PERMISSIONS, permissionGuard } from 'src/app/core/permissions';
import { FirefighterDuesComponent } from './pages/firefighter-dues/firefighter-dues.component';
import { FundReportComponent } from './pages/fund-report/fund-report.component';
import { FundComponent } from './pages/fund/fund.component';
import { MyDuesComponent } from './pages/my-dues/my-dues.component';
import { TreasuryComponent } from './pages/treasury/treasury.component';

/** «Mis cuotas» del voluntario (T-077 · contrato 51). */
export const MY_DUES_ROUTES: Routes = [{ path: '', component: MyDuesComponent }];

/** «Tesorería» de la compañía o del cuerpo: resumen, movimientos, cuotas, fondos, rendiciones y cierre de mes. */
export const TREASURY_ROUTES: Routes = [
  {
    path: '',
    canActivate: [permissionGuard],
    data: { permission: [PERMISSIONS.TREASURY.MANAGE, PERMISSIONS.TREASURY.SEE] },
    children: [
      { path: '', component: TreasuryComponent },
      { path: 'funds/:id', component: FundComponent },
      { path: 'reports/:id', component: FundReportComponent },
      { path: 'firefighters/:id', component: FirefighterDuesComponent },
    ],
  },
];
