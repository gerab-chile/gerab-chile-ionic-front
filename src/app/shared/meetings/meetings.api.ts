import { inject, Injectable, signal } from '@angular/core';
import { firstValueFrom, Observable, tap } from 'rxjs';
import { OperationsApi } from 'src/app/core/api/operations';
import {
  createMeeting,
  createMeetingAudiencePreview,
  createMeetingCancellation,
  createMeetingInvitees,
  createMeetingReminder,
  createMeetingRollReopening,
  createMeetingSending,
  createMessageTemplate,
  createMessageTemplateArchive,
  createMessageTemplateRestore,
  createMyMeetingResponse,
  createMyNoticeRead,
  createNotice,
  createNoticeAttachment,
  findAllMeetingInvitees,
  findAllMeetings,
  findAllMessageTemplates,
  findAllMyMeetings,
  findAllMyNotices,
  findAllNoticeReaders,
  findAllNotices,
  findAllTemplateVariables,
  findMeeting,
  findMeetingRoll,
  findTenantMeetingSettings,
  updateMeeting,
  updateMeetingRoll,
  updateMessageTemplate,
  updateTenantMeetingSettings,
} from 'src/app/core/api/operations/functions';
import {
  CreateMeetingRequestDto,
  CreateMessageTemplateRequestDto,
  MeetingRollEntryRequestDto,
  NoticeAttachmentContentType,
  UpdateMeetingRequestDto,
  UpdateMeetingSettingsRequestDto,
  UpdateMessageTemplateRequestDto,
} from 'src/app/core/api/operations/models';
import { withEtag } from 'src/app/core/interceptor';
import { FilesService } from 'src/app/core/services/files';
import {
  Audience,
  AudiencePreview,
  Invitee,
  Meeting,
  MeetingAnswer,
  MeetingRoll,
  MeetingSettings,
  MeetingStatus,
  MessageTemplate,
  MyMeetings,
  Notice,
  NoticeReader,
  TemplatePurpose,
  TemplateVariable,
} from './meetings';

/** Hasta 10 MB: PDF o imagen (decisión 6). */
export const NOTICE_ATTACHMENT_MAX_BYTES = 10 * 1024 * 1024;
export const NOTICE_ATTACHMENT_TYPES: readonly string[] = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];

/**
 * Citaciones, comunicados y plantillas (contrato 45). Las altas llevan un id del equipo para reintentar sin duplicar.
 * Guarda los pendientes del voluntario (`pendingResponses` y `unreadNotices`) para el número de la pestaña.
 */
@Injectable({ providedIn: 'root' })
export class MeetingsApi {
  readonly #api = inject(OperationsApi);
  readonly #files = inject(FilesService);

  /** Citaciones sin responder + comunicados sin leer, para la pestaña «Citaciones». */
  readonly $pending = signal(0);

  // ---------- Voluntario ----------
  mine(): Observable<MyMeetings> {
    return this.#api.invoke(findAllMyMeetings, undefined, withEtag()).pipe(tap((mine) => this.$pending.set(mine.pendingResponses + mine.unreadNotices)));
  }

  /** Refresca solo el número de la pestaña (sin error si falla). */
  refreshPending() {
    this.mine().subscribe({ error: () => undefined });
  }

  respond(id: string, response: MeetingAnswer, reason?: string | null, occurredAt?: string): Observable<Meeting> {
    return this.#api.invoke(createMyMeetingResponse, { id, body: { response, ...(reason ? { reason } : {}), ...(occurredAt ? { occurredAt } : {}) } });
  }

  myNotices(): Observable<Notice[]> {
    return this.#api.invoke(findAllMyNotices, undefined, withEtag());
  }

  read(id: string): Observable<unknown> {
    return this.#api.invoke(createMyNoticeRead, { id });
  }

  // ---------- Quien cita (meetings:manage) ----------
  list(filters: Readonly<{ status?: MeetingStatus; from?: string; to?: string }> = {}): Observable<Meeting[]> {
    return this.#api.invoke(findAllMeetings, { ...filters }, withEtag());
  }

  find(id: string): Observable<Meeting> {
    return this.#api.invoke(findMeeting, { id }, withEtag());
  }

  create(body: CreateMeetingRequestDto): Observable<Meeting> {
    return this.#api.invoke(createMeeting, { body });
  }

  update(id: string, body: UpdateMeetingRequestDto): Observable<Meeting> {
    return this.#api.invoke(updateMeeting, { id, body });
  }

