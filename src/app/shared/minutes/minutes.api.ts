import { inject, Injectable } from '@angular/core';
import { firstValueFrom, Observable } from 'rxjs';
import { OperationsApi } from 'src/app/core/api/operations';
import {
  createAgreementStatus,
  createHistoricMinutes,
  createMinutes,
  createMinutesApproval,
  createMinutesAttachment,
  createMinutesClosing,
  createMinutesDraftingReopening,
  createMinutesErrata,
  createMinutesVoiding,
  findAllAgreements,
  findAllMinutes,
  findAllMyAgreements,
  findMinutes,
  findMyMinutes,
  updateAgreement,
  updateMinutes,
  updateMinutesSignedFile,
  upsertMinutesAgreement,
  upsertMinutesItem,
} from 'src/app/core/api/operations/functions';
import {
  CreateHistoricMinutesRequestDto,
  MinutesFileContentType,
  PutAgreementRequestDto,
  PutMinutesItemRequestDto,
  UpdateAgreementRequestDto,
  UpdateMinutesRequestDto,
} from 'src/app/core/api/operations/models';
import { withEtag } from 'src/app/core/interceptor';
import { FilesService } from 'src/app/core/services/files';
import { Agreement, AgreementStatus, BookRef, Minutes, MinutesStatus, MinutesSummary } from './minutes';

/** Actas y acuerdos (contrato 46). Cada pieza del acta se guarda sola con su `version`. */
@Injectable({ providedIn: 'root' })
export class MinutesApi {
  readonly #api = inject(OperationsApi);
  readonly #files = inject(FilesService);

  list(filters: Readonly<{ book?: BookRef | null; year?: number; status?: MinutesStatus }> = {}): Observable<MinutesSummary[]> {
    return this.#api.invoke(
      findAllMinutes,
      {
        ...(filters.book ? { bookKind: filters.book.kind, ...(filters.book.companyId ? { companyId: filters.book.companyId } : {}) } : {}),
        ...(filters.year ? { year: filters.year } : {}),
        ...(filters.status ? { status: filters.status } : {}),
      },
      withEtag(),
    );
  }

  find(id: string): Observable<Minutes> {
    return this.#api.invoke(findMinutes, { id }, withEtag());
  }

  /** El acta aprobada de una sesión a la que fui citado (voluntario). */
  mine(id: string): Observable<Minutes> {
    return this.#api.invoke(findMyMinutes, { id });
  }

  create(meetingId: string, number?: number): Observable<Minutes> {
    return this.#api.invoke(createMinutes, { body: { id: crypto.randomUUID(), meetingId, ...(number ? { number } : {}) } });
  }

  update(id: string, body: UpdateMinutesRequestDto): Observable<Minutes> {
    return this.#api.invoke(updateMinutes, { id, body });
  }

  /** Devuelve el acta completa, con la `version` nueva del punto. */
  saveItem(id: string, itemId: string, body: PutMinutesItemRequestDto): Observable<Minutes> {
    return this.#api.invoke(upsertMinutesItem, { id, itemId, body });
  }

  saveAgreement(id: string, agreementId: string, body: PutAgreementRequestDto): Observable<Agreement> {
    return this.#api.invoke(upsertMinutesAgreement, { id, agreementId, body });
  }

  close(id: string): Observable<Minutes> {
    return this.#api.invoke(createMinutesClosing, { id });
  }

  reopen(id: string): Observable<Minutes> {
    return this.#api.invoke(createMinutesDraftingReopening, { id });
  }

  approve(id: string, meetingId: string, notes?: string | null): Observable<Minutes> {
    return this.#api.invoke(createMinutesApproval, { id, body: { meetingId, ...(notes ? { notes } : {}) } });
  }

  errata(id: string, text: string): Observable<Minutes> {
    return this.#api.invoke(createMinutesErrata, { id, body: { id: crypto.randomUUID(), text } });
  }

  void(id: string, reason: string): Observable<Minutes> {
    return this.#api.invoke(createMinutesVoiding, { id, body: { reason } });
  }

  /** Sube el PDF o la imagen y devuelve su `fileId` (para el acta firmada o una histórica). */
  async upload(file: File): Promise<string> {
    const upload = await firstValueFrom(this.#api.invoke(createMinutesAttachment, { body: { contentType: file.type as MinutesFileContentType, sizeBytes: file.size, name: file.name } }));
    await this.#files.put(upload.uploadUrl, upload.uploadHeaders, file);
    return upload.fileId;
  }

  signedFile(id: string, fileId: string): Observable<Minutes> {
    return this.#api.invoke(updateMinutesSignedFile, { id, body: { fileId } });
  }

  historic(body: CreateHistoricMinutesRequestDto): Observable<Minutes> {
    return this.#api.invoke(createHistoricMinutes, { body });
  }

  /** La URL firmada vigente del acta firmada. */
  fileUrl(minutes: Minutes): Promise<string | null> {
    const file = minutes.signedFile;
    return file ? this.#files.freshUrl(file.url, file.urlExpiresAt, file.fileId) : Promise.resolve(null);
  }

  // ---------- Acuerdos ----------
  agreements(filters: Readonly<{ book?: BookRef | null; status?: AgreementStatus; overdue?: boolean; year?: number; ownerFirefighterId?: string }> = {}): Observable<Agreement[]> {
    return this.#api.invoke(
      findAllAgreements,
      {
        ...(filters.book ? { bookKind: filters.book.kind, ...(filters.book.companyId ? { companyId: filters.book.companyId } : {}) } : {}),
        ...(filters.status ? { status: filters.status } : {}),
        ...(filters.overdue ? { overdue: true } : {}),
        ...(filters.year ? { year: filters.year } : {}),
        ...(filters.ownerFirefighterId ? { ownerFirefighterId: filters.ownerFirefighterId } : {}),
      },
      withEtag(),
    );
  }

  myAgreements(): Observable<{ items: Agreement[]; overdue: number }> {
    return this.#api.invoke(findAllMyAgreements, undefined, withEtag());
  }

  updateAgreement(id: string, body: UpdateAgreementRequestDto): Observable<Agreement> {
    return this.#api.invoke(updateAgreement, { id, body });
  }

  setStatus(id: string, status: AgreementStatus, note?: string | null, version?: number): Observable<Agreement> {
    return this.#api.invoke(createAgreementStatus, { id, body: { status, ...(note ? { note } : {}), ...(version !== undefined ? { version } : {}) } });
  }
}
