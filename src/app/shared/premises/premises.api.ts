import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { OperationsApi } from 'src/app/core/api/operations';
import {
  archivePremises,
  createFieldNoteApproval,
  createFieldNoteDismissal,
  createIncidentFieldNote,
  createPremises,
  createPremisesFile,
  createPremisesFileConfirmation,
  deletePremisesFile,
  findAllFieldNotes,
  findAllPremises,
  findPremises,
  findPremisesNearby,
  restorePremises,
  updatePremises,
} from 'src/app/core/api/operations/functions';
import {
  CreateFieldNoteApprovalRequestDto,
  CreatePremisesRequestDto,
  FieldNoteApprovalResponseDto,
  FieldNoteResponseDto,
  FieldNoteReviewStatus,
  PremisesFileUploadResponseDto,
  PremisesNearbyResponseDto,
  PremisesResponseDto,
  PremisesScope,
  PremisesSummaryResponseDto,
  UpdatePremisesRequestDto,
} from 'src/app/core/api/operations/models';
import { withEtag } from 'src/app/core/interceptor';
import { FieldNoteDraft } from 'src/ui';

export type Premises = Readonly<PremisesResponseDto>;
export type PremisesSummary = Readonly<PremisesSummaryResponseDto>;
export type PremisesInput = Readonly<CreatePremisesRequestDto>;
export type PremisesChanges = Readonly<UpdatePremisesRequestDto>;
export type FieldNote = Readonly<FieldNoteResponseDto>;
export type FieldNoteApproval = Readonly<CreateFieldNoteApprovalRequestDto>;

/**
 * Inmuebles y notas desde terreno con sesión de usuario (contrato 30): Administración › Inmuebles, la central y el
 * oficial. La lista va con ETag. La nota lleva un id propio: reintentarla no la repite (el backend responde 200 con la
 * misma). La tablet manda las suyas por el lote de eventos, no por aquí.
 */
@Injectable({ providedIn: 'root' })
export class PremisesApi {
  readonly #api = inject(OperationsApi);

  list(filters: Readonly<{ q?: string; scope?: `${PremisesScope}`; archived?: boolean }> = {}): Observable<{ items: PremisesSummary[] }> {
    return this.#api.invoke(findAllPremises, { ...filters, scope: filters.scope as PremisesScope | undefined }, withEtag());
  }

  find(id: string): Observable<Premises> {
    return this.#api.invoke(findPremises, { id });
  }

  /** La tarjeta que vería una emergencia en ese punto. */
  nearby(lat: number, lng: number): Observable<PremisesNearbyResponseDto> {
    return this.#api.invoke(findPremisesNearby, { lat, lng });
  }

  create(input: PremisesInput): Observable<Premises> {
    return this.#api.invoke(createPremises, { body: { ...input, construction: input.construction && [...input.construction], items: input.items && [...input.items] } });
  }

  /** `409 STALE_PREMISES` si otra persona la cambió antes (`details.version`). */
  update(id: string, changes: PremisesChanges): Observable<Premises> {
    return this.#api.invoke(updatePremises, { id, body: { ...changes, construction: changes.construction && [...changes.construction], items: changes.items && [...changes.items] } });
  }

  archive(id: string): Observable<void> {
    return this.#api.invoke(archivePremises, { id });
  }

  restore(id: string): Observable<Premises> {
    return this.#api.invoke(restorePremises, { id });
  }

  /** Paso 1 de 3 de un plano o foto (contrato 29): la URL para subirlo. */
  createFile(id: string, file: Readonly<{ id: string; name: string; contentType: string; sizeBytes: number }>): Observable<PremisesFileUploadResponseDto> {
    return this.#api.invoke(createPremisesFile, { id, body: file });
  }

  /** Paso 3: el backend revisa lo subido y lo deja en la ficha. */
  confirmFile(id: string, fileId: string): Observable<Premises> {
    return this.#api.invoke(createPremisesFileConfirmation, { id, fileId });
  }

  removeFile(id: string, fileId: string): Observable<void> {
    return this.#api.invoke(deletePremisesFile, { id, fileId });
  }

  /** Nota de la central o del oficial sobre el lugar de una emergencia. */
  createNote(incidentId: string, noteId: string, draft: FieldNoteDraft): Observable<FieldNote> {
    return this.#api.invoke(createIncidentFieldNote, { id: incidentId, body: { id: noteId, ...draft, occurredAt: new Date().toISOString() } });
  }

  notes(status: `${FieldNoteReviewStatus}` = 'PENDING'): Observable<{ items: FieldNote[] }> {
    return this.#api.invoke(findAllFieldNotes, { status: status as FieldNoteReviewStatus });
  }

  /** Sin `premisesId`, crea un inmueble en el punto de la nota. */
  approveNote(id: string, approval: FieldNoteApproval): Observable<FieldNoteApprovalResponseDto> {
    return this.#api.invoke(createFieldNoteApproval, { id, body: approval });
  }

  dismissNote(id: string, reason: string | null): Observable<FieldNote> {
    return this.#api.invoke(createFieldNoteDismissal, { id, body: reason ? { reason } : {} });
  }
}
