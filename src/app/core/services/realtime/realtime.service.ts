import { computed, DestroyRef, effect, inject, Injectable, NgZone, signal, untracked } from '@angular/core';
import { toObservable } from '@angular/core/rxjs-interop';
import { auditTime, filter, interval, map, merge, Observable, of, Subject, switchMap } from 'rxjs';
import { OperationsApi } from 'src/app/core/api/operations';
import { createKioskRealtimeTicket, createRealtimeTicket } from 'src/app/core/api/operations/functions';
import type { RealtimeClientMessageDto, RealtimeEventMessageDto, RealtimeEventType } from 'src/app/core/api/operations/models';
import { withKioskToken } from 'src/app/core/interceptor/kiosk.interceptor';
import { WhoamiService } from 'src/app/core/services/whoami';

export type RealtimeEvent = Readonly<RealtimeEventMessageDto>;

/** Espera antes de reintentar (contrato 17): 1 s, 2 s, 5 s, 10 s y luego cada 30 s. */
const RETRY_MS = [1000, 2000, 5000, 10_000, 30_000];
/** API Gateway corta tras 10 min sin mensajes. */
const PING_MS = 5 * 60_000;
/** Con la conexión arriba, se consulta igual cada minuto por si se perdió un aviso. */
const BACKUP_POLL_MS = 60_000;
/** Varios avisos seguidos (un lote de la tablet) se juntan en una sola consulta. */
const BURST_MS = 300;
const SEEN_MAX = 300;

export type RealtimeWatch = Readonly<{
  /** Salas de lo que muestra la pantalla («tenant:<id>», «incident:<id>»…); vacías mientras no se sabe el id. */
  rooms: () => readonly string[];
  /** Los avisos que obligan a volver a pedir (todos si se omite). */
  types?: readonly RealtimeEventType[];
  /** Cada cuánto consultar si no hay conexión (lo de siempre). */
  pollMs: number;
}>;

/**
 * Tiempo real (contrato 17, T-036): una conexión WebSocket por app. El servidor solo avisa qué cambió (con ids) y la
 * pantalla vuelve a pedir por REST con su ETag. Sin conexión, las pantallas consultan como antes; con conexión, cada
 * 60 s de respaldo. El usuario se conecta con su sesión; el marcador y la tablet, con su token de equipo (`useDevice`).
 */
@Injectable({ providedIn: 'root' })
export class RealtimeService {
  readonly #api = inject(OperationsApi);
  readonly #zone = inject(NgZone);
  readonly #whoami = inject(WhoamiService);

  readonly $connected = signal(false);
  /** Avisos sin repetir (el mismo cambio llega una vez por sala suscrita, con el mismo id). */
  readonly events$ = new Subject<RealtimeEvent>();
  /** Cada vez que se conecta o reconecta: hay que pedir todo una vez. */
  readonly connected$ = new Subject<void>();
  /** El servidor revocó el equipo (marcador o tablet): vuelve a vincular. */
  readonly kioskRevoked$ = new Subject<void>();

