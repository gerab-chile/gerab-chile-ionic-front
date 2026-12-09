import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { OperationsApi } from 'src/app/core/api/operations';
import {
  createIncidentFirstResponderCall,
  createIncidentFirstResponderCancel,
  createMyFirstResponderEvent,
  createMyFirstResponderResponse,
  findIncidentFirstResponders,
  findMyFirstResponder,
  findMyFirstResponderCall,
  findTenantFirstResponderSettings,
  updateMyFirstResponder,
  updateTenantFirstResponderSettings,
} from 'src/app/core/api/operations/functions';
import { FirstResponderEventRequestDto, FirstResponderEventResultResponseDto, FirstResponderResponseRequestDto, FirstResponderSettingsRequestDto } from 'src/app/core/api/operations/models';
import { withEtag } from 'src/app/core/interceptor';
import { FirstResponderAnswer, FirstResponderCall, FirstResponderSettings, IncidentFirstResponders, MyFirstResponder } from './first-responder';

/** Primer respondedor (contrato 60): el celular del voluntario, la central y el mando, y Administración. */
@Injectable({ providedIn: 'root' })
export class FirstResponderApi {
  readonly #api = inject(OperationsApi);

  // ---------- El voluntario ----------
  mine(): Observable<MyFirstResponder> {
    return this.#api.invoke(findMyFirstResponder, undefined);
  }

  optIn(optedIn: boolean): Observable<MyFirstResponder> {
    return this.#api.invoke(updateMyFirstResponder, { body: { optedIn } });
  }

  call(callId: string): Observable<FirstResponderCall> {
    return this.#api.invoke(findMyFirstResponderCall, { callId });
  }

  /** «Voy», «Voy con el DEA» o «No puedo» (idempotente por `id`). */
  answer(callId: string, body: FirstResponderResponseRequestDto): Observable<FirstResponderAnswer> {
    return this.#api.invoke(createMyFirstResponderResponse, { callId, body });
  }

  /** «Llegué», «Tengo el DEA» o «Me retiro» (idempotente por `id`). */
  event(callId: string, body: FirstResponderEventRequestDto): Observable<FirstResponderEventResultResponseDto> {
    return this.#api.invoke(createMyFirstResponderEvent, { callId, body });
  }

  // ---------- La central y el mando ----------
  incident(incidentId: string): Observable<IncidentFirstResponders> {
    return this.#api.invoke(findIncidentFirstResponders, { id: incidentId }, withEtag());
  }

  /** «Avisar a primeros respondedores» o, con un llamado abierto, «Avisar a más» (idempotente por `id`). */
  notify(incidentId: string, id: string, radiusMeters: number | null = null): Observable<IncidentFirstResponders> {
    return this.#api.invoke(createIncidentFirstResponderCall, { id: incidentId, body: { id, ...(radiusMeters ? { radiusMeters } : {}) } });
  }

  cancel(incidentId: string): Observable<IncidentFirstResponders> {
    return this.#api.invoke(createIncidentFirstResponderCancel, { id: incidentId });
  }

  // ---------- Ajustes ----------
  settings(): Observable<FirstResponderSettings> {
    return this.#api.invoke(findTenantFirstResponderSettings, undefined);
  }

  saveSettings(body: FirstResponderSettingsRequestDto): Observable<FirstResponderSettings> {
    return this.#api.invoke(updateTenantFirstResponderSettings, { body });
  }
}
