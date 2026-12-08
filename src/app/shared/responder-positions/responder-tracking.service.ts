import { computed, inject, Injectable, NgZone, signal } from '@angular/core';
import type { BackgroundGeolocationPlugin } from '@capacitor-community/background-geolocation';
import { App } from '@capacitor/app';
import { Capacitor, registerPlugin } from '@capacitor/core';
import { Device } from '@capacitor/device';
import { firstValueFrom, Subject } from 'rxjs';
import { LocationPermission, PositionPointRequestDto } from 'src/app/core/api/operations/models';
import { MyTracking, MySafety, TrackingSession } from './responder-positions';
import { ResponderPositionsApi } from './responder-positions.api';

const BackgroundGeolocation = registerPlugin<BackgroundGeolocationPlugin>('BackgroundGeolocation');
const QUEUE_KEY = 'gerab.responder-positions.queue';
/** Tope de la cola sin señal: 2 horas a 15 s son 480 puntos; se guardan hasta 2.000. */
const QUEUE_MAX = 2000;
const BATCH_MAX = 500;
/** Menos de 1 km/h es «quieto». */
const STILL_KMH = 1;

type QueuedPoint = PositionPointRequestDto & { sessionId: string };
/** Un punto guardado, para el detector de inmovilidad del contrato 58. */
export type KeptPoint = Readonly<{ lat: number; lng: number; accuracyM: number | null; at: number }>;
/** Contrato 58: durante un SOS o un MAYDAY sobre él, cada 5 s y lote cada 10 s (también sin señal). */
const MAYDAY_INTERVAL_S = 5;
const MAYDAY_BATCH_S = 10;

/**
 * La ubicación del voluntario mientras está en la emergencia (contrato 57, T-112). El celular no decide solo: pregunta
 * la sesión (`GET /me/tracking`) al abrir la app, al volver a ella, al responder una alarma y con el push silencioso
 * `RESPONDER_TRACKING`. Con una sesión activa sigue la posición con el plugin de segundo plano que ya usa la tablet
 * (servicio con aviso fijo en Android, indicador azul en iOS), guarda un punto cada 15 s en movimiento, 30 s quieto y
 * 60 s con batería baja, y manda lotes cada 30 s. Sin señal, los puntos quedan en el equipo y salen al recuperarla.
 * Cuando el backend dice que la sesión terminó, se detiene. En el navegador sigue la posición solo con la página abierta.
 */
@Injectable({ providedIn: 'root' })
export class ResponderTrackingService {
  readonly #api = inject(ResponderPositionsApi);
  readonly #zone = inject(NgZone);
  readonly #native = Capacitor.isNativePlatform();

  readonly $tracking = signal<MyTracking | null>(null);
  readonly $session = computed<TrackingSession | null>(() => (this.$tracking()?.active ? (this.$tracking()?.session ?? null) : null));
  readonly $paused = computed(() => {
    const until = this.$session()?.pausedUntil;
    return !!until && new Date(until).getTime() > Date.now();
  });
  readonly $permission = signal<LocationPermission | null>(null);
  readonly $pending = signal(readQueue().length);
  readonly $lastSentAt = signal<string | null>(null);
  readonly $recording = signal(false);
  /** Contrato 58: lo que mide el celular y lo que muestra (`null` sin sesión de emergencia). */
  readonly $safety = computed<MySafety | null>(() => this.$session()?.safety ?? null);
  /** Contrato 58: SOS enviado desde este celular (aunque no haya llegado): sube la frecuencia sin esperar al backend. */
  readonly $sosLocal = signal(false);
  readonly $fast = computed(() => this.$sosLocal() || !!this.$safety()?.inMayday);
  readonly $lastPoint = signal<KeptPoint | null>(null);
  /** Cada punto guardado (contrato 58). */
  readonly points$ = new Subject<KeptPoint>();

  #stopWatch: (() => void) | null = null;
  #lastKept = 0;
  #kept = 0;
  #battery: number | null = null;
  #flushTimer: ReturnType<typeof setInterval> | null = null;
  #flushEvery = 0;
  #started = false;
  #refreshing: Promise<void> | null = null;

