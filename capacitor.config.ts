import type { CapacitorConfig } from '@capacitor/cli';

/** App nativa (Android/iOS) de app.gerab.cl: empaqueta el build de `main`. */
const config: CapacitorConfig = {
  appId: 'cl.gerab.app',
  appName: 'Gerab',
  webDir: 'dist/main/browser',
  plugins: {
    SplashScreen: {
      launchAutoHide: false,
    },
    Keyboard: {
      resizeOnFullScreen: true,
    },
  },
};

export default config;
