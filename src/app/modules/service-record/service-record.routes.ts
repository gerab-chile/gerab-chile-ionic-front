import { Routes } from '@angular/router';
import { PERMISSIONS, permissionGuard } from 'src/app/core/permissions';
import { AcademyRollComponent } from './pages/academy-roll/academy-roll.component';
import { AttendanceComponent } from './pages/attendance/attendance.component';
import { FirefighterRecordComponent } from './pages/firefighter-record/firefighter-record.component';
import { MyServiceRecordComponent } from './pages/my-service-record/my-service-record.component';

/** «Mi hoja de servicios» del voluntario (T-075 · contrato 44). */
export const SERVICE_RECORD_ROUTES: Routes = [{ path: '', component: MyServiceRecordComponent }];

/** «Asistencia» de la compañía (contrato 44): la tabla, la hoja de un voluntario y la lista de una academia. */
export const ATTENDANCE_ROUTES: Routes = [
  {
    path: '',
    canActivate: [permissionGuard],
    data: { permission: PERMISSIONS.ATTENDANCE.MANAGE },
    children: [
      { path: '', component: AttendanceComponent },
      { path: 'firefighters/:id', component: FirefighterRecordComponent },
      { path: 'academies/:id', component: AcademyRollComponent },
    ],
  },
];
