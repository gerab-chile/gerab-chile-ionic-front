import { Injectable } from '@angular/core';
import { delay, Observable, of } from 'rxjs';
import { GeoPoint } from './new-call.models';

export type PreAlertInput = Readonly<{
  /** El mismo id que después va en `POST /incidents`: así el preaviso pasa a ser la alarma. */
  id: string;
  location: GeoPoint;
  addressLabel: string;
  incidentTypeId: string | null;
  priority: string | null;
  trigger: 'MANUAL' | 'AUTOMATIC';
}>;

export type PreAlertSent = Readonly<{ id: string; companyNumber: number; recipients: number; sentAt: string }>;

/**
 * Preaviso a la compañía del cuartel más cercano (contrato 08, SOLICITADO). Mientras el backend no lo implemente,
 * dispatch.routes.ts lo resuelve con PreAlertMockApi.
 */
export abstract class PreAlertApi {
  abstract send(input: PreAlertInput): Observable<PreAlertSent>;
  /** Llamado sin emergencia o pantalla cerrada sin dar la alarma. */
  abstract cancel(id: string): Observable<void>;
}

/* DATOS DE EJEMPLO: responde como si la compañía más cercana fuera la 2ª, con 12 voluntarios avisados. */
@Injectable()
export class PreAlertMockApi extends PreAlertApi {
  readonly #sent = new Map<string, PreAlertSent>();

  send(input: PreAlertInput): Observable<PreAlertSent> {
    const sent = this.#sent.get(input.id) ?? { id: input.id, companyNumber: 2, recipients: 12, sentAt: new Date().toISOString() };
    this.#sent.set(input.id, sent);
    return of(sent).pipe(delay(200));
  }

  cancel(id: string): Observable<void> {
    this.#sent.delete(id);
    return of(undefined).pipe(delay(200));
  }
}
