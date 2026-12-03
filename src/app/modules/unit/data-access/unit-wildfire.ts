import { computed, effect, inject, Injectable, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, EMPTY, exhaustMap } from 'rxjs';
import { RealtimeService } from 'src/app/core/services/realtime';
import { localRisks, Wildfire, WildfireAlertKind } from 'src/app/shared/wildfire/wildfire';
import { UnitOutbox } from './unit-outbox';
import { UnitStore } from './unit.store';
import { UnitTacticalMap } from './unit-tactical-map';
import { VehicleTabletApi } from './vehicle-tablet.api';

const KEY = 'gerab-unit-wildfire';
const ACK_KEY = 'gerab-unit-wildfire-acks';
const POLL_MS = 30_000;
/** Al salir del riesgo, la alerta se vuelve a armar con 50 m de margen (la misma regla del backend). */
const REARM_M = 50;

type Saved = Readonly<{ incidentId: string; etag: string | null; wildfire: Wildfire }>;

/** Una alerta para mostrar a pantalla completa en esta tablet. */
export type UnitWildfireAlert = Readonly<{ id: string; kind: WildfireAlertKind; text: string; raisedAt: string; local: boolean }>;

/**
 * El modo forestal en la tablet del carro (contrato 52). Pide la vista forestal de la emergencia en curso con ETag y
 * con cada `wildfire.updated` o `wildfire.alert`, y la guarda en el equipo para verla sin señal. Las alertas que esta
 * tablet no ha marcado «Visto» (las del estado, `wildfireAlerts`) se muestran a pantalla completa con su tono hasta
 * tocar «Visto», que sale por la cola (`WILDFIRE_ALERT_ACKNOWLEDGED`). Sin señal, la tablet calcula sola si una ruta
 * de escape o zona segura queda en riesgo y lo avisa (`WILDFIRE_ALERT_RAISED`, con el id de la alerta como id del evento).
 */
@Injectable()
export class UnitWildfire {
  readonly #api = inject(VehicleTabletApi);
  readonly #store = inject(UnitStore);
  readonly #outbox = inject(UnitOutbox);
  readonly #tactical = inject(UnitTacticalMap);
  readonly #saved = signal<Saved | null>(readSaved());
  readonly #acked = signal<readonly string[]>(readAcks());
  readonly #local = signal<readonly UnitWildfireAlert[]>([]);
  /** Por ruta o zona: si ya se avisó y sigue en riesgo (no se repite hasta salir del riesgo con margen). */
  readonly #armed = new Map<string, boolean>();
  readonly #incidentId = computed(() => this.#store.$dispatch()?.incident.id ?? null);

