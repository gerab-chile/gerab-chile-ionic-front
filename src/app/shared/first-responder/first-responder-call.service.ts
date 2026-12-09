import { computed, inject, Injectable, signal } from '@angular/core';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { firstValueFrom } from 'rxjs';
import { FirstResponderEventRequestDto, FirstResponderResponseRequestDto } from 'src/app/core/api/operations/models';
import { AlarmToneService } from 'src/app/core/services/alarm-tone';
import { readApiError } from 'src/app/core/utils';
import { ResponderTrackingService } from 'src/app/shared/responder-positions';
import { ToastService } from 'src/ui';
import {
  aedCandidates,
  distanceMeters,
  enoughText,
  FirstResponderAnswer,
  FirstResponderCall,
  firstResponderAed,
  firstResponderErrorText,
  FirstResponderEventType,
  FirstResponderResponse,
  firstResponderShouldRing,
  LatLng,
} from './first-responder';
import { FirstResponderApi } from './first-responder.api';

/** Lo que trae el push `FIRST_RESPONDER` (`data`, todo en texto). */
export type FirstResponderPush = Readonly<{ kind?: string; callId?: string; lat?: string; lng?: string; radiusMeters?: string; stationWithin?: string; drill?: string }>;

/** Una ubicación del teléfono con su hora (ms). */
export type KnownLocation = LatLng & Readonly<{ at: number; accuracyM: number | null }>;

/**
 * - `RINGING`: el aviso a pantalla completa, con «Voy», «Voy con el DEA» y «No puedo».
 * - `GOING`: va; RCP, el DEA, «Llegué», «Tengo el DEA» y «Me retiro».
 * - `ENDED`: el aviso terminó (bastan, se canceló o llegó el carro): un texto y «Cerrar».
 */
export type FirstResponderPhase = 'RINGING' | 'GOING' | 'ENDED';

type Pending = Readonly<{ callId: string; kind: 'answer'; body: FirstResponderResponseRequestDto }> | Readonly<{ callId: string; kind: 'event'; body: FirstResponderEventRequestDto }>;

/** La última ubicación del teléfono: nunca sale del equipo (la usa la regla; en iOS la leerá la extensión del push). */
const LOCATION_KEY = 'gerab.last-location';
const QUEUE_KEY = 'gerab.first-responder.queue';
const CURRENT_KEY = 'gerab.first-responder.current';
/** Android pide una ubicación rápida con este tope; si no llega, la última conocida. */
const LOCATE_TIMEOUT_MS = 10_000;
const FLUSH_MS = 15_000;

/**
 * El celular del primer respondedor (contrato 60, T-069). El backend no sabe dónde está nadie: el aviso llega a todos los
 * habilitados y **el celular decide si suena** con `firstResponderShouldRing` (su ubicación de 15 minutos o menos dentro
 * del radio; si no, su cuartel). Elige el DEA en el camino con `firstResponderAed`.
 *
 * Con «Voy» manda su punto de ese momento y el backend abre su sesión de ubicación (contrato 57, `FIRST_RESPONDER`), que
 * sigue `ResponderTrackingService`. Las respuestas y «Llegué», «Tengo el DEA» y «Me retiro» se guardan en el equipo si
 * no hay señal y salen al recuperarla, con la hora real del toque.
 *
 * Llega por el push (app abierta, o al tocar la notificación) y, en la web, por `first-responder.updated` del cuerpo.
 */
@Injectable({ providedIn: 'root' })
export class FirstResponderCallService {
  readonly #api = inject(FirstResponderApi);
  readonly #tones = inject(AlarmToneService);
  readonly #toast = inject(ToastService);
  readonly #tracking = inject(ResponderTrackingService);

