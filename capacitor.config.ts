import type { CapacitorConfig } from '@capacitor/cli';

/** App nativa (Android/iOS) de app.gerab.cl: empaqueta el build de `main`. */
const config: CapacitorConfig = {
  appId: 'cl.gerab.app',
  appName: 'Gerab',
  webDir: 'dist/main/browser',
  android: {
    // background-geolocation: sin esto Android deja de entregar posiciones a los 5 minutos con la app atrás (T-045).
    useLegacyBridge: true,
  },
  experimental: {
    ios: {
      // @capacitor-firebase/messaging con Swift Package Manager: evita el choque de identidad de paquetes (README del plugin).
      spm: { packageOptions: { '@capacitor-firebase/messaging': { symlink: true } } },
    },
  },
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
