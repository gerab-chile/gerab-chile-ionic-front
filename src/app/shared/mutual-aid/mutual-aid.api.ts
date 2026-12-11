import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { OperationsApi } from 'src/app/core/api/operations';
import {
  createIncidentMutualAidRequest,
  createMutualAidAgreement,
  createMutualAidAgreementAcceptance,
  createMutualAidAgreementEnd,
  createMutualAidAgreementResumption,
  createMutualAidAgreementSuspension,
  createMutualAidRequestAnswer,
  createMutualAidRequestCancel,
  createMutualAidRequestSearchTeamRelease,
  createMutualAidRequestUnitRelease,
  findCommonCodes,
  findIncidentMutualAidRequests,
  findMutualAidAgreements,
  findMutualAidRequests,
  findMutualAidRequestView,
  findMutualAidTenants,
  findTenantMutualAidSettings,
  updateIncidentTypeCommonCode,
  updateMutualAidAgreement,
  updateRadioCodeCommonCode,
  updateTenantMutualAidSettings,
} from 'src/app/core/api/operations/functions';
import {
  CommonCodeKind,
  CommonCodeResultResponseDto,
  MutualAidAnswerRequestDto,
  MutualAidAnswerResultResponseDto,
  MutualAidDirection,
  MutualAidInviteRequestDto,
  MutualAidRequestListResponseDto,
  MutualAidRequestRequestDto,
  MutualAidSettingsRequestDto,
  MutualAidSideRequestDto,
  MutualAidSideUpdateRequestDto,
  MutualAidStatus,
  MutualAidTenantResponseDto,
} from 'src/app/core/api/operations/models';
import { withEtag } from 'src/app/core/interceptor';
import { CommonCode, MutualAidAgreement, MutualAidRequest, MutualAidSettings, MutualAidView } from './mutual-aid';

/** Apoyo entre cuerpos (contrato 61): convenios, equivalencias, pedidos de A, respuestas de B y la vista de B. */
@Injectable({ providedIn: 'root' })
export class MutualAidApi {
  readonly #api = inject(OperationsApi);

  // ---------- Convenios ----------
  agreements(): Observable<MutualAidAgreement[]> {
    return this.#api.invoke(findMutualAidAgreements, {});
  }

  tenants(query: string): Observable<MutualAidTenantResponseDto[]> {
    return this.#api.invoke(findMutualAidTenants, { query });
  }

  invite(body: MutualAidInviteRequestDto): Observable<MutualAidAgreement> {
    return this.#api.invoke(createMutualAidAgreement, { body });
  }

  accept(id: string, body: MutualAidSideRequestDto): Observable<MutualAidAgreement> {
    return this.#api.invoke(createMutualAidAgreementAcceptance, { id, body });
  }

  updateSide(id: string, body: MutualAidSideUpdateRequestDto): Observable<MutualAidAgreement> {
    return this.#api.invoke(updateMutualAidAgreement, { id, body });
  }

  suspend(id: string, reason: string | null = null): Observable<MutualAidAgreement> {
    return this.#api.invoke(createMutualAidAgreementSuspension, { id, body: { reason } });
  }

  resume(id: string): Observable<MutualAidAgreement> {
    return this.#api.invoke(createMutualAidAgreementResumption, { id, body: {} });
  }

  end(id: string, reason: string | null = null): Observable<MutualAidAgreement> {
    return this.#api.invoke(createMutualAidAgreementEnd, { id, body: { reason } });
  }

  // ---------- Equivalencias ----------
  commonCodes(kind: CommonCodeKind): Observable<CommonCode[]> {
    return this.#api.invoke(findCommonCodes, { kind });
  }

  /** `null` quita la asociación. */
  setCommonCode(kind: CommonCodeKind, id: string, commonCode: string | null): Observable<CommonCodeResultResponseDto> {
    return kind === 'INCIDENT_TYPE'
      ? this.#api.invoke(updateIncidentTypeCommonCode, { id, body: { commonCode } })
      : this.#api.invoke(updateRadioCodeCommonCode, { id, body: { commonCode } });
  }

  // ---------- Pedidos ----------
  incidentRequests(incidentId: string): Observable<MutualAidRequest[]> {
    return this.#api.invoke(findIncidentMutualAidRequests, { id: incidentId });
  }

  /** Idempotente por `id`: «Pedir más» es otro pedido. */
  request(incidentId: string, body: MutualAidRequestRequestDto): Observable<MutualAidRequest> {
    return this.#api.invoke(createIncidentMutualAidRequest, { id: incidentId, body });
  }

  requests(
    direction: MutualAidDirection,
    status?: MutualAidStatus,
    cursor?: string,
  ): Observable<MutualAidRequestListResponseDto> {
    return this.#api.invoke(findMutualAidRequests, {
      direction,
      ...(status ? { status } : {}),
      ...(cursor ? { cursor } : {}),
    });
  }

  cancel(id: string, reason: string | null = null): Observable<MutualAidRequest> {
    return this.#api.invoke(createMutualAidRequestCancel, { id, body: { reason } });
  }

  release(id: string, unitId: string): Observable<MutualAidRequest> {
    return this.#api.invoke(createMutualAidRequestUnitRelease, { id, unitId });
  }

  /** Contrato 62: libera un equipo de B en una búsqueda (queda retirado y sin sector; B recibe el aviso). */
  releaseSearchTeam(id: string, teamId: string): Observable<MutualAidRequest> {
    return this.#api.invoke(createMutualAidRequestSearchTeamRelease, { id, teamId });
  }

  /** Una respuesta por pedido, idempotente por `id`. */
  answer(id: string, body: MutualAidAnswerRequestDto): Observable<MutualAidAnswerResultResponseDto> {
    return this.#api.invoke(createMutualAidRequestAnswer, { id, body });
  }

  /** Lo que ve B de la emergencia de A, con ETag. */
  view(id: string): Observable<MutualAidView> {
    return this.#api.invoke(findMutualAidRequestView, { id }, withEtag());
  }

  // ---------- Ajustes ----------
  settings(): Observable<MutualAidSettings> {
    return this.#api.invoke(findTenantMutualAidSettings, {});
  }

  saveSettings(body: MutualAidSettingsRequestDto): Observable<MutualAidSettings> {
    return this.#api.invoke(updateTenantMutualAidSettings, { body });
  }
}
