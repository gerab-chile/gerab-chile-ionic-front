import { provideHttpClient, withInterceptors, withRequestsMadeViaParent } from '@angular/common/http';
import { inject } from '@angular/core';
import { ActivatedRouteSnapshot, Router, Routes } from '@angular/router';
import { OperationsApi } from 'src/app/core/api/operations';
import { RealtimeService } from 'src/app/core/services/realtime';
import { CommandBoardApi } from 'src/app/shared/command-board';
import { PersonnelApi } from 'src/app/shared/personnel';
import { MASS_CASUALTY_OUTBOX_OPTIONS, MassCasualtyApi, MassCasualtyOutbox } from 'src/app/shared/mass-casualty';
import { RESPONDER_HEALTH_OUTBOX_OPTIONS, ResponderHealthApi, ResponderHealthOutbox } from 'src/app/shared/responder-health';
import { TacticalMapApi } from 'src/app/shared/tactical-map';
import { OFFICER_OUTBOX_OPTIONS, OfficerApi, OfficerOutbox } from '../officer/data-access';
import { CommandDeviceStore, CommandTabletApi, commandTabletInterceptor } from './data-access';
import { CommandHomeComponent } from './pages/home/command-home.component';
import { CommandIncidentsComponent } from './pages/incidents/command-incidents.component';
import { CommandPairComponent } from './pages/pair/command-pair.component';
import { CommandWhoComponent } from './pages/who/command-who.component';

/** Sin vínculo con el cuerpo, la tablet va a vincularse. */
const pairedGuard = async () => {
  const device = inject(CommandDeviceStore);
  const router = inject(Router);
  await device.load();
  return !!device.$pairing() || router.createUrlTree(['/command/pair']);
};
const unpairedGuard = async () => {
  const device = inject(CommandDeviceStore);
  const router = inject(Router);
  await device.load();
  return !device.$pairing() || router.createUrlTree(['/command']);
};
/** La pantalla de mando, solo con la sesión abierta de esa emergencia. */
const sessionGuard = (route: ActivatedRouteSnapshot) => {
  const incidentId = route.paramMap.get('incidentId');
  return inject(CommandDeviceStore).$session()?.incidentId === incidentId || inject(Router).createUrlTree(['/command', incidentId, 'who']);
};

/**
 * Tablet de mando (T-131 · contrato 37): como el marcador y la tablet del carro, va con el token del equipo; el oficial
 * entra con su nombre y su PIN. Con esa sesión usa las mismas rutas, la misma cola sin señal y las mismas pantallas del
 * oficial: por eso este módulo tiene su propio `HttpClient` (con `commandTabletInterceptor`) y sus propias instancias del
 * cliente, la cola y el tiempo real.
 */
const routes: Routes = [
  { path: 'pair', canActivate: [unpairedGuard], component: CommandPairComponent },
  {
    path: '',
    canActivate: [pairedGuard],
    providers: [
      provideHttpClient(withInterceptors([commandTabletInterceptor]), withRequestsMadeViaParent()),
      OperationsApi,
      OfficerApi,
      CommandBoardApi,
      PersonnelApi,
      TacticalMapApi,
      CommandTabletApi,
      {
        provide: OFFICER_OUTBOX_OPTIONS,
        useFactory: () => {
          const device = inject(CommandDeviceStore);
          return { db: 'gerab-command', session: () => device.$session()?.sessionToken ?? null };
        },
      },
      OfficerOutbox,
      // Contrato 68: el triage y los traslados salen por su propia cola, con la sesión del oficial ingresado.
      MassCasualtyApi,
      {
        provide: MASS_CASUALTY_OUTBOX_OPTIONS,
        useFactory: () => {
          const device = inject(CommandDeviceStore);
          return { db: 'gerab-command-mass-casualty', session: () => device.$session()?.sessionToken ?? null };
        },
      },
      MassCasualtyOutbox,
      // Contrato 70: la rehabilitación sale por su propia cola, con la sesión del oficial ingresado.
      ResponderHealthApi,
      {
        provide: RESPONDER_HEALTH_OUTBOX_OPTIONS,
        useFactory: () => {
          const device = inject(CommandDeviceStore);
          return { db: 'gerab-command-responder-health', session: () => device.$session()?.sessionToken ?? null };
        },
      },
      ResponderHealthOutbox,
      {
        provide: RealtimeService,
        useFactory: () => {
          const device = inject(CommandDeviceStore);
          const realtime = new RealtimeService();
          realtime.useDevice(() => device.$pairing()?.kioskToken ?? null);
          return realtime;
        },
      },
    ],
    children: [
      { path: '', pathMatch: 'full', component: CommandIncidentsComponent },
      { path: ':incidentId/who', component: CommandWhoComponent },
      { path: ':incidentId', canActivate: [sessionGuard], component: CommandHomeComponent },
      { path: '**', redirectTo: '' },
    ],
  },
];

export default routes;
