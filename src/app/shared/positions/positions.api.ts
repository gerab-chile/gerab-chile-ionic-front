import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { OperationsApi } from 'src/app/core/api/operations';
import {
  createPositionActing,
  createPositionAssignmentEnding,
  createPositionHolder,
  findAllMyPositions,
  findAllPositionHistory,
  findAllPositions,
  findFirefighterPositions,
  findPosition,
  findPositionPermissions,
  updatePositionPermissions,
} from 'src/app/core/api/operations/functions';
import { AppointHolderRequestDto, AssignActingRequestDto, PositionPermissionItemRequestDto } from 'src/app/core/api/operations/models';
import { withEtag } from 'src/app/core/interceptor';
import { PersonPositions, PositionDetail, PositionHistoryLine, PositionPermissions, PositionSummary } from './positions';

export type Appointment = Readonly<{ position: PositionDetail; assignmentId: string; warnings: readonly string[] }>;

/** Cargos, ocupantes, subrogancias y permisos de cada cargo (contrato 47). */
@Injectable({ providedIn: 'root' })
export class PositionsApi {
  readonly #api = inject(OperationsApi);

  list(filters: Readonly<{ companyId?: string | null; vacantOnly?: boolean; search?: string }> = {}): Observable<PositionSummary[]> {
    return this.#api.invoke(
      findAllPositions,
      { ...(filters.companyId ? { companyId: filters.companyId } : {}), ...(filters.vacantOnly ? { vacantOnly: true } : {}), ...(filters.search ? { search: filters.search } : {}) },
      withEtag(),
    );
  }

  find(code: string, companyId?: string | null): Observable<PositionDetail> {
    return this.#api.invoke(findPosition, { code, ...(companyId ? { companyId } : {}) }, withEtag());
  }

  history(code: string, companyId?: string | null, cursor?: string | null): Observable<{ items: PositionHistoryLine[]; nextCursor: string | null }> {
    return this.#api.invoke(findAllPositionHistory, { code, limit: 30, ...(companyId ? { companyId } : {}), ...(cursor ? { cursor } : {}) });
  }

  appoint(code: string, body: Omit<AppointHolderRequestDto, 'id'>): Observable<Appointment> {
    return this.#api.invoke(createPositionHolder, { code, body: { id: crypto.randomUUID(), ...body } });
  }

  acting(code: string, body: Omit<AssignActingRequestDto, 'id'>): Observable<Appointment> {
    return this.#api.invoke(createPositionActing, { code, body: { id: crypto.randomUUID(), ...body } });
  }

  end(assignmentId: string, on: string, note?: string | null): Observable<PositionDetail> {
    return this.#api.invoke(createPositionAssignmentEnding, { assignmentId, body: { on, ...(note ? { note } : {}) } });
  }

  permissions(code: string): Observable<PositionPermissions> {
    return this.#api.invoke(findPositionPermissions, { code });
  }

  savePermissions(code: string, items: readonly PositionPermissionItemRequestDto[], version: number): Observable<PositionPermissions> {
    return this.#api.invoke(updatePositionPermissions, { code, body: { items: [...items], version } });
  }

  ofFirefighter(id: string): Observable<PersonPositions> {
    return this.#api.invoke(findFirefighterPositions, { id });
  }

  mine(): Observable<PersonPositions> {
    return this.#api.invoke(findAllMyPositions, undefined);
  }
}
