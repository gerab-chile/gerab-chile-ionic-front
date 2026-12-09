import { computed, effect, inject, Injectable, signal, untracked } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { SafetyImmobileRequestDto, SafetyOkRequestDto, SosRequestDto } from 'src/app/core/api/operations/models';
import { AlarmToneService } from 'src/app/core/services/alarm-tone';
import { readApiError } from 'src/app/core/utils';
import { ToastService } from 'src/ui';
import { metersBetween } from './responder-positions';
import { ResponderPositionsApi } from './responder-positions.api';
import { KeptPoint, ResponderTrackingService } from './responder-tracking.service';

const QUEUE_KEY = 'gerab.responder-safety.queue';
/** Un punto con precisión peor que 50 m no cuenta como movimiento: el GPS bajo techo salta (como el backend). */
const MAX_ACCURACY_M = 50;
/** «Cancelar» durante 5 s después de mantener el SOS. */
export const SOS_CANCEL_MS = 5_000;
/** El celular suena 30 s después de un SOS nuevo, para que lo encuentren por el ruido. */
const SOS_SOUND_MS = 30_000;

type SafetyAction =
  | Readonly<{ kind: 'ok'; body: SafetyOkRequestDto }>
  | Readonly<{ kind: 'immobile'; body: SafetyImmobileRequestDto }>
  | Readonly<{ kind: 'sos'; body: SosRequestDto }>;

/** «¿Estás bien?»: la preguntó este celular o el servidor (`alertId`). `reported`: ya se avisó al mando. */
export type SafetyQuestion = Readonly<{ id: string; alertId: string | null; since: number; askedAt: number; answerUntil: number; reported: boolean }>;

/**
 * - `COUNTDOWN`: se puede cancelar;
 * - `SENDING`: saliendo;
 * - `QUEUED`: sin señal, sale apenas haya red;
 * - `SENT`: MAYDAY declarado (o sumado a uno activo);
 * - `REFUSED`: el backend no lo aceptó (sin sesión, SOS apagado o emergencia cerrada).
 */
export type SosState = Readonly<{ id: string; at: string; state: 'COUNTDOWN' | 'SENDING' | 'QUEUED' | 'SENT' | 'REFUSED'; cancelUntil: number; merged: boolean }>;

/**
 * La seguridad del voluntario en el celular (contrato 58, T-115):
 * - **Inmovilidad:** con `safety.immobility` (el backend la apaga en pausa, en camino, en el puesto de mando, en la zona
 *   de espera, junto a su carro o en un MAYDAY), si no se mueve más de `meters` en `minutes` pregunta «¿Estás bien?» con
 *   tono y vibración. Sin respuesta en `answerSeconds`, avisa al mando. También sin señal: las respuestas quedan en
 *   una cola y salen al recuperarla, con su hora real. El servidor también puede preguntar (`safety.areYouOk` o el push
 *   `ARE_YOU_OK`).
 * - **SOS:** mantener 3 s (lo hace el botón), 5 s para cancelar y luego el MAYDAY con su última posición. La ubicación
 *   pasa a cada 5 s desde ese momento, aunque no haya señal.
 */
@Injectable({ providedIn: 'root' })
export class ResponderSafetyService {
  readonly #api = inject(ResponderPositionsApi);
  readonly #tracking = inject(ResponderTrackingService);
  readonly #tones = inject(AlarmToneService);
  readonly #toast = inject(ToastService);

