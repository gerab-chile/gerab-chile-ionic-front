import { ChangeDetectionStrategy, Component, effect, inject, untracked } from '@angular/core';
import { IonApp, IonRouterOutlet } from '@ionic/angular';
import { NgxSonnerToaster } from 'ngx-sonner';
import { ConfirmDialogComponent, ToastComponent } from 'src/ui';
import { NativeService } from './core/services/native';
import { PushService } from './core/services/push';
import { AuthService } from './modules/auth/pages/data-access';
import { ThemeService } from './core/services/theme.service';
import { ResponsiveHelperComponent } from './shared/components/responsive-helper/responsive-helper.component';

@Component({
  selector: 'app-root',
  templateUrl: './app.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IonApp, IonRouterOutlet, ResponsiveHelperComponent, NgxSonnerToaster, ToastComponent, ConfirmDialogComponent],
})
export class AppComponent {
  readonly themeService = inject(ThemeService);
  readonly #native = inject(NativeService);
  readonly #push = inject(PushService);
  readonly #auth = inject(AuthService);

  constructor() {
    this.#native.init();
    effect(() => this.#native.setStatusBarDark(this.themeService.$resolvedMode() === 'dark'));
    // Con sesión, el celular se registra para recibir las alarmas (push · contrato 08).
    effect(() => {
      if (this.#auth.$user()) untracked(() => void this.#push.register());
    });
  }
}