  /** Salas con cuántas pantallas las miran. */
  readonly #rooms = signal(new Map<string, number>());
  readonly $rooms = computed(() => [...this.#rooms().keys()]);
  #deviceToken: (() => string | null) | null = null;
  #socket: WebSocket | null = null;
  #attempt = 0;
  #retryTimer: ReturnType<typeof setTimeout> | null = null;
  #pingTimer: ReturnType<typeof setInterval> | null = null;
  #seen: string[] = [];
  #connecting = false;

  constructor() {
    // Con alguna sala, conectarse; sin ninguna, cerrar.
    effect(() => {
      const wanted = this.$rooms().length > 0;
      untracked(() => (wanted ? this.#ensureConnected() : this.#disconnect()));
    });
    // Al volver a la app (el celular suspende la conexión), reconectar de inmediato.
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && this.$rooms().length && !this.#socket) {
        this.#attempt = 0;
        this.#ensureConnected();
      }
    });
  }

  /**
   * «tenant:<id>» del cuerpo de la sesión (vacío hasta que carga whoami, que se pide si falta). Con `hydrants`, la sala
   * de los grifos del cuerpo (contrato 22), que también acepta a quien solo hace las rondas.
   */
  tenantRoom(kind: 'tenant' | 'hydrants' = 'tenant'): string {
    const tenantId = this.#whoami.$whoami()?.user.tenantId;
    if (!tenantId) void this.#whoami.load();
    return tenantId ? `${kind}:${tenantId}` : '';
  }

  /** El marcador y la tablet se conectan con su token de equipo, no con una sesión. */
  useDevice(token: () => string | null) {
    this.#deviceToken = token;
  }

  /**
   * Vuelve a conectarse con un ticket nuevo: en la tablet de mando (contrato 37), al entrar o salir un oficial, porque
   * la sala de la emergencia solo se abre con su sesión.
   */
  reconnect() {
    this.#attempt = 0;
    this.#disconnect();
    if (this.$rooms().length) this.#ensureConnected();
  }

  /**
   * En el constructor de una pantalla: cuándo volver a pedir. Emite al empezar, con cada aviso de sus salas (juntando
   * ráfagas), al reconectar y por consulta periódica (`pollMs` sin conexión, 60 s con conexión).
   */
  watch(options: RealtimeWatch): Observable<void> {
    let mine: readonly string[] = [];
    const sync = (next: readonly string[]) => {
      const added = next.filter((room) => !mine.includes(room));
      const removed = mine.filter((room) => !next.includes(room));
      mine = next;
      if (added.length || removed.length) this.#updateRooms(added, removed);
    };
    effect(() => {
      const rooms = options.rooms().filter(Boolean);
      untracked(() => sync(rooms));
    });
    inject(DestroyRef).onDestroy(() => sync([]));

    const relevant = this.events$.pipe(
      filter((event) => mine.includes(event.room) && (!options.types || options.types.includes(event.type))),
      auditTime(BURST_MS),
    );
    const poll = toObservable(this.$connected).pipe(switchMap((connected) => interval(connected ? BACKUP_POLL_MS : options.pollMs)));
    return merge(of(undefined), relevant, this.connected$, poll).pipe(map(() => undefined));
  }

  #updateRooms(added: readonly string[], removed: readonly string[]) {
    const counts = new Map(this.#rooms());
    const subscribe = added.filter((room) => {
      counts.set(room, (counts.get(room) ?? 0) + 1);
      return counts.get(room) === 1;
    });
    const unsubscribe = removed.filter((room) => {
      const left = (counts.get(room) ?? 1) - 1;
      if (left > 0) counts.set(room, left);
      else counts.delete(room);
      return left <= 0;
    });
    this.#rooms.set(counts);
    if (subscribe.length) this.#send({ action: 'subscribe', rooms: subscribe });
    if (unsubscribe.length) this.#send({ action: 'unsubscribe', rooms: unsubscribe });
  }

  #ensureConnected() {
    if (this.#socket || this.#connecting || this.#retryTimer) return;
    this.#connecting = true;
    const token = this.#deviceToken?.();
    const ticket = this.#deviceToken
      ? token
        ? this.#api.invoke(createKioskRealtimeTicket, undefined, withKioskToken(token))
        : null
      : // The OpenAPI declares the Authorization header as a parameter; the auth interceptor overwrites it.
        this.#api.invoke(createRealtimeTicket, { authorization: '' });
    if (!ticket) {
      this.#connecting = false;
      return;
    }
    ticket.subscribe({
      next: ({ url }) => {
        this.#connecting = false;
        if (this.$rooms().length) this.#open(url);
      },
      error: () => {
        this.#connecting = false;
        this.#scheduleRetry();
      },
    });
  }

  #open(url: string) {
    // Fuera de la zona de Angular: el ping y los mensajes no disparan la detección de cambios por sí solos.
    this.#zone.runOutsideAngular(() => {
      const socket = new WebSocket(url);
      this.#socket = socket;
      socket.onopen = () =>
        this.#zone.run(() => {
          this.#attempt = 0;
          this.$connected.set(true);
          this.#send({ action: 'subscribe', rooms: this.$rooms() });
          this.#pingTimer = setInterval(() => this.#send({ action: 'ping' }), PING_MS);
          this.connected$.next();
        });
      socket.onmessage = (message) => this.#receive(message.data);
      socket.onclose = () => this.#zone.run(() => this.#closed(socket));
    });
  }

  #receive(raw: unknown) {
    let message: { type?: string; id?: string; code?: string };
    try {
      message = JSON.parse(String(raw));
    } catch {
      return;
    }
    if (message.type === 'connection.closing') {
      if (message.code === 'KIOSK_REVOKED') this.#zone.run(() => this.kioskRevoked$.next());
      return; // TOKEN_EXPIRED: al cerrarse se pide otro ticket (el interceptor renueva la sesión).
    }
    if (!message.id || !('room' in message) || ['subscribed', 'unsubscribed', 'pong', 'error'].includes(message.type ?? '')) return;
    if (this.#seen.includes(message.id)) return;
    this.#seen.push(message.id);
    if (this.#seen.length > SEEN_MAX) this.#seen.shift();
    this.#zone.run(() => this.events$.next(message as RealtimeEvent));
  }

  #closed(socket: WebSocket) {
    if (this.#socket !== socket) return;
    this.#socket = null;
    this.$connected.set(false);
    if (this.#pingTimer) clearInterval(this.#pingTimer);
    this.#pingTimer = null;
    if (this.$rooms().length) this.#scheduleRetry();
  }

  #scheduleRetry() {
    if (this.#retryTimer) return;
    const wait = RETRY_MS[Math.min(this.#attempt, RETRY_MS.length - 1)];
    this.#attempt += 1;
    this.#retryTimer = setTimeout(() => {
      this.#retryTimer = null;
      if (this.$rooms().length) this.#ensureConnected();
    }, wait);
  }

  #disconnect() {
    if (this.#retryTimer) clearTimeout(this.#retryTimer);
    this.#retryTimer = null;
    const socket = this.#socket;
    this.#socket = null;
    socket?.close();
    this.$connected.set(false);
  }

  #send(message: RealtimeClientMessageDto) {
    if (this.#socket?.readyState !== WebSocket.OPEN) return; // Al abrir se suscribe a todo.
    if (message.rooms && !message.rooms.length) return;
    this.#socket.send(JSON.stringify(message));
  }
}
