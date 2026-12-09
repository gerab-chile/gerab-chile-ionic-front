import { FirstResponderOverlayComponent } from 'src/app/shared/first-responder';
import { ChangeDetectionStrategy, Component, effect, inject, untracked } from '@angular/core';
import { IonApp, IonRouterOutlet } from '@ionic/angular';
import { NgxSonnerToaster } from 'ngx-sonner';
import { ConfirmDialogComponent, EnvironmentBandComponent, ToastComponent } from 'src/ui';
import { environment } from 'src/environments/environment';
import { NativeService } from './core/services/native';
import { PushService } from './core/services/push';
import { ResponderSafetyOverlayComponent, ResponderTrackingService } from './shared/responder-positions';
import { AuthService } from './modules/auth/pages/data-access';
import { ThemeService } from './core/services/theme.service';
import { ResponsiveHelperComponent } from './shared/components/responsive-helper/responsive-helper.component';

@Component({
  selector: 'app-root',
  templateUrl: './app.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IonApp, IonRouterOutlet, ResponsiveHelperComponent, NgxSonnerToaster, ToastComponent, ConfirmDialogComponent, EnvironmentBandComponent, ResponderSafetyOverlayComponent, FirstResponderOverlayComponent],
})
export class AppComponent {
  readonly themeService = inject(ThemeService);
  readonly #native = inject(NativeService);
  readonly #push = inject(PushService);
  readonly #auth = inject(AuthService);
  readonly #tracking = inject(ResponderTrackingService);
  /** Develop y local muestran la banda de ambiente; producción, nunca (Anexo A). */
  protected readonly envBand = environment.name === 'production' ? null : environment.name;

  constructor() {
    this.#native.init();
    effect(() => this.#native.setStatusBarDark(this.themeService.$resolvedMode() === 'dark'));
    // Con sesión, el celular se registra para recibir las alarmas (push · contrato 08).
    effect(() => {
      if (this.#auth.$user()) untracked(() => void this.#push.register());
    });
    // Contrato 57: la ubicación del voluntario mientras está en una emergencia (pregunta la sesión al backend).
    effect(() => {
      if (this.#auth.$user()) untracked(() => this.#tracking.start());
    });
    this.#auth.onBeforeLogout(() => this.#tracking.stop());
  }
}
