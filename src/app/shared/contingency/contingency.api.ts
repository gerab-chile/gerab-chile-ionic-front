import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { OperationsApi } from 'src/app/core/api/operations';
import {
  createContingency,
  createContingencyEnd,
  createGeneralCall,
  createGeneralCallEnd,
  createMajorEvent,
  createMajorEventClose,
  createMyGeneralCallResponse,
  findAllFirefighters,
  findAllGeneralCalls,
  findAllMajorEvents,
  findContingency,
  findContingencyQueue,
  findGeneralCall,
  findMajorEvent,
  updateMajorEvent,
  updateTenantContingencySettings,
} from 'src/app/core/api/operations/functions';
import { ContingencyChangeResultResponseDto, CreateGeneralCallRequestDto, CreateMajorEventRequestDto, PutContingencySettingsRequestDto, UpdateMajorEventRequestDto } from 'src/app/core/api/operations/models';
import { withEtag } from 'src/app/core/interceptor';
import { ContingencyQueue, ContingencyReason, ContingencySettingsLevels, ContingencyState, GeneralCall, GeneralCallResponse, MajorEvent } from './contingency';

/**
 * La contingencia del cuerpo (contrato 40). Cada serie va aparte: la real y la de simulacro (`isDrill`). Todo lo que
 * escribe lleva un id del equipo, para reintentar sin duplicar.
 */
@Injectable({ providedIn: 'root' })
export class ContingencyApi {
  readonly #api = inject(OperationsApi);

  state(isDrill: boolean): Observable<ContingencyState> {
    return this.#api.invoke(findContingency, { isDrill });
  }

  /** Sin una activa la declara; con una, cambia el grado (aviso `SAME_LEVEL` si es el mismo). */
  declare(body: Readonly<{ level: number; reason: ContingencyReason; note?: string | null; isDrill: boolean }>): Observable<ContingencyChangeResultResponseDto> {
    return this.#api.invoke(createContingency, { body: { id: crypto.randomUUID(), ...body } });
  }

  end(isDrill: boolean, note?: string | null): Observable<ContingencyChangeResultResponseDto> {
    return this.#api.invoke(createContingencyEnd, { body: { id: crypto.randomUUID(), isDrill, ...(note ? { note } : {}) } });
  }

  queue(isDrill: boolean): Observable<ContingencyQueue> {
    return this.#api.invoke(findContingencyQueue, { isDrill }, withEtag());
  }

  saveSettings(body: PutContingencySettingsRequestDto): Observable<ContingencySettingsLevels> {
    return this.#api.invoke(updateTenantContingencySettings, { body });
  }

  // ---------- Llamado general ----------
  generalCalls(): Observable<GeneralCall[]> {
    return this.#api.invoke(findAllGeneralCalls, { status: 'ACTIVE' });
  }

  generalCall(id: string): Observable<GeneralCall> {
    return this.#api.invoke(findGeneralCall, { id }, withEtag());
  }

  callAll(body: Omit<CreateGeneralCallRequestDto, 'id'>): Observable<GeneralCall> {
    return this.#api.invoke(createGeneralCall, { body: { id: crypto.randomUUID(), ...body } });
  }

  endCall(id: string): Observable<unknown> {
    return this.#api.invoke(createGeneralCallEnd, { id, body: { id: crypto.randomUUID() } });
  }

  /** «Voy» / «No puedo» del voluntario; gana la más nueva. */
  respond(id: string, response: GeneralCallResponse): Observable<unknown> {
    return this.#api.invoke(createMyGeneralCallResponse, { id, body: { id: crypto.randomUUID(), response, occurredAt: new Date().toISOString() } });
  }

  // ---------- Evento mayor ----------
  majorEvents(isDrill: boolean): Observable<MajorEvent[]> {
    return this.#api.invoke(findAllMajorEvents, { status: 'ACTIVE', isDrill });
  }

  majorEvent(id: string): Observable<MajorEvent> {
    return this.#api.invoke(findMajorEvent, { id }, withEtag());
  }

  createEvent(body: Omit<CreateMajorEventRequestDto, 'id'>): Observable<MajorEvent> {
    return this.#api.invoke(createMajorEvent, { body: { id: crypto.randomUUID(), ...body } });
  }

  /** `incidentIds` es el conjunto completo. 409 STALE_MAJOR_EVENT. */
  updateEvent(id: string, body: UpdateMajorEventRequestDto): Observable<MajorEvent> {
    return this.#api.invoke(updateMajorEvent, { id, body });
  }

  closeEvent(id: string): Observable<unknown> {
    return this.#api.invoke(createMajorEventClose, { id, body: { id: crypto.randomUUID() } });
  }

  /** Para elegir al coordinador: personas activas del cuerpo (pide `personnel:see`). */
  people(search: string): Observable<readonly Readonly<{ id: string; name: string }>[]> {
    return this.#api
      .invoke(findAllFirefighters, { search, active: true, perPage: 8 })
      .pipe(map((page) => (page.data ?? []).map((person) => ({ id: person.id, name: [person.name, person.fatherLastName, person.motherLastName].filter(Boolean).join(' ') }))));
  }
}