  readonly $call = signal<FirstResponderCall | null>(null);
  readonly $phase = signal<FirstResponderPhase | null>(null);
  /** La ubicación con que se decidió (o la de «Voy»). */
  readonly $me = signal<KnownLocation | null>(null);
  readonly $answer = signal<FirstResponderAnswer | null>(null);
  readonly $response = signal<FirstResponderResponse | null>(null);
  readonly $done = signal<ReadonlySet<FirstResponderEventType>>(new Set());
  /** El texto de cierre (`ENDED`). */
  readonly $endedText = signal<string | null>(null);
  readonly $busy = signal<string | null>(null);
  readonly $pending = signal(readQueue().length);
  /** Con «Ocultar»: sigue yendo, con un botón para volver. */
  readonly $minimized = signal(false);

  /** La distancia desde mi ubicación (null sin ella: sonó por el cuartel). */
  readonly $distanceM = computed(() => {
    const call = this.$call();
    const answer = this.$answer();
    if (answer?.distanceM !== null && answer?.distanceM !== undefined) return answer.distanceM;
    const me = this.$me();
    return call && me ? Math.round(distanceMeters(me, call.point)) : null;
  });
  /** El DEA en el camino: el que guardó el backend con «Voy», o el que elige la regla con mi ubicación. */
  readonly $aed = computed(() => {
    const call = this.$call();
    if (!call) return null;
    const saved = this.$answer()?.aed;
    if (saved) return { ...saved, toSceneM: Math.round(distanceMeters(saved.point, call.point)) };
    const me = this.$me();
    const chosen = firstResponderAed(me, call.point, aedCandidates(call));
    return chosen ? { ...chosen, toSceneM: Math.round(distanceMeters(chosen, call.point)) } : null;
  });

  /** callIds ya vistos (el mismo aviso llega por push y por tiempo real). */
  readonly #seen = new Set<string>();
  /** Avisos que no eran para este voluntario (404 NOT_NOTIFIED): no se vuelven a pedir. */
  readonly #notMine = new Set<string>();
  #started = false;

  /** Al montar la pantalla completa: guarda las ubicaciones que ya obtiene la app y vacía la cola al recuperar señal. */
  start() {
    if (this.#started) return;
    this.#started = true;
    this.#tracking.points$.subscribe((point) => saveLocation({ lat: point.lat, lng: point.lng, at: point.at, accuracyM: point.accuracyM }));
    window.addEventListener('online', () => void this.flush());
    document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && void this.flush());
    setInterval(() => this.$pending() && void this.flush(), FLUSH_MS);
  }

  /** Con sesión (y permiso de responder alarmas): recupera el aviso en curso y manda lo que quedó sin señal. */
  restore() {
    const current = readCurrent();
    if (current && !this.$call()) void this.open(current, { restore: true });
    void this.flush();
  }

  /** Al cerrar sesión: la pantalla y el aviso en curso no pasan a otra cuenta. */
  reset() {
    this.dismiss();
    writeQueue([]);
    this.$pending.set(0);
    this.#seen.clear();
    this.#notMine.clear();
  }

  // ---------- Entradas ----------

  /** El push `CALL` con la app abierta: decide si suena con la regla; si no, no muestra nada. */
  async receive(data: FirstResponderPush) {
    const callId = data.callId;
    if (!callId || this.#seen.has(callId) || this.$call()?.id === callId) return;
    const lat = Number(data.lat);
    const lng = Number(data.lng);
    const radiusMeters = Number(data.radiusMeters);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || !Number.isFinite(radiusMeters)) return void this.open(callId);
    this.#seen.add(callId);
    const me = await this.#locate();
    const ring = firstResponderShouldRing({ scene: { lat, lng }, radiusMeters, stationWithin: data.stationWithin === 'true', me: me ? { ...me, at: new Date(me.at) } : null, now: new Date() });
    if (ring) await this.#load(callId, me, true);
  }

