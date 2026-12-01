import { Routes } from '@angular/router';
import { PERMISSIONS, permissionGuard } from 'src/app/core/permissions';
import { AcademyRollComponent } from 'src/app/modules/service-record/pages/academy-roll/academy-roll.component';
import { MeetingsDeskComponent } from './pages/desk/meetings-desk.component';
import { MinutesEditorComponent } from './pages/minutes-editor/minutes-editor.component';
import { MyMinutesComponent } from './pages/my-minutes/my-minutes.component';
import { MeetingDetailComponent } from './pages/meeting-detail/meeting-detail.component';
import { MyMeetingsComponent } from './pages/my-meetings/my-meetings.component';
import { NoticeDetailComponent } from './pages/notice-detail/notice-detail.component';

/** Citaciones (T-072 · contrato 45): la pestaña del voluntario, una citación y, con `meetings:manage`, el escritorio. */
export const MEETING_ROUTES: Routes = [
  { path: '', component: MyMeetingsComponent },
  {
    path: 'manage',
    canActivate: [permissionGuard],
    data: { permission: PERMISSIONS.MEETINGS.MANAGE },
    children: [
      { path: '', component: MeetingsDeskComponent },
      // La misma pantalla de «Pasar lista» de las academias (contrato 44).
      { path: ':id/roll', component: AcademyRollComponent, data: { rollOf: 'meeting' } },
      // El acta de una sesión (contrato 46).
      { path: 'minutes/:id', component: MinutesEditorComponent },
    ],
  },
  // El acta aprobada, para los citados de la sesión (contrato 46).
  { path: 'minutes/:id', component: MyMinutesComponent },
  { path: ':id', component: MeetingDetailComponent },
];

/** Un comunicado (enlace del push y del correo). */
export const NOTICE_ROUTES: Routes = [
  { path: '', redirectTo: '/meetings', pathMatch: 'full' },
  { path: ':id', component: NoticeDetailComponent },
];
