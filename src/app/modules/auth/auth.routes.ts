import { Routes } from '@angular/router';
import { guestGuard } from 'src/app/core';
import { ForgotPasswordComponent } from './pages/forgot-password/forgot-password.component';
import { RegisterComponent } from './pages/register/register.component';
import { SignInComponent } from './pages/sign-in/sign-in.component';
import { TemporaryPasswordComponent } from './pages/temporary-password/temporary-password.component';
import { VerifyEmailComponent } from './pages/verify-email/verify-email.component';
import { WelcomeComponent } from './pages/welcome/welcome.component';

/** Ingreso (docs/diseno/pantallas/ingreso). Backend: gerab-chile-backend, rutas /login y /auth. */
const routes: Routes = [
  {
    path: '',
    canActivate: [guestGuard],
    canActivateChild: [guestGuard],
    children: [
      { path: '', component: WelcomeComponent },
      { path: 'sign-in', component: SignInComponent },
      { path: 'register', component: RegisterComponent },
      { path: 'verify-email', component: VerifyEmailComponent },
      { path: 'forgot-password', component: ForgotPasswordComponent },
      // El enlace de los correos de invitación y de recuperación lleva aquí.
      { path: 'temporary-password', component: TemporaryPasswordComponent },
      { path: '**', redirectTo: '', pathMatch: 'full' },
    ],
  },
];

export default routes;
