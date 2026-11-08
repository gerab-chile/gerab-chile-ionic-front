import { Observable } from 'rxjs';
import { AlertResponse, Availability, AvailabilityInput, MyAlert } from './alert.models';

/**
 * Lo que el celular del voluntario le pide al backend (contrato 08-firefighter-alert, SOLICITADO).
 * Mientras el backend no lo implemente responde AlertsMockApi (se provee en main.ts); al integrar, se cambia `useClass`
 * por la implementación con el cliente generado y el resto de la app no cambia.
 */
export abstract class FirefighterAlertApi {
  /** Mis alarmas y preavisos de emergencias abiertas, lo más nuevo primero. */
  abstract activeAlerts(): Observable<MyAlert[]>;
  abstract alert(alertId: string): Observable<MyAlert>;
  /** Confirmación de llegada (corta el SMS de respaldo). */
  abstract confirmReceipt(alertId: string, channel: 'PUSH' | 'SMS' | 'APP'): Observable<void>;
  /** Idempotente por `id`; se puede cambiar la respuesta. */
  abstract respond(alertId: string, id: string, response: AlertResponse): Observable<MyAlert>;
  abstract availability(): Observable<Availability>;
  abstract reportAvailability(input: AvailabilityInput): Observable<Availability>;
}