  /** Con sesión iniciada: pide la sesión y la vuelve a pedir al volver a la app. */
  start() {
    if (this.#started) return;
    this.#started = true;
    void this.refresh();
    if (this.#native) void App.addListener('appStateChange', ({ isActive }) => isActive && this.#zone.run(() => void this.refresh()));
    window.addEventListener('online', () => void this.#flush());
  }

  /** Al cerrar sesión: deja de registrar y olvida la cola. */
  async stop() {
    this.#started = false;
    this.#stopRecording();
    this.$tracking.set(null);
    this.$sosLocal.set(false);
    this.$lastPoint.set(null);
    writeQueue([]);
    this.$pending.set(0);
  }

  /** Pregunta la sesión y arranca o detiene el registro. Se llama también desde el push y al responder la alarma. */
  refresh(): Promise<void> {
    this.#refreshing ??= (async () => {
      try {
        const tracking = await firstValueFrom(this.#api.myTracking());
        this.#apply(tracking);
      } catch {
        // Sin señal: se sigue como estaba; la cola espera.
      } finally {
        this.#refreshing = null;
      }
    })();
    return this.#refreshing;
  }

  async pause(): Promise<void> {
    this.#apply(await firstValueFrom(this.#api.pause(15)));
  }

  async resume(): Promise<void> {
    this.#apply(await firstValueFrom(this.#api.resume()));
  }

  /** Manda ya lo que haya en la cola (el SOS no espera el próximo lote). */
  flushNow(): Promise<void> {
    return this.#flush();
  }

  #apply(tracking: MyTracking) {
    this.$tracking.set(tracking);
    const session = this.$session();
    if (!tracking.active) this.$sosLocal.set(false);
    // Con un SOS o un MAYDAY no hay pausa que valga: se sigue registrando.
    if (session && (!this.$paused() || this.$fast())) {
      if (!this.$recording()) void this.#startRecording(session);
      else this.#scheduleFlush();
    } else this.#stopRecording();
    if (this.$pending()) void this.#flush();
  }

  /** Cada cuánto sale el lote: el de la sesión, o 10 s durante un MAYDAY. */
  #scheduleFlush() {
    const session = this.$session();
    if (!session) return;
    const every = (this.$fast() ? Math.min(MAYDAY_BATCH_S, session.batchSeconds || 30) : session.batchSeconds || 30) * 1000;
    if (this.#flushTimer && every === this.#flushEvery) return;
    if (this.#flushTimer) clearInterval(this.#flushTimer);
    this.#flushEvery = every;
    this.#flushTimer = setInterval(() => void this.#flush(), every);
  }

  /** Contrato 58: lo que dice el lote de la seguridad y la pausa; si entró o salió de un MAYDAY, se vuelve a pedir la sesión. */
  #applyBatchSession(result: { pausedUntil: string | null; safety: MySafety | null }) {
    const tracking = this.$tracking();
    if (!tracking?.session) return;
    const wasFast = !!tracking.session.safety?.inMayday;
    this.$tracking.set({ ...tracking, session: { ...tracking.session, pausedUntil: result.pausedUntil, ...(result.safety ? { safety: result.safety } : {}) } });
    if (result.safety && result.safety.inMayday !== wasFast) void this.refresh();
    else this.#scheduleFlush();
  }

  async #startRecording(session: TrackingSession) {
    this.$recording.set(true);
    this.#lastKept = 0;
    const title = session.reason === 'TEST' ? 'Prueba de ubicación' : session.incidentNumber ? `${session.isDrill ? 'Simulacro S-' : 'Emergencia N° '}${session.incidentNumber}` : 'Emergencia';
    const onPoint = (lat: number, lng: number, accuracy: number | null, speedMs: number | null, bearing: number | null) =>
      this.#zone.run(() => this.#keep(lat, lng, accuracy, speedMs === null ? null : speedMs * 3.6, bearing));
    if (this.#native) {
      try {
        const id = await BackgroundGeolocation.addWatcher(
          {
            backgroundTitle: title,
            backgroundMessage: 'GERAB comparte tu ubicación con el mando mientras estás en la emergencia.',
            requestPermissions: true,
            stale: false,
            distanceFilter: 0,
          },
          (location, error) => {
            if (error) {
              if (error.code === 'NOT_AUTHORIZED') this.#zone.run(() => void this.#reportPermission('DENIED'));
              return;
            }
            if (location) onPoint(location.latitude, location.longitude, location.accuracy, location.speed, location.bearing);
          },
        );
        this.#stopWatch = () => void BackgroundGeolocation.removeWatcher({ id });
        void this.#reportPermission('ALWAYS');
      } catch {
        this.$recording.set(false);
        void this.#reportPermission('DENIED');
        return;
      }
    } else if ('geolocation' in navigator) {
      const id = navigator.geolocation.watchPosition(
        ({ coords }) => onPoint(coords.latitude, coords.longitude, coords.accuracy, coords.speed, coords.heading),
        () => void this.#reportPermission('DENIED'),
        { enableHighAccuracy: true, maximumAge: 5000 },
      );
      this.#stopWatch = () => navigator.geolocation.clearWatch(id);
      void this.#reportPermission('WHEN_IN_USE');
    }
    this.#scheduleFlush();
    void this.#readBattery();
  }

  #stopRecording() {
    this.#stopWatch?.();
    this.#stopWatch = null;
    if (this.#flushTimer) clearInterval(this.#flushTimer);
    this.#flushTimer = null;
    this.#flushEvery = 0;
    this.$recording.set(false);
  }

