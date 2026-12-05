import { enableProdMode, inject, provideAppInitializer, provideZoneChangeDetection } from '@angular/core';

import { environment } from './environments/environment';
import { AppComponent } from './app/app.component';
import { routes } from './app/app.routes';
import { bootstrapApplication } from '@angular/platform-browser';
import { provideAnimations } from '@angular/platform-browser/animations';
import { provideHttpClient, withInterceptors, withXhr } from '@angular/common/http';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { provideAppIcons } from './ui/atoms/icon/icons';
import { AuthInterceptor, EtagInterceptor, KioskInterceptor } from './app/core/interceptor';
import { AuthService } from './app/modules/auth/pages/data-access';
import { provideAuthApiConfiguration } from './app/core/api/auth';
import { provideOperationsApiConfiguration } from './app/core/api/operations';
import { OVERLAY_DEFAULT_CONFIG } from '@angular/cdk/overlay';
import { IonicRouteStrategy, provideIonicAngular } from '@ionic/angular';
import { RouteReuseStrategy } from '@angular/router';
import { FilesService } from './app/core/services/files';
import { SIGNED_URL_RENEWER } from './ui';
import { applyEnvironmentIdentity } from './app/core/services/environment-identity';

// Develop y local se distinguen de producción antes del primer pintado (Anexo A del manual de marca).
applyEnvironmentIdentity(environment.name);

if (environment.production) {
  enableProdMode();
  if (window) {
    selfXSSWarning();
  }
}

bootstrapApplication(AppComponent, {
  providers: [
    provideZoneChangeDetection(),
    // La sesión se lee del almacenamiento seguro (asíncrono) antes de que corran las rutas y los guards.
    provideAppInitializer(() => inject(AuthService).restore()),
    provideRouter(routes, withComponentInputBinding()),
    // Ionic: componentes, transiciones entre páginas y estilo por plataforma (Material en Android, iOS en iPhone).
    provideIonicAngular(),
    { provide: RouteReuseStrategy, useClass: IonicRouteStrategy },
    provideAnimations(),
    provideHttpClient(withXhr(), withInterceptors([EtagInterceptor, KioskInterceptor, AuthInterceptor])),
    // Clientes generados desde el OpenAPI (npm run api:generate): sus rutas ya traen /auth/api y /operations/api.
    provideAuthApiConfiguration(environment.baseUrl),
    provideOperationsApiConfiguration(environment.baseUrl),
    // Íconos Lucide empaquetados (src/ui/atoms/icon/icons.ts).
    provideAppIcons(),
    // Las imágenes privadas (contrato 29) renuevan su URL firmada antes de que venza.
    { provide: SIGNED_URL_RENEWER, useFactory: () => { const files = inject(FilesService); return (fileId: string) => files.renew(fileId); } },
    // Los overlays del CDK usan la top layer nativa (popover) por defecto, que queda sobre cualquier z-index.
    // Se desactiva para que el toast global (z-[9999]) se muestre encima de los modales.
    { provide: OVERLAY_DEFAULT_CONFIG, useValue: { usePopover: false } },
  ],
}).catch((err) => console.error(err));

function selfXSSWarning() {
  setTimeout(() => {
    console.log(
      '%c** STOP **',
      'font-weight:bold; font: 2.5em Arial; color: white; background-color: #e11d48; padding-left: 15px; padding-right: 15px; border-radius: 25px; padding-top: 5px; padding-bottom: 5px;',
    );
    console.log(
      `\n%cThis is a browser feature intended for developers. Using this console may allow attackers to impersonate you and steal your information using an attack called Self-XSS. Do not enter or paste code that you do not understand.`,
      'font-weight:bold; font: 2em Arial; color: #e11d48;',
    );
  });
}
