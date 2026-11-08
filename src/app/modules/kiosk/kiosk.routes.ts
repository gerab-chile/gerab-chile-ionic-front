import { inject } from '@angular/core';
import { Router, Routes } from '@angular/router';
import { KioskDeviceStore } from './data-access';
import { KioskBoardComponent } from './pages/board/kiosk-board.component';
import { KioskPairComponent } from './pages/pair/kiosk-pair.component';

/** Sin vínculo con un cuartel, la tablet va a vincularse. El vínculo se lee del almacenamiento seguro al arrancar. */
const pairedGuard = async () => {
  const device = inject(KioskDeviceStore);
  const router = inject(Router);
  await device.load();
  return !!device.$pairing() || router.createUrlTree(['/kiosk/pair']);
};
const unpairedGuard = async () => {
  const device = inject(KioskDeviceStore);
  const router = inject(Router);
  await device.load();
  return !device.$pairing() || router.createUrlTree(['/kiosk']);
};

/**
 * Marcador del cuartel (M5 · T-043 · lienzo-central/07 · contrato 09). Tablet fija vinculada a un cuartel: no usa
 * sesión de usuario, sino el token del equipo.
 */
const routes: Routes = [
  { path: '', pathMatch: 'full', canActivate: [pairedGuard], component: KioskBoardComponent },
  { path: 'pair', canActivate: [unpairedGuard], component: KioskPairComponent },
  { path: '**', redirectTo: '' },
];

export default routes;