  send(id: string): Observable<Meeting> {
    return this.#api.invoke(createMeetingSending, { id });
  }

  cancel(id: string, reason: string): Observable<Meeting> {
    return this.#api.invoke(createMeetingCancellation, { id, body: { reason } });
  }

  remind(id: string): Observable<unknown> {
    return this.#api.invoke(createMeetingReminder, { id });
  }

  invitees(id: string): Observable<Invitee[]> {
    return this.#api.invoke(findAllMeetingInvitees, { id }, withEtag());
  }

  addInvitees(id: string, firefighterIds: readonly string[]): Observable<unknown> {
    return this.#api.invoke(createMeetingInvitees, { id, body: { firefighterIds: [...firefighterIds] } });
  }

  preview(audience: Audience, startsAt?: string | null): Observable<AudiencePreview> {
    return this.#api.invoke(createMeetingAudiencePreview, { body: { audience, ...(startsAt ? { startsAt } : {}) } });
  }

  roll(id: string): Observable<MeetingRoll> {
    return this.#api.invoke(findMeetingRoll, { id }, withEtag());
  }

  saveRoll(id: string, entries: readonly MeetingRollEntryRequestDto[], close = false): Observable<MeetingRoll> {
    return this.#api.invoke(updateMeetingRoll, { id, body: { entries: [...entries], ...(close ? { close: true } : {}) } });
  }

  reopenRoll(id: string): Observable<MeetingRoll> {
    return this.#api.invoke(createMeetingRollReopening, { id });
  }

  // ---------- Comunicados ----------
  notices(): Observable<Notice[]> {
    return this.#api.invoke(findAllNotices, undefined, withEtag());
  }

  readers(id: string): Observable<NoticeReader[]> {
    return this.#api.invoke(findAllNoticeReaders, { id });
  }

  /** Sube el adjunto directo al almacenamiento y devuelve su `fileId` para el `POST /notices`. */
  async uploadAttachment(file: File): Promise<string> {
    const upload = await firstValueFrom(this.#api.invoke(createNoticeAttachment, { body: { contentType: file.type as NoticeAttachmentContentType, sizeBytes: file.size, name: file.name } }));
    await this.#files.put(upload.uploadUrl, upload.uploadHeaders, file);
    return upload.fileId;
  }

  sendNotice(body: Readonly<{ id: string; title: string; body: string; audience: Audience; channels: readonly string[]; attachmentFileId?: string | null }>): Observable<Notice> {
    return this.#api.invoke(createNotice, {
      body: { id: body.id, title: body.title, body: body.body, audience: body.audience, channels: body.channels as ('APP' | 'EMAIL')[], ...(body.attachmentFileId ? { attachmentFileId: body.attachmentFileId } : {}) },
    });
  }

  /** La URL firmada vigente del adjunto (se renueva si venció). */
  attachmentUrl(notice: Notice): Promise<string | null> {
    const attachment = notice.attachment;
    return attachment ? this.#files.freshUrl(attachment.url, attachment.urlExpiresAt, attachment.fileId) : Promise.resolve(null);
  }

  // ---------- Plantillas ----------
  templates(purpose?: TemplatePurpose, includeArchived = false): Observable<MessageTemplate[]> {
    return this.#api.invoke(findAllMessageTemplates, { ...(purpose ? { purpose } : {}), ...(includeArchived ? { includeArchived: 'true' } : {}) });
  }

  variables(purpose: TemplatePurpose): Observable<TemplateVariable[]> {
    return this.#api.invoke(findAllTemplateVariables, { purpose });
  }

  createTemplate(body: CreateMessageTemplateRequestDto): Observable<MessageTemplate> {
    return this.#api.invoke(createMessageTemplate, { body });
  }

  updateTemplate(id: string, body: UpdateMessageTemplateRequestDto): Observable<MessageTemplate> {
    return this.#api.invoke(updateMessageTemplate, { id, body });
  }

  archiveTemplate(id: string, archive: boolean): Observable<MessageTemplate> {
    return this.#api.invoke(archive ? createMessageTemplateArchive : createMessageTemplateRestore, { id });
  }

  // ---------- Quórum (tenant-settings:manage) ----------
  settings(): Observable<MeetingSettings> {
    return this.#api.invoke(findTenantMeetingSettings, undefined);
  }

  saveSettings(body: UpdateMeetingSettingsRequestDto): Observable<MeetingSettings> {
    return this.#api.invoke(updateTenantMeetingSettings, { body });
  }
}
