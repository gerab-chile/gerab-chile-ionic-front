import { HttpErrorResponse } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { delay, Observable, of, switchMap, throwError, timer } from 'rxjs';
import { AlertResponse, Availability, AvailabilityInput, MyAlert } from './alert.models';
import { FirefighterAlertApi } from './alerts.api';

/*
 * DATOS DE EJEMPLO — el contrato 08-firefighter-alert está SOLICITADO y el backend aún no tiene estas rutas.
 * Una alarma 10-0 de la 2ª Cía en Malalhue (como el mockup *-02), con el despacho hace 32 s, y la disponibilidad 0-9
 * hasta el cambio de guardia. Las respuestas cambian el estado en memoria; recargar la página vuelve a empezar.
 * Para probar el preaviso en vez de la alarma: localStorage['gerab.mock.alert'] = 'pre'. Sin alarma: 'none'.
 */

const LATENCY_MS = 200;
const SHIFT_CHANGE = '08:00';

function nextShiftChange(from = new Date()): Date {
  const [h, m] = SHIFT_CHANGE.split(':').map(Number);
  const next = new Date(from);
  next.setHours(h, m, 0, 0);
  if (next <= from) next.setDate(next.getDate() + 1);
  return next;
}

function mode(): string | null {
  try {
    return localStorage.getItem('gerab.mock.alert');
  } catch {
    return null;
  }
}

function demoAlert(): MyAlert {
  const sentAt = new Date(Date.now() - 32_000).toISOString();
  return {
    alertId: 'demo-alert-1',
    kind: mode() === 'pre' ? 'PRE_ALERT' : 'ALERT',
    sentAt,
    silent: false,
    allowDirectToScene: true,
    incident: {
      id: 'demo-incident-12',
      number: 12,
      status: 'ACTIVE',
      priority: 'HIGH',
      type: { code: '10-0', name: 'Incendio estructural' },
      address: { label: 'Calle El Solar 59, Lanco', reference: 'Casa de dos pisos, portón verde' },
      location: { lat: -39.5389, lng: -72.5005 },
      facts: ['SMOKE_VISIBLE', 'PEOPLE_TRAPPED'],
      createdAt: sentAt,
    },
    company: { id: 'c-2', number: 2 },
    station: { id: 's-2', name: 'Cuartel 2ª Cía', location: { lat: -39.5355, lng: -72.4968 } },
    vehicles: [
      { code: 'B-2', companyNumber: 2, vehicleStatus: 'ALERTED', statusAt: sentAt },
      { code: 'Q-2', companyNumber: 2, vehicleStatus: 'ALERTED', statusAt: sentAt },
      { code: 'J-1', companyNumber: 1, vehicleStatus: 'EN_ROUTE', statusAt: sentAt },
    ],
    companyResponders: { goingToStation: 3, goingToScene: 1 },
    myResponse: null,
  };
}

@Injectable()
export class AlertsMockApi extends FirefighterAlertApi {
  #alert: MyAlert | null = mode() === 'none' ? null : demoAlert();
  #responses = new Map<string, MyAlert>();
  #availability: Availability = {
    status: 'ON_DUTY',
    reason: null,
    since: new Date(Date.now() - 3 * 3600_000).toISOString(),
    until: nextShiftChange().toISOString(),
    shiftChange: SHIFT_CHANGE,
    channel: 'APP',
  };

  activeAlerts(): Observable<MyAlert[]> {
    return reply(this.#alert ? [this.#alert] : []);
  }

  alert(alertId: string): Observable<MyAlert> {
    if (!this.#alert || this.#alert.alertId !== alertId) return fail(404, 'NOT_FOUND', 'No existe la alarma.');
    return reply(this.#alert);
  }

  confirmReceipt(): Observable<void> {
    return reply(undefined);
  }

  respond(alertId: string, id: string, response: AlertResponse): Observable<MyAlert> {
    const previous = this.#responses.get(id);
    if (previous) return reply(previous);
    if (!this.#alert || this.#alert.alertId !== alertId) return fail(404, 'NOT_FOUND', 'No existe la alarma.');
    if (response === 'GOING_TO_SCENE' && !this.#alert.allowDirectToScene) return fail(422, 'DIRECT_TO_SCENE_NOT_ALLOWED', 'El cuerpo no permite ir directo.');
    const before = this.#alert.myResponse?.response;
    const counts = { ...this.#alert.companyResponders };
    if (before === 'GOING_TO_STATION') counts.goingToStation--;
    if (before === 'GOING_TO_SCENE') counts.goingToScene--;
    if (response === 'GOING_TO_STATION') counts.goingToStation++;
    if (response === 'GOING_TO_SCENE') counts.goingToScene++;
    this.#alert = { ...this.#alert, companyResponders: counts, myResponse: { response, respondedAt: new Date().toISOString() } };
    this.#responses.set(id, this.#alert);
    return reply(this.#alert);
  }

  availability(): Observable<Availability> {
    return reply(this.#availability);
  }

  reportAvailability(input: AvailabilityInput): Observable<Availability> {
    this.#availability = {
      status: input.status,
      reason: input.reason,
      since: new Date().toISOString(),
      until: input.until ?? nextShiftChange().toISOString(),
      shiftChange: SHIFT_CHANGE,
      channel: 'APP',
    };
    return reply(this.#availability);
  }
}

function reply<T>(value: T): Observable<T> {
  return of(value).pipe(delay(LATENCY_MS));
}

function fail(status: number, code: string, message: string): Observable<never> {
  return timer(LATENCY_MS).pipe(switchMap(() => throwError(() => new HttpErrorResponse({ status, error: { statusCode: status, code, message } }))));
}