  /** Guarda el punto si ya pasó el intervalo que toca (en movimiento, quieto o con batería baja). */
  #keep(lat: number, lng: number, accuracy: number | null, speedKmh: number | null, heading: number | null) {
    const session = this.$session();
    if (!session) return;
    const now = Date.now();
    const lowBattery = this.#battery !== null && this.#battery < session.lowBatteryPct;
    const still = speedKmh !== null && speedKmh < STILL_KMH;
    const interval = (this.$fast() ? MAYDAY_INTERVAL_S : lowBattery ? session.lowBatteryIntervalSeconds : still ? session.stationaryIntervalSeconds : session.intervalSeconds) * 1000;
    if (now - this.#lastKept < interval - 500) return;
    this.#lastKept = now;
    if (++this.#kept % 10 === 0) void this.#readBattery();
    const point: QueuedPoint = {
      sessionId: session.id,
      id: crypto.randomUUID(),
      at: new Date(now).toISOString(),
      lat,
      lng,
      ...(accuracy !== null ? { accuracyM: Math.round(accuracy) } : {}),
      ...(speedKmh !== null ? { speedKmh: Math.round(speedKmh) } : {}),
      ...(heading !== null && !Number.isNaN(heading) ? { headingDeg: Math.round(heading) } : {}),
      ...(this.#battery !== null ? { batteryPct: this.#battery } : {}),
    };
    const kept: KeptPoint = { lat, lng, accuracyM: accuracy === null ? null : Math.round(accuracy), at: now };
    this.$lastPoint.set(kept);
    this.points$.next(kept);
    const queue = [...readQueue(), point].slice(-QUEUE_MAX);
    writeQueue(queue);
    this.$pending.set(queue.length);
  }

  #flushing = false;

  /** Manda la cola por sesión, de a 500. Lo aceptado, repetido o rechazado sale de la cola; sin señal, queda. */
  async #flush() {
    if (this.#flushing) return;
    this.#flushing = true;
    try {
      let queue = readQueue();
      const sessions = [...new Set(queue.map((p) => p.sessionId))];
      for (const sessionId of sessions) {
        const points = queue.filter((p) => p.sessionId === sessionId).slice(0, BATCH_MAX);
        if (!points.length) continue;
        try {
          const result = await firstValueFrom(this.#api.sendBatch({ sessionId, points: points.map(({ sessionId: _s, ...p }) => p) }));
          const sent = new Set(points.map((p) => p.id));
          queue = readQueue().filter((p) => !sent.has(p.id));
          writeQueue(queue);
          this.$lastSentAt.set(new Date().toISOString());
          if (sessionId === this.$session()?.id && !result.session.active) {
            this.#stopRecording();
            void this.refresh();
          } else if (sessionId === this.$session()?.id) this.#applyBatchSession(result.session);
        } catch (error) {
          const code = (error as { error?: { code?: string }; status?: number })?.error?.code;
          // La sesión no existe o no es mía, o el cuerpo apagó la ubicación: esos puntos no van a entrar nunca.
          if (code === 'NO_TRACKING_SESSION' || code === 'TRACKING_DISABLED') {
            queue = readQueue().filter((p) => p.sessionId !== sessionId);
            writeQueue(queue);
            if (sessionId === this.$session()?.id) void this.refresh();
          }
        }
      }
      this.$pending.set(readQueue().length);
    } finally {
      this.#flushing = false;
    }
  }

  async #readBattery() {
    try {
      const info = await Device.getBatteryInfo();
      this.#battery = info.batteryLevel === undefined ? null : Math.round(info.batteryLevel * 100);
    } catch {
      this.#battery = null;
    }
  }

  /** El permiso del teléfono, al abrir la sesión y cada vez que cambia: sin «Siempre», el mando ve «sin permiso». */
  async #reportPermission(permission: LocationPermission) {
    if (this.$permission() === permission) return;
    this.$permission.set(permission);
    try {
      const info = await Device.getInfo();
      const app = this.#native ? await App.getInfo().catch(() => null) : null;
      const tracking = await firstValueFrom(
        this.#api.device({ permission, platform: info.platform === 'ios' ? 'IOS' : info.platform === 'android' ? 'ANDROID' : 'WEB', osVersion: info.osVersion ?? null, appVersion: app?.version ?? null }),
      );
      this.$tracking.set(tracking);
    } catch {
      // Se vuelve a informar en la próxima sesión.
    }
  }
}

function readQueue(): QueuedPoint[] {
  try {
    return JSON.parse(localStorage.getItem(QUEUE_KEY) ?? '[]') as QueuedPoint[];
  } catch {
    return [];
  }
}

function writeQueue(queue: readonly QueuedPoint[]) {
  try {
    localStorage.setItem(QUEUE_KEY, JSON.stringify(queue));
  } catch {
    // Sin espacio: se pierde lo más viejo en la próxima escritura.
  }
}
