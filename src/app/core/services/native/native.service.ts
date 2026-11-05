import { DOCUMENT, inject, Injectable } from '@angular/core';
import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { Keyboard } from '@capacitor/keyboard';
import { SplashScreen } from '@capacitor/splash-screen';
import { StatusBar, Style } from '@capacitor/status-bar';
import { Location } from '@angular/common';

/**
 * Integración con Android/iOS (Capacitor). En la web (app.gerab.cl) no hace nada.
 * Se inicia una sola vez desde AppComponent.
 */
@Injectable({ providedIn: 'root' })
export class NativeService {
  readonly #document = inject(DOCUMENT);
  readonly #location = inject(Location);

  readonly isNative = Capacitor.isNativePlatform();
  readonly platform = Capacitor.getPlatform() as 'web' | 'android' | 'ios';

  async init() {
    if (!this.isNative) return;
    this.#document.documentElement.classList.add('native', this.platform);

    // Botón "atrás" de Android: navega hacia atrás y, en la raíz, cierra la app.
    App.addListener('backButton', ({ canGoBack }) => (canGoBack ? this.#location.back() : App.exitApp()));

    if (this.platform === 'ios') Keyboard.setAccessoryBarVisible({ isVisible: true }).catch(() => undefined);

    await SplashScreen.hide();
  }

  /**
   * Descarga un archivo desde una URL externa (por ejemplo, una URL firmada de S3 con `Content-Disposition: attachment`).
   * En la web baja el archivo sin salir de la página; en Android/iOS lo abre el navegador del sistema, que lo descarga.
   */
  download(url: string) {
    if (this.isNative) {
      window.open(url, '_blank');
      return;
    }
    const link = this.#document.createElement('a');
    link.href = url;
    link.rel = 'noopener';
    this.#document.body.appendChild(link);
    link.click();
    link.remove();
  }

  /** Iconos de la barra de estado según el modo claro/oscuro. */
  setStatusBarDark(dark: boolean) {
    if (!this.isNative) return;
    StatusBar.setStyle({ style: dark ? Style.Dark : Style.Light }).catch(() => undefined);
  }
}