  /** La vista forestal de la emergencia en curso (la última que llegó), o null sin despacho o sin modo. */
  readonly $wildfire = computed<Wildfire | null>(() => {
    const id = this.#incidentId();
    const saved = this.#saved();
    if (!id || saved?.incidentId !== id) return null;
    return saved.wildfire;
  });
  /** El modo según el estado de la tablet (llega cada 3 s), aunque la vista todavía no esté. */
  readonly $active = computed(() => !!(this.#store.$state()?.wildfire?.active ?? this.$wildfire()?.mode.active));

  /** Las alertas por mostrar: las del estado y las calculadas aquí, sin las que esta tablet ya marcó «Visto». */
  readonly $alerts = computed<readonly UnitWildfireAlert[]>(() => {
    const acked = new Set(this.#acked());
    const fromState = (this.#store.$state()?.wildfireAlerts ?? []).map((alert) => ({ id: alert.id, kind: alert.kind, text: alert.text, raisedAt: alert.raisedAt, local: false }));
    const seen = new Set(fromState.map((alert) => alert.id));
    return [...fromState, ...this.#local().filter((alert) => !seen.has(alert.id))].filter((alert) => !acked.has(alert.id)).sort((a, b) => a.raisedAt.localeCompare(b.raisedAt));
  });

  constructor() {
    inject(RealtimeService)
      .watch({ rooms: () => [this.#incidentId() ? `incident:${this.#incidentId()}` : ''], types: ['wildfire.updated', 'wildfire.alert'], pollMs: POLL_MS })
      .pipe(
        exhaustMap(() => {
          const incidentId = this.#incidentId();
          if (!incidentId || !this.$active()) return EMPTY;
          const saved = this.#saved();
          return this.#api.wildfire(incidentId, saved?.incidentId === incidentId ? saved.etag : null).pipe(catchError(() => EMPTY));
        }),
        takeUntilDestroyed(),
      )
      .subscribe((result) => {
        const incidentId = this.#incidentId();
        if (result && incidentId && result.wildfire.incidentId === incidentId) this.#save({ incidentId, etag: result.etag, wildfire: result.wildfire });
      });

    // Al cambiar de emergencia, lo calculado aquí ya no sirve.
    effect(() => {
      this.#incidentId();
      untracked(() => {
        this.#local.set([]);
        this.#armed.clear();
      });
    });

    // Sin señal: la regla compartida sobre el mapa que tiene la tablet (decisión 8).
    effect(() => {
      const map = this.#tactical.$map();
      const wildfire = this.$wildfire();
      const offline = this.#outbox.$offline();
      const location = this.#store.$dispatch()?.incident.location;
      if (!map || !wildfire?.mode.active || !location || map.frozen) return;
      untracked(() => this.#evaluate(map.marks, wildfire, location, offline));
    });
  }

  /** «Visto»: se deja de mostrar aquí al instante y sale por la cola. */
  acknowledge(alertId: string) {
    this.#acked.update((ids) => [...ids.slice(-49), alertId]);
    try {
      localStorage.setItem(ACK_KEY, JSON.stringify(this.#acked()));
    } catch {
      // Sin almacenamiento: vale para esta sesión.
    }
    this.#store.event({ type: 'WILDFIRE_ALERT_ACKNOWLEDGED', alertId });
  }

  #evaluate(marks: Parameters<typeof localRisks>[0], wildfire: Wildfire, origin: { lat: number; lng: number }, offline: boolean) {
    const wind = wildfire.weather.effective?.fromDegrees ?? this.#tactical.$map()?.wind?.fromDegrees ?? null;
    const { riskDistanceM, windRiskDistanceM } = wildfire.settings;
    const risks = localRisks(marks, wind, origin, riskDistanceM, windRiskDistanceM);
    const atRisk = new Set(risks.map((risk) => risk.markId));
    // Se rearma una ruta o zona que salió del riesgo con margen.
    for (const [markId] of this.#armed) {
      if (atRisk.has(markId)) continue;
      const target = marks.find((m) => m.id === markId);
      const threats = marks.filter((m) => m.kind === 'PERIMETER' || m.kind === 'FIRE_FRONT');
      const far = !target || localRisks([...threats, target], null, origin, riskDistanceM + REARM_M, 0).length === 0;
      if (far) this.#armed.delete(markId);
    }
    // Con señal avisa el backend; sin señal, la tablet. Al volver la señal, las calculadas aquí ya llegaron por la cola
    // y vuelven en el estado con su id (o con el de la alerta que el backend ya tenía, `ALERT_DUPLICATE`).
    if (!offline) {
      for (const risk of risks) this.#armed.set(risk.markId, true);
      if (this.#local().length && !this.#outbox.$queue().some(({ event }) => event.type === 'WILDFIRE_ALERT_RAISED')) this.#local.set([]);
      return;
    }
    const open = new Set(wildfire.alerts.filter((alert) => alert.kind === 'SAFETY_AT_RISK' && alert.markId).map((alert) => alert.markId!));
    for (const risk of risks) {
      if (this.#armed.get(risk.markId) || open.has(risk.markId)) continue;
      this.#armed.set(risk.markId, true);
      const id = crypto.randomUUID();
      const target = marks.find((m) => m.id === risk.markId);
      const name = target?.label ?? (target?.kind === 'SAFETY_ZONE' ? 'Zona segura' : 'Ruta de escape');
      const text = risk.threat === 'WIND' ? `${name}: el viento sopla desde el fuego hacia ella (a ${Math.round(risk.distanceM)} m).` : `${name} está a ${Math.round(risk.distanceM)} m del fuego.`;
      this.#local.update((list) => [...list, { id, kind: 'SAFETY_AT_RISK', text, raisedAt: new Date().toISOString(), local: true }]);
      this.#store.eventWithId(id, { type: 'WILDFIRE_ALERT_RAISED', alert: { kind: 'SAFETY_AT_RISK', markId: risk.markId, threat: risk.threat, threatMarkId: risk.threatMarkId, distanceM: Math.round(risk.distanceM) } });
    }
  }

  #save(saved: Saved) {
    this.#saved.set(saved);
    try {
      localStorage.setItem(KEY, JSON.stringify(saved));
    } catch {
      // Sin espacio: queda en memoria.
    }
  }
}

function readSaved(): Saved | null {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? 'null') as Saved | null;
  } catch {
    return null;
  }
}

function readAcks(): readonly string[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(ACK_KEY) ?? '[]');
    return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
  } catch {
    return [];
  }
}
