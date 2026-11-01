import { environment } from '../../environments/environment';

/** Enlaces hacia la app (app.gerab.cl): la landing no maneja sesión, solo redirige. */
export const APP_LINKS = {
  signIn: `${environment.appUrl}/auth/sign-in`,
  welcome: `${environment.appUrl}/auth`,
} as const;
