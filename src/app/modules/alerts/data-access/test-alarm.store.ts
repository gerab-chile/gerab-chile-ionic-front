import { Injectable, signal } from '@angular/core';

/**
 * La alarma de prueba de la puesta en marcha (T-157 · contrato 67, sección 5). Es una alerta `kind: TEST` sin
 * emergencia, que no sale en `GET /me/alerts`: la pantalla se arma con los datos del push (`data.type: TEST_ALARM`).
 */
export type TestAlarm = Readonly<{
  alertId: string;
  testAlarmId: string | null;
  /** Para `POST /alerts/{alertId}/receipts` (canal APP). */
  receiptToken: string | null;
  sentAt: string;
}>;

/** Los datos del push, tal como llegan (`Record<string, string>`). */
export type TestAlarmPush = Readonly<{ alertId?: string; testAlarmId?: string; receiptToken?: string; sentAt?: string }>;

const STORAGE_KEY = 'gerab.testAlarms';
/** Se cierra sola a los 30 minutos; después todavía se puede responder (tardía), pero no se guarda para siempre. */
const KEEP_MS = 2 * 60 * 60 * 1000;

/**
 * Guarda las alarmas de prueba que llegaron por push, para que la pantalla de alarma las muestre sin pedir la emergencia.
 * Queda en `localStorage` (si se puede) por si el sistema recarga la app entre el toque y la pantalla.
 */
@Injectable({ providedIn: 'root' })
export class TestAlarmStore {
  readonly #items = signal<readonly TestAlarm[]>(fresh(read()));

  /** Al llegar o tocar el push. Devuelve null si no trae `alertId`. */
  save(push: TestAlarmPush): TestAlarm | null {
    if (!push.alertId) return null;
    const item: TestAlarm = {
      alertId: push.alertId,
      testAlarmId: push.testAlarmId || null,
      receiptToken: push.receiptToken || null,
      sentAt: push.sentAt && !Number.isNaN(Date.parse(push.sentAt)) ? push.sentAt : new Date().toISOString(),
    };
    this.#set([...fresh(this.#items()).filter((saved) => saved.alertId !== item.alertId), item]);
    return item;
  }

  get(alertId: string): TestAlarm | null {
    return this.#items().find((item) => item.alertId === alertId) ?? null;
  }

  forget(alertId: string) {
    this.#set(this.#items().filter((item) => item.alertId !== alertId));
  }

  #set(items: readonly TestAlarm[]) {
    this.#items.set(items);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch {
      // Sin almacenamiento: queda solo en memoria.
    }
  }
}

function read(): readonly TestAlarm[] {
  try {
    const items: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
    return Array.isArray(items) ? items.filter((item): item is TestAlarm => typeof item?.alertId === 'string' && typeof item?.sentAt === 'string') : [];
  } catch {
    return [];
  }
}

function fresh(items: readonly TestAlarm[]): readonly TestAlarm[] {
  const since = Date.now() - KEEP_MS;
  return items.filter((item) => {
    const sent = Date.parse(item.sentAt);
    return !Number.isNaN(sent) && sent >= since;
  });
}
