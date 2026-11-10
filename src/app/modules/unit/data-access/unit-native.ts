import { Injectable } from '@angular/core';
import type { BackgroundGeolocationPlugin } from '@capacitor-community/background-geolocation';
import { KeepAwake } from '@capacitor-community/keep-awake';
import { Capacitor, registerPlugin } from '@capacitor/core';
import { Device } from '@capacitor/device';
import { Geolocation } from '@capacitor/geolocation';
import { Network } from '@capacitor/network';

export type NativePosition = Readonly<{ lat: number; lng: number; accuracy: number; speedKmh?: number; headingDeg?: number }>;
export type BatteryState = Readonly<{ charging: boolean; level: number }>;
export type ConnectionState = Readonly<{ connected: boolean; type: string }>;
/** `locked`: solo se puede usar GERAB. `deviceOwner`: la tablet está provista y no se puede salir sin la administración. */
export type KioskState = Readonly<{ supported: boolean; locked: boolean; deviceOwner: boolean }>;

/** Modo kiosko nativo de la app (`KioskPlugin.java`, Lock Task de Android). */
interface KioskPlugin {
  status(): Promise<KioskState>;
  lock(): Promise<KioskState>;
  unlock(): Promise<KioskState>;
}

const Kiosk = registerPlugin<KioskPlugin>('Kiosk');
const BackgroundGeolocation = registerPlugin<BackgroundGeolocationPlugin>('BackgroundGeolocation');

/**
 * El equipo de la tablet del carro (T-045): pantalla encendida, GPS (también en segundo plano durante una salida),
 * batería, señal y modo kiosko. En la app nativa usa los plugins de Capacitor; en el navegador, lo que dé la web (y el
 * kiosko queda como paso manual de la revisión).
 */
@Injectable({ providedIn: 'root' })
export class UnitNativeDevice {
  readonly native = Capacitor.isNativePlatform();
  #wakeLock: { release(): Promise<void> } | null = null;

  /** La pantalla no se apaga mientras GERAB esté abierta. true si quedó así. */
  async keepAwake(): Promise<boolean> {
    try {
      if (this.native) {
        await KeepAwake.keepAwake();
        return (await KeepAwake.isKeptAwake()).isKeptAwake;
      }
      const wakeLock = (navigator as Navigator & { wakeLock?: { request(type: 'screen'): Promise<{ release(): Promise<void> }> } }).wakeLock;
      if (!wakeLock) return false;
      this.#wakeLock ??= await wakeLock.request('screen');
      return true;
    } catch {
      return false;
    }
  }

  async allowSleep() {
    try {
      if (this.native) await KeepAwake.allowSleep();
      else await this.#wakeLock?.release();
    } catch {
      // Nada que soltar.
    } finally {
      this.#wakeLock = null;
    }
  }

  /** Sigue la posición con la app abierta. Devuelve cómo dejar de seguirla. */
  async watchPosition(onPosition: (position: NativePosition) => void, onError: () => void = () => undefined): Promise<() => void> {
    if (this.native) {
      try {
        const id = await Geolocation.watchPosition({ enableHighAccuracy: true, maximumAge: 5000 }, (position, error) => {
          if (error || !position) return onError();
          onPosition(fromCoords(position.coords));
        });
        return () => void Geolocation.clearWatch({ id });
      } catch {
        onError();
        return () => undefined;
      }
    }
    if (!('geolocation' in navigator)) {
      onError();
      return () => undefined;
    }
    const id = navigator.geolocation.watchPosition(({ coords }) => onPosition(fromCoords(coords)), onError, { enableHighAccuracy: true, maximumAge: 5000 });
    return () => navigator.geolocation.clearWatch(id);
  }

  /** Una posición, para la revisión del equipo. null sin permiso o sin GPS. */
  async currentPosition(): Promise<NativePosition | null> {
    try {
      if (this.native) return fromCoords((await Geolocation.getCurrentPosition({ enableHighAccuracy: true, timeout: 15000 })).coords);
      return await new Promise((resolve) =>
        navigator.geolocation.getCurrentPosition(
          ({ coords }) => resolve(fromCoords(coords)),
          () => resolve(null),
          { enableHighAccuracy: true, timeout: 15000 },
        ),
      );
    } catch {
      return null;
    }
  }