  readonly $question = signal<SafetyQuestion | null>(null);
  readonly $sos = signal<SosState | null>(null);
  readonly $now = signal(Date.now());
  readonly $pending = signal(readQueue().length);
  /** Mostrar el botón «SOS». */
  readonly $sosEnabled = computed(() => !!this.#tracking.$safety()?.sos);
  readonly $leftSector = computed(() => this.#tracking.$safety()?.leftSector ?? null);

  /** El punto desde el que se mide la quietud. */
  #anchor: { lat: number; lng: number; since: number } | null = null;
  /** Lo que ya se respondió: el push o la sesión no vuelven a preguntar lo mismo. */
  readonly #answered = new Set<string>();
  #soundTimer: ReturnType<typeof setTimeout> | null = null;
  #sendTimer: ReturnType<typeof setTimeout> | null = null;
  #flushing = false;

  constructor() {
    this.#tracking.points$.subscribe((point) => this.#onPoint(point));
    setInterval(() => this.#tick(), 1_000);
    // Respaldo del evento «online», que en el celular no siempre llega.
    setInterval(() => this.$pending() && void this.flush(), 15_000);
    window.addEventListener('online', () => void this.flush());
    // El servidor preguntó (detección de respaldo o el push `ARE_YOU_OK`).
    effect(() => {
      const asking = this.#tracking.$safety()?.areYouOk ?? null;
      untracked(() => {
        if (!asking || this.#answered.has(asking.alertId)) return;
        const current = this.$question();
        if (current?.alertId === asking.alertId) return;
        const answerUntil = Date.parse(asking.answerUntil);
        if (current) this.$question.set({ ...current, alertId: asking.alertId });
        else this.#ask({ id: crypto.randomUUID(), alertId: asking.alertId, since: this.#anchor?.since ?? Date.parse(asking.askedAt), askedAt: Date.parse(asking.askedAt), answerUntil, reported: answerUntil <= Date.now() });
      });
    });
    // Sin medición (terminó la sesión, pausa o una excepción): se olvida el punto de partida y la pregunta del celular.
    effect(() => {
      const measuring = !!this.#tracking.$safety()?.immobility && !this.#tracking.$paused();
      const asking = !!this.#tracking.$safety()?.areYouOk;
      untracked(() => {
        if (measuring) return;
        this.#anchor = null;
        const question = this.$question();
        if (question && !question.reported && !question.alertId && !asking) this.#closeQuestion();
      });
    });
    // Al terminar la sesión de emergencia, el SOS ya no se muestra.
    effect(() => {
      if (!this.#tracking.$session()) untracked(() => this.$sos()?.state === 'SENT' && this.$sos.set(null));
    });
  }

  // ---------- «¿Estás bien?» ----------

  /** «Estoy bien» en la pantalla o en la notificación: cierra la pregunta y la quietud vuelve a contar desde ahora. */
  answerOk(alertId: string | null = null) {
    const question = this.$question();
    const id = alertId ?? question?.alertId ?? null;
    if (id) this.#answered.add(id);
    if (question?.alertId) this.#answered.add(question.alertId);
    const now = Date.now();
    this.#enqueue({ kind: 'ok', body: { id: crypto.randomUUID(), at: new Date(now).toISOString(), ...(id ? { alertId: id } : {}) } });
    const last = this.#tracking.$lastPoint();
    this.#anchor = last ? { lat: last.lat, lng: last.lng, since: now } : null;
    this.#closeQuestion();
    this.#toast.show(question?.reported ? 'Gracias. Avisamos al mando que estás bien.' : 'Gracias. Sigue atento a la radio.', 'success');
  }

  #ask(question: SafetyQuestion) {
    this.$question.set(question);
    this.$now.set(Date.now());
    void this.#tones.play('TRIPLE');
  }

  #closeQuestion() {
    this.$question.set(null);
    if (!this.$sos() || this.$sos()?.state !== 'SENT') this.#tones.stop();
  }

  #onPoint(point: KeptPoint) {
    const check = this.#tracking.$safety()?.immobility;
    if (!check || this.#tracking.$paused()) return void (this.#anchor = null);
    const accuracy = point.accuracyM ?? 0;
    if (!this.#anchor) {
      this.#anchor = { lat: point.lat, lng: point.lng, since: point.at };
      return;
    }
    if (accuracy > MAX_ACCURACY_M) return;
    if (metersBetween(this.#anchor, point) <= Math.max(check.meters, accuracy)) return;
    // Se movió: la quietud vuelve a contar. Si se le estaba preguntando y no se avisó al mando, la pregunta se cierra.
    this.#anchor = { lat: point.lat, lng: point.lng, since: point.at };
    const question = this.$question();
    if (question && !question.reported && !question.alertId) this.#closeQuestion();
  }

  #tick() {
    const now = Date.now();
    const question = this.$question();
    if (question || this.$sos()) this.$now.set(now);
    if (question) {
      if (!question.reported && now >= question.answerUntil) this.#report(question);
      return;
    }
    const check = this.#tracking.$safety()?.immobility;
    if (!check || !this.#anchor || this.#tracking.$paused()) return;
    if (now - this.#anchor.since < check.minutes * 60_000) return;
    this.#ask({ id: crypto.randomUUID(), alertId: null, since: this.#anchor.since, askedAt: now, answerUntil: now + check.answerSeconds * 1000, reported: false });
  }

  /** Sin respuesta a tiempo: avisa al mando con el punto donde quedó. Sigue preguntando hasta que responda. */
  #report(question: SafetyQuestion) {
    this.$question.set({ ...question, reported: true });
    const point = this.#tracking.$lastPoint() ?? this.#anchor;
    if (!point) return;
    this.#enqueue({
      kind: 'immobile',
      body: { id: question.id, since: new Date(question.since).toISOString(), at: new Date(question.answerUntil).toISOString(), point: { lat: point.lat, lng: point.lng } },
    });
  }

  // ---------- SOS ----------

  /** Se mantuvo 3 s: 5 s para cancelar y sale. */
  armSos() {
    if (this.$sos() && this.$sos()?.state !== 'REFUSED') return;
    const now = Date.now();
    this.$sos.set({ id: crypto.randomUUID(), at: new Date(now).toISOString(), state: 'COUNTDOWN', cancelUntil: now + SOS_CANCEL_MS, merged: false });
    this.$now.set(now);
    if (this.#sendTimer) clearTimeout(this.#sendTimer);
    this.#sendTimer = setTimeout(() => this.#sendSos(), SOS_CANCEL_MS);
  }

  cancelSos() {
    if (this.$sos()?.state !== 'COUNTDOWN') return;
    if (this.#sendTimer) clearTimeout(this.#sendTimer);
    this.#sendTimer = null;
    this.$sos.set(null);
    this.#toast.show('SOS cancelado.', 'success');
  }

  /** Cierra la pantalla del SOS (el MAYDAY sigue). */
  dismissSos() {
    const sos = this.$sos();
    if (!sos || sos.state === 'COUNTDOWN' || sos.state === 'SENDING') return;
    this.$sos.set(null);
    this.#stopSound();
  }

  #sendSos() {
    const sos = this.$sos();
    if (sos?.state !== 'COUNTDOWN') return;
    this.$sos.set({ ...sos, state: navigator.onLine ? 'SENDING' : 'QUEUED' });
    this.#tracking.$sosLocal.set(true);
    const point = this.#tracking.$lastPoint();
    this.#enqueue({ kind: 'sos', body: { id: sos.id, at: sos.at, ...(point ? { point: { lat: point.lat, lng: point.lng } } : {}) } });
    void this.#tracking.flushNow();
  }

  #sosAnswered(id: string, result: { merged: boolean; sound: boolean }) {
    const sos = this.$sos();
    if (sos?.id === id) this.$sos.set({ ...sos, state: 'SENT', merged: result.merged });
    void this.#tracking.refresh();
    if (result.sound) {
      void this.#tones.play('SIREN');
      if (this.#soundTimer) clearTimeout(this.#soundTimer);
      this.#soundTimer = setTimeout(() => this.#stopSound(), SOS_SOUND_MS);
    }
  }

  #stopSound() {
    if (this.#soundTimer) clearTimeout(this.#soundTimer);
    this.#soundTimer = null;
    if (!this.$question()) this.#tones.stop();
  }

  // ---------- Cola sin señal ----------

  #enqueue(action: SafetyAction) {
    const queue = [...readQueue().filter((item) => item.body.id !== action.body.id), action];
    writeQueue(queue);
    this.$pending.set(queue.length);
    void this.flush();
  }

  /** Manda la cola en orden. Sin señal se detiene y espera; un rechazo del backend sale de la cola. */
  async flush(): Promise<void> {
    if (this.#flushing) return;
    this.#flushing = true;
    try {
      for (const action of readQueue()) {
        try {
          if (action.kind === 'ok') await firstValueFrom(this.#api.safetyOk(action.body));
          else if (action.kind === 'immobile') await firstValueFrom(this.#api.safetyImmobile(action.body));
          else this.#sosAnswered(action.body.id, await firstValueFrom(this.#api.sos(action.body)));
          this.#drop(action.body.id);
        } catch (error) {
          const { status, code } = readApiError(error);
          // Sin señal, servidor caído o sesión vencida: se reintenta.
          if (status <= 0 || status >= 500 || status === 401 || status === 429) {
            if (action.kind === 'sos') this.#markSos(action.body.id, 'QUEUED');
            break;
          }
          this.#drop(action.body.id);
          if (action.kind === 'sos') {
            this.#markSos(action.body.id, 'REFUSED');
            this.#tracking.$sosLocal.set(false);
            this.#toast.show(code === 'SOS_DISABLED' ? 'El SOS está apagado en tu cuerpo. Usa la radio.' : code === 'INCIDENT_CLOSED' ? 'La emergencia ya terminó. Usa la radio.' : 'No se pudo declarar el MAYDAY. Usa la radio.', 'error');
          }
        }
      }
    } finally {
      this.$pending.set(readQueue().length);
      this.#flushing = false;
    }
  }

  #markSos(id: string, state: SosState['state']) {
    const sos = this.$sos();
    if (sos?.id === id) this.$sos.set({ ...sos, state });
  }

  #drop(id: string) {
    writeQueue(readQueue().filter((item) => item.body.id !== id));
  }
}

function readQueue(): SafetyAction[] {
  try {
    return JSON.parse(localStorage.getItem(QUEUE_KEY) ?? '[]') as SafetyAction[];
  } catch {
    return [];
  }
}

function writeQueue(queue: readonly SafetyAction[]) {
  try {
    localStorage.setItem(QUEUE_KEY, JSON.stringify(queue));
  } catch {
    // Sin espacio: se intenta en la próxima.
  }
}
