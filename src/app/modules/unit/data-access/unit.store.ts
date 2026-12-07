import { computed, DestroyRef, effect, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { catchError, EMPTY, map, merge, switchMap } from 'rxjs';
import { RealtimeService } from 'src/app/core/services/realtime';
import { readApiError } from 'src/app/core/utils';
import { project } from './projection';
import { UnitDeviceStore } from './unit-device.store';
import { NativePosition, UnitNativeDevice } from './unit-native';
import { UnitOutbox } from './unit-outbox';
import { VehicleTabletApi } from './vehicle-tablet.api';
import { CannotDepartReason, CrewSelection, GeoPoint, SelfDispatchIncident, TabletRadioAction, VehicleTabletEvent, VehicleTabletState } from './vehicle-tablet.models';

const POLL_MS = 3000;
const OPERATOR_KEY = 'gerab.unit.operator';
const DECLINED_KEY = 'gerab.unit.declined';
/** Posición del carro: cada 10 s en ruta y cada 60 s en el lugar (contrato 10, acción 8). */
const POSITION_EVERY: Record<string, number> = { EN_ROUTE: 10_000, ON_SCENE: 60_000, LEAVING_SCENE: 10_000 };

export type EventInput = VehicleTabletEvent extends infer E ? (E extends VehicleTabletEvent ? Omit<E, 'id' | 'occurredAt' | 'dispatchId' | 'reportedBy'> : never) : never;

/**
 * Estado de la tablet del carro: el último `GET /vehicle-tablet/state` (cada 3 s) con la cola sin señal aplicada encima
 * (`project`), las acciones de la tripulación como eventos de la cola y la posición del carro mientras hay una salida.
 */
@Injectable()
export class UnitStore {
  readonly #api = inject(VehicleTabletApi);
  readonly #outbox = inject(UnitOutbox);
  readonly #device = inject(UnitDeviceStore);
  readonly #router = inject(Router);
  readonly #native = inject(UnitNativeDevice);
  readonly #server = signal<VehicleTabletState | null>(null);
  /** Cuándo salió la petición del último estado: los eventos aceptados después todavía no vienen en él. */
  readonly #serverAskedAt = signal(0);
  readonly $askedAt = this.#serverAskedAt.asReadonly();

  readonly $state = computed(() => {
    const server = this.#server();
    if (!server) return null;
    const askedAt = this.#serverAskedAt();
    const settled = this.#outbox.$settled().filter((entry) => entry.at >= askedAt).map((entry) => entry.item);
    return project(server, [...settled, ...this.#outbox.$queue()]);
  });
  readonly $dispatch = computed(() => this.$state()?.dispatch ?? null);
  readonly $loadError = signal(false);
  readonly $now = signal(new Date());
  /** Última posición del GPS (para el mapa y la revisión del equipo). */
  readonly $position = signal<(GeoPoint & Pick<NativePosition, 'accuracy' | 'speedKmh' | 'headingDeg'>) | null>(null);
  /** Quién opera la tablet en esta salida (`reportedBy`): el oficial o el copiloto, para no distraer al maquinista. */
  readonly $operator = signal<{ dispatchId: string; firefighterId: string } | null>(readJson(OPERATOR_KEY));
  /** Salidas que la tripulación informó que no pueden salir (el despacho sigue `ALERTED` hasta que la central decida). */
  readonly $declined = signal<Record<string, CannotDepartReason>>(readJson(DECLINED_KEY) ?? {});

  readonly outbox = this.#outbox;

  constructor() {
    const destroyRef = inject(DestroyRef);
    const clock = setInterval(() => this.$now.set(new Date()), 1000);
    destroyRef.onDestroy(() => clearInterval(clock));

    // Contrato 17: el carro y su emergencia avisan qué cambió (con el token de la tablet); sin conexión, cada 3 s.
    const realtime = inject(RealtimeService);
    realtime.useDevice(() => this.#device.$pairing()?.kioskToken ?? null);
    const ticks = realtime.watch({
      rooms: () => {
        const vehicleId = this.#device.$pairing()?.vehicle.id;
        const incidentId = this.$dispatch()?.incident.id;
        return [vehicleId ? `vehicle:${vehicleId}` : '', incidentId ? `incident:${incidentId}` : ''];
      },
      pollMs: POLL_MS,
    });
    // Revocada desde la administración: la consulta responde KIOSK_REVOKED y vuelve a vincular.
    merge(ticks, realtime.kioskRevoked$)
      .pipe(
        switchMap(() => this.#fetch()),
        takeUntilDestroyed(),
      )
      .subscribe((result) => this.#receive(result));

    this.#watchPosition(destroyRef);

    // La pantalla de la tablet no se apaga mientras esté en GERAB (T-045); al vincular otra vez o salir, se suelta.
    void this.#native.keepAwake();
    destroyRef.onDestroy(() => void this.#native.allowSleep());
    // Al volver la señal en la app nativa, la cola envía de inmediato (en la web lo hace el evento `online`).
    void this.#native.onReconnect(() => void this.#outbox.flush()).then((stop) => {
      if (destroyRef.destroyed) stop();
      else destroyRef.onDestroy(stop);
    });
  }

  /** Vuelve a pedir el estado ya (después de asignar maquinista, por ejemplo). */
  refresh() {
    this.#fetch().subscribe((result) => this.#receive(result));
  }

  #fetch() {
    const askedAt = Date.now();
    return this.#api.state().pipe(
      map((state) => ({ state, askedAt })),
      catchError((error) => {
        this.#onError(error);
        return EMPTY;
      }),
    );
  }

  #receive({ state, askedAt }: { state: VehicleTabletState; askedAt: number }) {
    // Una respuesta más vieja que la que ya se mostró no la reemplaza.
    if (askedAt < this.#serverAskedAt()) return;
    this.$loadError.set(false);
    this.#serverAskedAt.set(askedAt);
    this.#server.set(state);
  }

  // ---------- Acciones (cada una es un evento de la cola) ----------

  /** Sin `odometerKm`: el backend usa el kilometraje del último cierre. */
  depart(crew: readonly CrewSelection[]) {
    const dispatch = this.$dispatch();
    if (dispatch) this.#emit(dispatch.dispatchId, { type: 'DEPART', crew });
  }

  /** Salida libre: el id del despacho lo crea la tablet, así los eventos que siguen en la cola ya lo usan. */
  selfDepart(incident: SelfDispatchIncident, crew: readonly CrewSelection[]) {
    const dispatchId = crypto.randomUUID();
    const event = { ...this.#base(dispatchId), type: 'SELF_DEPART', incidentId: incident.id, crew } as VehicleTabletEvent;
    void this.#outbox.enqueue(event, incident);
  }

  cannotDepart(reason: CannotDepartReason, note: string | undefined) {
    const dispatch = this.$dispatch();
    if (!dispatch) return;
    this.#emit(dispatch.dispatchId, { type: 'CANNOT_DEPART', reason, ...(note ? { note } : {}) });
    this.$declined.update((declined) => ({ ...declined, [dispatch.dispatchId]: reason }));
    writeJson(DECLINED_KEY, this.$declined());
  }

  /** «Salir igual» después de informar que no podía salir. */
  undoDecline(dispatchId: string) {
    this.$declined.update(({ [dispatchId]: _removed, ...rest }) => rest);
    writeJson(DECLINED_KEY, this.$declined());
  }

  radio(action: TabletRadioAction) {
    const dispatch = this.$dispatch();
    if (dispatch) this.#emit(dispatch.dispatchId, { type: 'RADIO_CODE', action });
  }

  event(input: EventInput) {
    const dispatch = this.$dispatch();
    if (dispatch) this.#emit(dispatch.dispatchId, input);
    // El estado de un grifo también se informa en reposo: sin despacho no deja línea en ninguna bitácora (contrato 20).
    // La carga de combustible del contrato 54 también: va a la hoja de vida del carro sin emergencia.
    else if (input.type === 'HYDRANT_STATUS_REPORTED' || input.type === 'AED_STATUS_REPORTED' || input.type === 'FUEL_LOADED')
      void this.#outbox.enqueue({ id: crypto.randomUUID(), occurredAt: new Date().toISOString(), ...input } as VehicleTabletEvent);
  }

  /** Un evento con su propio id: la alerta forestal calculada sin señal usa el id de la alerta (contrato 52). */
  eventWithId(id: string, input: EventInput) {
    const dispatch = this.$dispatch();
    if (dispatch) void this.#outbox.enqueue({ ...this.#base(dispatch.dispatchId), ...input, id } as VehicleTabletEvent);
  }

  setOperator(firefighterId: string) {
    const dispatch = this.$dispatch();
    if (!dispatch) return;
    this.$operator.set({ dispatchId: dispatch.dispatchId, firefighterId });
    writeJson(OPERATOR_KEY, this.$operator());
  }

  #emit(dispatchId: string, input: EventInput) {
    void this.#outbox.enqueue({ ...this.#base(dispatchId), ...input } as VehicleTabletEvent);
  }

  #base(dispatchId: string) {
    const operator = this.$operator();
    return {
      id: crypto.randomUUID(),
      occurredAt: new Date().toISOString(),
      dispatchId,
      ...(operator?.dispatchId === dispatchId ? { reportedBy: operator.firefighterId } : {}),
    };
  }

  #onError(error: unknown) {
    const { code } = readApiError(error);
    if (code === 'KIOSK_REVOKED' || code === 'KIOSK_TOKEN_INVALID') {
      this.#device.clear();
      void this.#router.navigate(['/unit/pair'], { replaceUrl: true });
      return;
    }
    this.$loadError.set(true);
  }

  #watchPosition(destroyRef: DestroyRef) {
    const keep = (position: NativePosition) => this.$position.set(position);
    let stopForeground: (() => void) | null = null;
    void this.#native.watchPosition(keep).then((stop) => (stopForeground = stop));
    destroyRef.onDestroy(() => stopForeground?.());

    // Durante una salida, en la app nativa, la posición sigue con la pantalla apagada o la app atrás (servicio de Android).
    let stopBackground: (() => void) | null = null;
    let backgroundFor: string | null = null;
    effect(() => {
      const dispatch = this.$dispatch();
      const active = !!dispatch && !!POSITION_EVERY[dispatch.status];
      const key = active ? dispatch!.dispatchId : null;
      if (key === backgroundFor) return;
      stopBackground?.();
      stopBackground = null;
      backgroundFor = key;
      const code = this.$state()?.vehicle.code ?? '';
      if (key) void this.#native.watchInBackground(code, keep).then((stop) => (backgroundFor === key ? (stopBackground = stop) : stop()));
    });
    destroyRef.onDestroy(() => stopBackground?.());

    // Mientras hay una salida, guarda la posición en la cola cada 10 s (en ruta) o 60 s (en el lugar).
    let timer: ReturnType<typeof setInterval> | null = null;
    effect(() => {
      const every = POSITION_EVERY[this.$dispatch()?.status ?? ''];
      if (timer) clearInterval(timer);
      timer = every
        ? setInterval(() => {
            const position = this.$position();
            if (!position) return;
            void this.#outbox.enqueuePosition({
              at: new Date().toISOString(),
              lat: position.lat,
              lng: position.lng,
              accuracyMeters: Math.round(position.accuracy),
              ...(position.speedKmh === undefined ? {} : { speedKmh: position.speedKmh }),
              ...(position.headingDeg === undefined ? {} : { headingDeg: position.headingDeg }),
            });
          }, every)
        : null;
    });
    destroyRef.onDestroy(() => timer && clearInterval(timer));
  }
}

function readJson<T>(key: string): T | null {
  try {
    const saved = localStorage.getItem(key);
    return saved ? (JSON.parse(saved) as T) : null;
  } catch {
    return null;
  }
}

function writeJson(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Sin almacenamiento, vale solo para esta sesión.
  }
}