  /** Tocar la notificación (el sistema ya decidió que sonara) o recuperar el aviso en curso al abrir la app. */
  async open(callId: string, options: { restore?: boolean } = {}) {
    this.#seen.add(callId);
    await this.#load(callId, recentLocation(), !options.restore);
    // Se muestra de inmediato; la distancia y el DEA en el camino se actualizan con la ubicación del momento.
    if (this.$call()?.id === callId && !this.$answer()) {
      const fresh = await currentPosition();
      if (fresh && this.$call()?.id === callId) {
        saveLocation(fresh);
        this.$me.set(fresh);
      }
    }
  }

  /** `first-responder.updated` del cuerpo: el aviso en pantalla se actualiza; uno nuevo se pregunta (web). */
  async updated(callId: string | undefined) {
    if (!callId) return;
    if (this.$call()?.id === callId) return void this.refresh();
    if (this.#seen.has(callId) || this.#notMine.has(callId) || this.$phase() === 'GOING') return;
    try {
      const call = await firstValueFrom(this.#api.call(callId));
      this.#seen.add(callId);
      if (call.status === 'CLOSED' || call.myResponse) return;
      const me = await this.#locate();
      const ring = firstResponderShouldRing({ scene: call.point, radiusMeters: call.radiusMeters, stationWithin: call.stationWithin, me: me ? { ...me, at: new Date(me.at) } : null, now: new Date() });
      if (ring) this.#show(call, me, true);
    } catch (error) {
      if (readApiError(error).status === 404) this.#notMine.add(callId);
    }
  }

  /** Los push que cierran la pantalla: `ENOUGH`, `CANCELLED` y `VEHICLE_ARRIVED`. */
  closed(data: FirstResponderPush) {
    const call = this.$call();
    if (!call || (data.callId && data.callId !== call.id)) return;
    if (data.kind === 'ENOUGH') {
      if (this.$phase() === 'RINGING') this.#end(enoughText(call.going || call.enough));
      return;
    }
    if (data.kind === 'VEHICLE_ARRIVED') return this.#end('Llegó el carro: entrega el paciente y cuéntale lo que hiciste.');
    this.#end(this.$phase() === 'GOING' ? 'Se canceló el aviso. Ya no hace falta que vayas.' : 'Ya no hace falta. Gracias.');
  }

  /** Vuelve a pedir el aviso en pantalla (estado, cuántos van). */
  async refresh() {
    const call = this.$call();
    if (!call) return;
    try {
      const next = await firstValueFrom(this.#api.call(call.id));
      this.$call.set(next);
      if (next.status === 'CLOSED') this.#end(this.$phase() === 'GOING' ? 'El aviso se cerró: llegó el carro o terminó la emergencia.' : 'Ya no hace falta. Gracias.');
      else if (next.status === 'ENOUGH' && this.$phase() === 'RINGING') this.#end(enoughText(next.going));
    } catch {
      // Sin señal: queda como estaba.
    }
  }

  // ---------- Acciones ----------

  /** «Voy», «Voy con el DEA» o «No puedo». Con «Voy» manda el punto de este momento. */
  async answer(response: FirstResponderResponse) {
    const call = this.$call();
    if (!call || this.$busy()) return;
    this.$busy.set(response);
    this.#tones.stop();
    const at = new Date().toISOString();
    const going = response !== 'NOT_AVAILABLE';
    const me = going ? ((await this.#locate()) ?? this.$me()) : null;
    if (me) this.$me.set(me);
    const aedId = response === 'GOING_WITH_AED' ? (this.$aed()?.id ?? null) : null;
    const body: FirstResponderResponseRequestDto = {
      id: crypto.randomUUID(),
      response,
      at,
      ...(me ? { point: { lat: me.lat, lng: me.lng, accuracyM: me.accuracyM } } : {}),
      ...(aedId ? { aedId } : {}),
    };
    this.$response.set(response);
    if (!going) {
      this.#end(null);
      this.#toast.show('Listo. Avisaste que no puedes.', 'success');
    } else {
      this.$phase.set('GOING');
      writeCurrent(call.id);
    }
    try {
      const result = await firstValueFrom(this.#api.answer(call.id, body));
      if (going) {
        this.$answer.set(result);
        if (result.warnings.includes('ENOUGH_ALREADY')) this.#toast.show('Ya iban suficientes, pero quedó registrado que vas.', 'warning');
        void this.#tracking.refresh();
      }
    } catch (error) {
      this.#failed(call.id, { callId: call.id, kind: 'answer', body }, error);
    } finally {
      this.$busy.set(null);
    }
  }

  /** «Llegué», «Tengo el DEA» o «Me retiro» (este termina la ubicación). */
  async event(type: FirstResponderEventType) {
    const call = this.$call();
    if (!call || this.$busy()) return;
    this.$busy.set(type);
    const body: FirstResponderEventRequestDto = { id: crypto.randomUUID(), type, at: new Date().toISOString() };
    this.$done.update((done) => new Set([...done, type]));
    if (type === 'LEFT') this.#end(null);
    try {
      await firstValueFrom(this.#api.event(call.id, body));
      if (type === 'LEFT') {
        this.#toast.show('Listo. Dejaste de compartir tu ubicación.', 'success');
        void this.#tracking.refresh();
      } else this.#toast.show(type === 'ARRIVED' ? 'La central sabe que llegaste.' : 'La central sabe que tienes el DEA.', 'success');
    } catch (error) {
      this.#failed(call.id, { callId: call.id, kind: 'event', body }, error);
    } finally {
      this.$busy.set(null);
    }
  }

  /** «Cerrar» la pantalla final. */
  dismiss() {
    this.#tones.stop();
    this.$call.set(null);
    this.$phase.set(null);
    this.$answer.set(null);
    this.$response.set(null);
    this.$done.set(new Set());
    this.$endedText.set(null);
    this.$minimized.set(false);
    writeCurrent(null);
  }

  /** Manda lo que quedó sin señal, en orden y con su hora real. */
  async flush() {
    const queue = readQueue();
    if (!queue.length) return;
    const left: Pending[] = [];
    for (const item of queue) {
      try {
        if (item.kind === 'answer') {
          const result = await firstValueFrom(this.#api.answer(item.callId, item.body));
          if (item.callId === this.$call()?.id && item.body.response !== 'NOT_AVAILABLE') {
            this.$answer.set(result);
            void this.#tracking.refresh();
          }
        } else await firstValueFrom(this.#api.event(item.callId, item.body));
      } catch (error) {
        const { status } = readApiError(error);
        // Sin señal: queda. Lo que el backend rechaza (cerrado, no avisado) sale de la cola.
        if (status === 0 || status === -1 || status >= 500) left.push(item);
      }
    }
    writeQueue(left);
    this.$pending.set(left.length);
  }

  // ---------- Interno ----------

  async #load(callId: string, me: KnownLocation | null, ring: boolean) {
    try {
      const call = await firstValueFrom(this.#api.call(callId));
      this.#show(call, me, ring);
    } catch (error) {
      if (readApiError(error).status === 404) {
        this.#notMine.add(callId);
        if (readCurrent() === callId) writeCurrent(null);
      } else if (ring) this.#toast.show('Aviso de primer respondedor: no se pudo abrir. Revisa tu conexión.', 'error');
    }
  }

  #show(call: FirstResponderCall, me: KnownLocation | null, ring: boolean) {
    const going = call.myResponse === 'GOING' || call.myResponse === 'GOING_WITH_AED';
    if (call.status === 'CLOSED' || (!going && call.myResponse === 'NOT_AVAILABLE')) {
      if (readCurrent() === call.id) writeCurrent(null);
      return;
    }
    if (!going && call.status === 'ENOUGH') return;
    this.$call.set(call);
    this.$me.set(me);
    this.$response.set(call.myResponse);
    this.$endedText.set(null);
    this.$minimized.set(false);
    if (going) {
      this.$phase.set('GOING');
      writeCurrent(call.id);
      return;
    }
    this.$phase.set('RINGING');
    if (ring) {
      void this.#tones.play('TRIPLE');
      void buzz();
    }
  }

  #end(text: string | null) {
    this.#tones.stop();
    writeCurrent(null);
    if (!text) return this.dismiss();
    this.$phase.set('ENDED');
    this.$endedText.set(text);
    this.$minimized.set(false);
    void this.#tracking.refresh();
  }

  #failed(callId: string, pending: Pending, error: unknown) {
    const { status, code } = readApiError(error);
    if (status === 0 || status === -1 || status >= 500) {
      const queue = [...readQueue(), pending];
      writeQueue(queue);
      this.$pending.set(queue.length);
      this.#toast.show('Sin señal: se envía apenas haya. Avisa por radio si puedes.', 'warning');
      return;
    }
    if (code === 'FIRST_RESPONDER_CLOSED' && callId === this.$call()?.id) return this.#end('El aviso ya se cerró: no hace falta.');
    this.#toast.show(firstResponderErrorText(error, 'No se pudo enviar. Inténtalo de nuevo.'), 'error');
  }

  /** Una ubicación rápida (10 s de tope); si no llega, la última conocida. */
  async #locate(): Promise<KnownLocation | null> {
    const fresh = await currentPosition();
    if (fresh) saveLocation(fresh);
    return fresh ?? recentLocation();
  }
}

function currentPosition(): Promise<KnownLocation | null> {
  if (!('geolocation' in navigator)) return Promise.resolve(null);
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), LOCATE_TIMEOUT_MS + 500);
    navigator.geolocation.getCurrentPosition(
      ({ coords, timestamp }) => {
        clearTimeout(timer);
        resolve({ lat: coords.latitude, lng: coords.longitude, at: timestamp || Date.now(), accuracyM: Math.round(coords.accuracy) });
      },
      () => {
        clearTimeout(timer);
        resolve(null);
      },
      { enableHighAccuracy: true, timeout: LOCATE_TIMEOUT_MS, maximumAge: 60_000 },
    );
  });
}

/** La última ubicación guardada en el equipo (la regla descarta la de más de 15 minutos). */
function recentLocation(): KnownLocation | null {
  try {
    const value = JSON.parse(localStorage.getItem(LOCATION_KEY) ?? 'null') as KnownLocation | null;
    return value && Number.isFinite(value.lat) && Number.isFinite(value.lng) && Number.isFinite(value.at) ? value : null;
  } catch {
    return null;
  }
}

function saveLocation(location: KnownLocation) {
  try {
    localStorage.setItem(LOCATION_KEY, JSON.stringify(location));
  } catch {
    // Sin almacenamiento: decide con la del momento.
  }
}

function readQueue(): Pending[] {
  try {
    return JSON.parse(localStorage.getItem(QUEUE_KEY) ?? '[]') as Pending[];
  } catch {
    return [];
  }
}

function writeQueue(queue: readonly Pending[]) {
  try {
    if (queue.length) localStorage.setItem(QUEUE_KEY, JSON.stringify(queue));
    else localStorage.removeItem(QUEUE_KEY);
  } catch {
    // Sin almacenamiento: se pierde al cerrar la app.
  }
}

function readCurrent(): string | null {
  try {
    return localStorage.getItem(CURRENT_KEY);
  } catch {
    return null;
  }
}

function writeCurrent(callId: string | null) {
  try {
    if (callId) localStorage.setItem(CURRENT_KEY, callId);
    else localStorage.removeItem(CURRENT_KEY);
  } catch {
    // Sin almacenamiento.
  }
}

async function buzz() {
  try {
    await Haptics.impact({ style: ImpactStyle.Heavy });
  } catch {
    // Sin vibración (navegador de escritorio).
  }
}