  /**
   * Durante una salida, la posición también con la pantalla apagada o la app atrás (servicio de Android con aviso fijo).
   * Solo en la app nativa; devuelve cómo detenerlo.
   */
  async watchInBackground(vehicleCode: string, onPosition: (position: NativePosition) => void): Promise<() => void> {
    if (!this.native) return () => undefined;
    try {
      const id = await BackgroundGeolocation.addWatcher(
        {
          backgroundTitle: `${vehicleCode} en una salida`,
          backgroundMessage: 'GERAB registra la posición del carro hasta el 6-10.',
          requestPermissions: true,
          stale: false,
          distanceFilter: 20,
        },
        (location) => {
          if (!location) return;
          onPosition({
            lat: location.latitude,
            lng: location.longitude,
            accuracy: location.accuracy,
            ...(location.speed === null ? {} : { speedKmh: Math.round(location.speed * 3.6) }),
            ...(location.bearing === null ? {} : { headingDeg: Math.round(location.bearing) }),
          });
        },
      );
      return () => void BackgroundGeolocation.removeWatcher({ id });
    } catch {
      return () => undefined;
    }
  }

  async battery(): Promise<BatteryState | null> {
    try {
      if (this.native) {
        const info = await Device.getBatteryInfo();
        return { charging: !!info.isCharging, level: Math.round((info.batteryLevel ?? 0) * 100) };
      }
      const battery = await (navigator as Navigator & { getBattery?(): Promise<{ charging: boolean; level: number }> }).getBattery?.();
      return battery ? { charging: battery.charging, level: Math.round(battery.level * 100) } : null;
    } catch {
      return null;
    }
  }

  async connection(): Promise<ConnectionState> {
    if (this.native) {
      try {
        const status = await Network.getStatus();
        return { connected: status.connected, type: CONNECTION_LABELS[status.connectionType] ?? status.connectionType };
      } catch {
        // Sigue con lo de la web.
      }
    }
    const type = (navigator as Navigator & { connection?: { effectiveType?: string } }).connection?.effectiveType;
    return { connected: navigator.onLine, type: type ? type.toUpperCase() : '' };
  }

  /** Avisa cuando vuelve la señal (la cola envía al tiro). Devuelve cómo dejar de escuchar. */
  async onReconnect(callback: () => void): Promise<() => void> {
    if (!this.native) return () => undefined;
    try {
      const handle = await Network.addListener('networkStatusChange', (status) => status.connected && callback());
      return () => void handle.remove();
    } catch {
      return () => undefined;
    }
  }

  async kiosk(): Promise<KioskState> {
    if (!this.native) return { supported: false, locked: false, deviceOwner: false };
    try {
      return await Kiosk.status();
    } catch {
      return { supported: false, locked: false, deviceOwner: false };
    }
  }

  /** Suelta la pantalla: al desvincular la tablet, para que la administración pueda volver a configurarla. */
  async unlockKiosk(): Promise<void> {
    if (!this.native) return;
    try {
      await Kiosk.unlock();
    } catch {
      // No estaba fijada.
    }
  }

  /** Fija la pantalla en GERAB. Sin la tablet provista como propietaria del equipo, Android pide confirmar (fijación). */
  async lockKiosk(): Promise<KioskState> {
    if (!this.native) return this.kiosk();
    try {
      return await Kiosk.lock();
    } catch {
      return this.kiosk();
    }
  }
}

const CONNECTION_LABELS: Record<string, string> = { wifi: 'Wi-Fi', cellular: 'Datos móviles', none: 'Sin conexión', unknown: '' };

function fromCoords(coords: { latitude: number; longitude: number; accuracy: number; speed?: number | null; heading?: number | null }): NativePosition {
  return {
    lat: coords.latitude,
    lng: coords.longitude,
    accuracy: coords.accuracy,
    ...(coords.speed == null || Number.isNaN(coords.speed) ? {} : { speedKmh: Math.round(coords.speed * 3.6) }),
    ...(coords.heading == null || Number.isNaN(coords.heading) ? {} : { headingDeg: Math.round(coords.heading) }),
  };
}
