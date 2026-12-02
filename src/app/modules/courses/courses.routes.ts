import { Routes } from '@angular/router';
import { PERMISSIONS, permissionGuard } from 'src/app/core/permissions';
import { CompanyCoursesComponent } from './pages/company-courses/company-courses.component';
import { FirefighterCoursesComponent } from './pages/firefighter-courses/firefighter-courses.component';
import { MyCoursesComponent } from './pages/my-courses/my-courses.component';
import { StudyComponent } from './pages/study/study.component';
import { ExamComponent } from './pages/exam/exam.component';

/** «Mis cursos» del voluntario (T-076 · contrato 48). */
export const MY_COURSES_ROUTES: Routes = [
  { path: '', component: MyCoursesComponent },
  // Estudiar un curso (contrato 49).
  { path: 'study/:courseId', component: StudyComponent },
  // Un intento de la evaluación (contrato 49, etapa B).
  { path: 'study/:courseId/exam/:attemptId', component: ExamComponent },
];

/** «Cursos» de la compañía: la tabla, por validar y los cursos de un voluntario (`courses:manage`). */
export const COMPANY_COURSES_ROUTES: Routes = [
  {
    path: '',
    canActivate: [permissionGuard],
    data: { permission: PERMISSIONS.COURSES.MANAGE },
    children: [
      { path: '', component: CompanyCoursesComponent },
      { path: 'firefighters/:id', component: FirefighterCoursesComponent },
    ],
  },
];
