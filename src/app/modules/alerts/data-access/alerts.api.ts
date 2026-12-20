import { HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable, tap } from 'rxjs';
import { ResponderTrackingService } from 'src/app/shared/responder-positions';
import { OperationsApi } from 'src/app/core/api/operations';
import {
  createAlertReceipt,
  createMyAlertResponse,
  createMyAlertStationArrival,
  createMyAvailabilityReport,
  findAllMyAlerts,
  findMyAvailability,
} from 'src/app/core/api/operations/functions';
import { StationArrivalPointRequestDto, StationArrivalResponseDto } from 'src/app/core/api/operations/models';
import { AlertAnswer, AlertResponse, Availability, AvailabilityInput, MyAlert } from './alert.models';

/**
 * Lo que el celular del voluntario le pide al backend (contrato 08-firefighter-alert, permiso `alerts:respond`).
 * Sin voluntario ligado, `GET /me/alerts` viene vacío y la disponibilidad responde 404 FIREFIGHTER_NOT_LINKED.
 */
@Injectable({ providedIn: 'root' })
export class FirefighterAlertApi {
  readonly #api = inject(OperationsApi);
  readonly #tracking = inject(ResponderTrackingService);

  /** Alarmas de emergencias abiertas y preavisos vigentes. */
  activeAlerts(): Observable<MyAlert[]> {
    return this.#api.invoke(findAllMyAlerts);
  }

  /** No hay ruta por id: se busca en las activas (404 si ya no está). */
  alert(alertId: string): Observable<MyAlert> {
    return this.activeAlerts().pipe(
      map((alerts) => {
        const found = alerts.find((alert) => alert.alertId === alertId);
        if (!found) throw new HttpErrorResponse({ status: 404, error: { code: 'NOT_FOUND' } });
        return found;
      }),
    );
  }

  /**
   * Confirmación de llegada, sin sesión: con el `receiptToken` de la alarma. Corta el SMS de respaldo (20 s).
   * Con push la manda el código nativo; al abrir la app va con canal APP. También la alarma de prueba (contrato 67).
   */
  confirmReceipt(alert: Pick<MyAlert, 'alertId' | 'receiptToken'>): Observable<unknown> {
    return this.#api.invoke(createAlertReceipt, {
      alertId: alert.alertId,
      body: { token: alert.receiptToken!, channel: 'APP', receivedAt: new Date().toISOString() },
    });
  }

  /**
   * 201, o 200 si se repite el mismo id. Cambiar de opinión es otro id. `etaMinutes` (contrato 08) es opcional: con él
   * la central sabe cuándo llega aunque el cuerpo no comparta la ubicación (dotación prevista, contrato 66).
   */
  respond(alertId: string, id: string, response: AlertResponse, etaMinutes: number | null = null): Observable<AlertAnswer> {
    // Contrato 57: «Voy al lugar» abre la sesión de ubicación y otra respuesta la cierra; se vuelve a preguntar.
    const body = { id, response, respondedAt: new Date().toISOString(), ...(etaMinutes !== null ? { etaMinutes } : {}) };
    return this.#api.invoke(createMyAlertResponse, { alertId, body }).pipe(tap(() => void this.#tracking.refresh()));
  }

  /**
   * Contrato 63: «Llegué al cuartel» con un toque, sin código. Idempotente por `id` (un reintento sin señal no duplica)
   * y con la hora del toque (`arrivedAt`). La ubicación nunca bloquea.
   */
  stationArrival(alertId: string, body: { id: string; arrivedAt: string; location: StationArrivalPointRequestDto | null }): Observable<Readonly<StationArrivalResponseDto>> {
    // Contrato 66: la llegada cierra la sesión «Voy al cuartel»; se vuelve a preguntar para dejar de enviar.
    return this.#api.invoke(createMyAlertStationArrival, { alertId, body }).pipe(tap(() => void this.#tracking.refresh()));
  }

  availability(): Observable<Availability> {
    return this.#api.invoke(findMyAvailability);
  }

  reportAvailability(input: AvailabilityInput): Observable<Availability> {
    return this.#api.invoke(createMyAvailabilityReport, { body: input });
  }
}
