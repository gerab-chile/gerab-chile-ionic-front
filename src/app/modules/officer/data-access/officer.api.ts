import { HttpContext } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { OperationsApi } from 'src/app/core/api/operations';
import {
  createIncidentLogisticsEvent,
  createIncidentCommandEvents,
  createIncidentPhoto,
  createIncidentPhotoConfirmation,
  createIncidentReportSignature,
  findAllMyCommandIncidents,
  findIncidentCommandPanel,
  findIncidentFieldReport,
  findIncidentReport,
  findIncidentReportPdf,
  updateIncidentConfirmedType,
  updateIncidentFieldReport,
} from 'src/app/core/api/operations/functions';
import { ConfirmedTypeResultResponseDto, LogisticsEventType, LogisticsFieldsRequestDto } from 'src/app/core/api/operations/models';
import { withEtag } from 'src/app/core/interceptor';
import {
  CommandEvent,
  CommandEventResult,
  CommandIncident,
  CommandPanel,
  FieldReport,
  FieldReportSave,
  FieldValue,
  IncidentPhoto,
  IncidentReport,
  PhotoUpload,
  ReportPdf,
  ReportPreview,
} from './officer.models';

/**
 * Lo que el celular del oficial a cargo le pide al backend (contrato 11): permisos `incidents:command` (mando, hitos,
 * subclave, toma de datos y fotos) e `incidents:close` (validar bitácoras y firmar el parte). El panel y el parte se
 * consultan con ETag. Todo lo que escribe lleva un id generado en el equipo, para reintentar sin duplicar.
 */
@Injectable({ providedIn: 'root' })
export class OfficerApi {
  readonly #api = inject(OperationsApi);

  /** Activas donde respondí «voy», voy en un carro o estoy a cargo. */
  myIncidents(): Observable<CommandIncident[]> {
    return this.#api.invoke(findAllMyCommandIncidents);
  }

  panel(incidentId: string): Observable<CommandPanel> {
    return this.#api.invoke(findIncidentCommandPanel, { id: incidentId }, withEtag());
  }

  /** De 1 a 100, en orden. Siempre 200: cada resultado dice CREATED, DUPLICATE o REJECTED (con `code`). */
  /** Contrato 54: los eventos de logística van por su lote; responde igual que el del mando. */
  sendLogisticsEvents(incidentId: string, events: readonly CommandEvent[], context?: HttpContext): Observable<CommandEventResult[]> {
    const body = { events: events.map((event) => ({ id: event.id, occurredAt: event.occurredAt, type: event.type as LogisticsEventType, logistics: (event as unknown as { logistics: LogisticsFieldsRequestDto }).logistics })) };
    return this.#api.invoke(createIncidentLogisticsEvent, { id: incidentId, body }, context).pipe(map((results) => results as unknown as CommandEventResult[]));
  }

  sendEvents(incidentId: string, events: readonly CommandEvent[], context?: HttpContext): Observable<CommandEventResult[]> {
    return this.#api.invoke(createIncidentCommandEvents, { id: incidentId, body: { events: [...events] } }, context).pipe(map(({ results }) => results));
  }

  /** 422 INCIDENT_TYPE_NOT_DESCENDANT: fuera de la preliminar, se reenvía con `force` y `note`. 409 STALE_UPDATE. */
  confirmType(incidentId: string, input: Readonly<{ incidentTypeId: string; force?: boolean; note?: string }>): Observable<ConfirmedTypeResultResponseDto> {
    return this.#api.invoke(updateIncidentConfirmedType, { id: incidentId, body: { ...input, occurredAt: new Date().toISOString() } });
  }

  fieldReport(incidentId: string): Observable<FieldReport> {
    return this.#api.invoke(findIncidentFieldReport, { id: incidentId });
  }

  /** Solo lo que cambió; por campo gana el `updatedAt` más nuevo (lo más viejo vuelve en `ignored`). */
  saveFieldReport(incidentId: string, values: Readonly<Record<string, { value: FieldValue; updatedAt: string }>>): Observable<FieldReportSave> {
    return this.#api.invoke(updateIncidentFieldReport, { id: incidentId, body: { values: { ...values } } });
  }

  /** Paso 1 de la foto. Ya confirmada (mismo id): `uploadUrl` null. */
  createPhoto(incidentId: string, input: { id: string; contentType: string; sizeBytes: number; takenAt: string; lat?: number; lng?: number; caption?: string }): Observable<PhotoUpload> {
    return this.#api.invoke(createIncidentPhoto, { id: incidentId, body: input });
  }

  /**
   * Paso 2: el archivo directo a S3 con la URL firmada. Va con `fetch` y no con HttpClient para que el interceptor no le
   * agregue la sesión de GERAB (S3 rechaza una segunda firma). Sin señal, la promesa falla con `TypeError`.
   */
  async uploadPhoto(upload: PhotoUpload, file: Blob): Promise<void> {
    const response = await fetch(upload.uploadUrl!, { method: 'PUT', body: file, headers: upload.uploadHeaders });
    if (!response.ok) throw new Error(`UPLOAD_FAILED_${response.status}`);
  }

  /** Paso 3. 409 FILE_NOT_UPLOADED si el archivo no llegó a S3. */
  confirmPhoto(incidentId: string, photoId: string): Observable<IncidentPhoto> {
    return this.#api.invoke(createIncidentPhotoConfirmation, { id: incidentId, photoId });
  }

  report(incidentId: string): Observable<ReportPreview> {
    return this.#api.invoke(findIncidentReport, { id: incidentId }, withEtag());
  }

  /** 201 GENERATING. 422 REPORT_BLOCKED, INVALID_PIN (no cierra la sesión), PIN_NOT_SET; 429 PIN_LOCKED. */
  sign(incidentId: string, id: string, pin: string): Observable<IncidentReport> {
    return this.#api.invoke(createIncidentReportSignature, { id: incidentId, body: { id, pin } });
  }

  /** GENERATING (preguntar otra vez en unos segundos) o READY con `url` de 10 minutos. */
  pdf(reportId: string): Observable<ReportPdf> {
    return this.#api.invoke(findIncidentReportPdf, { reportId });
  }
}
