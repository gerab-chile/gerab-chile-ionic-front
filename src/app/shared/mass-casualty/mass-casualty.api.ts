import { HttpContext } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { OperationsApi } from 'src/app/core/api/operations';
import {
  createHospital,
  createIncidentMassCasualtyCardLookup,
  createIncidentMassCasualtyEventBatch,
  createIncidentVictimPhoto,
  createIncidentVictimPhotoConfirmation,
  createTriageCardBatch,
  deleteHospital,
  findAllHospitals,
  findAllTriageCardBatches,
  findIncidentMassCasualty,
  findIncidentMassCasualtyVictim,
  findTriageCardBatch,
  updateHospital,
  updateIncidentMassCasualty,
} from 'src/app/core/api/operations/functions';
import { HospitalLocationRequestDto, VictimPhotoUploadResponseDto } from 'src/app/core/api/operations/models';
import { withEtag } from 'src/app/core/interceptor';
import { Hospital, MassCasualty, MassCasualtyEvent, MassCasualtyEventResult, MassCasualtyMode, TriageCardBatch, TriageCardLookup, TriageCardRef, TriageVictimDetail } from './mass-casualty';

export type VictimPhotoUpload = Readonly<VictimPhotoUploadResponseDto>;
export type HospitalInput = Readonly<{ name: string; location?: HospitalLocationRequestDto | null }>;

/**
 * Víctimas múltiples (contrato 68) con sesión: la central, el mando, la tablet de mando y el voluntario en la emergencia.
 * En la tablet de mando se provee de nuevo en la ruta, con su `HttpClient`, y cada envío lleva la sesión del oficial.
 */
@Injectable({ providedIn: 'root' })
export class MassCasualtyApi {
  readonly #api = inject(OperationsApi);

  /** Con `ETag`: el voluntario recibe la lista reducida (`full: false`, sin nota ni fotos). */
  get(incidentId: string): Observable<MassCasualty> {
    return this.#api.invoke(findIncidentMassCasualty, { id: incidentId }, withEtag());
  }

  /** Solo el mando y la central; cada lectura queda auditada. */
  victim(incidentId: string, victimId: string): Observable<TriageVictimDetail> {
    return this.#api.invoke(findIncidentMassCasualtyVictim, { id: incidentId, victimId });
  }

  /** Activar o desactivar el modo (idempotente). 409 INCIDENT_CLOSED. */
  setMode(incidentId: string, active: boolean, note?: string | null): Observable<MassCasualtyMode> {
    return this.#api.invoke(updateIncidentMassCasualty, { id: incidentId, body: { active, ...(note ? { note } : {}) } });
  }

  /** Con señal, al escanear: libre, en uso (y por quién en esta emergencia) o 404 CARD_NOT_FOUND. */
  lookupCard(incidentId: string, card: TriageCardRef): Observable<TriageCardLookup> {
    return this.#api.invoke(createIncidentMassCasualtyCardLookup, { id: incidentId, body: card });
  }

  /** Hasta 200 eventos; idempotente por `id`. */
  sendEvents(incidentId: string, events: readonly MassCasualtyEvent[], context?: HttpContext): Observable<readonly MassCasualtyEventResult[]> {
    return this.#api.invoke(createIncidentMassCasualtyEventBatch, { id: incidentId, body: { events: [...events] } }, context).pipe(map(({ results }) => results));
  }

  /** Foto, paso 1: la URL firmada. 400 FILE_TOO_LARGE | FILE_TYPE_NOT_ALLOWED, 409 MASS_CASUALTY_NOT_ACTIVE, 422 PHOTOS_LIMIT. */
  createPhoto(
    incidentId: string,
    victimId: string,
    body: Readonly<{ id: string; contentType: string; sizeBytes: number; takenAt: string }>,
    context?: HttpContext,
  ): Observable<VictimPhotoUpload> {
    return this.#api.invoke(createIncidentVictimPhoto, { id: incidentId, victimId, body }, context);
  }

  /** Foto, paso 2: el archivo a la URL firmada. */
  async uploadPhoto(upload: VictimPhotoUpload, file: Blob): Promise<void> {
    // Sin URL (almacenamiento local sin S3) no hay nada que subir.
    if (!upload.uploadUrl) return;
    const response = await fetch(upload.uploadUrl, { method: 'PUT', body: file, headers: upload.uploadHeaders });
    if (!response.ok) throw new Error(`UPLOAD_FAILED_${response.status}`);
  }

  /** Foto, paso 3. 409 FILE_NOT_UPLOADED si el archivo no llegó. */
  confirmPhoto(incidentId: string, victimId: string, photoId: string, context?: HttpContext): Observable<void> {
    return this.#api.invoke(createIncidentVictimPhotoConfirmation, { id: incidentId, victimId, photoId }, context);
  }

  // ---------- Hospitales del cuerpo ----------

  /** Los más usados primero. La leen los que escriben el triage y la administración. */
  hospitals(): Observable<Hospital[]> {
    return this.#api.invoke(findAllHospitals, {});
  }

  createHospital(input: HospitalInput): Observable<Hospital> {
    return this.#api.invoke(createHospital, { body: { id: crypto.randomUUID(), name: input.name, ...(input.location ? { location: input.location } : {}) } });
  }

  /** 409 STALE_UPDATE { current } y 409 DUPLICATE_VALUE { field: name }. */
  updateHospital(hospital: Pick<Hospital, 'id' | 'version'>, input: HospitalInput): Observable<Hospital> {
    return this.#api.invoke(updateHospital, { id: hospital.id, body: { name: input.name, location: input.location ?? null, version: hospital.version } });
  }

  /** Archiva: nunca se borra. */
  archiveHospital(id: string): Observable<void> {
    return this.#api.invoke(deleteHospital, { id });
  }

  // ---------- Tarjetas QR (Administración) ----------

  cardBatches(): Observable<TriageCardBatch[]> {
    return this.#api.invoke(findAllTriageCardBatches, {});
  }

  /** Con las tarjetas, para reimprimir. */
  cardBatch(batchId: string): Observable<TriageCardBatch> {
    return this.#api.invoke(findTriageCardBatch, { batchId });
  }

  /** De 1 a 200 tarjetas nuevas, con su número correlativo y su QR. */
  createCardBatch(count: number): Observable<TriageCardBatch> {
    return this.#api.invoke(createTriageCardBatch, { body: { count } });
  }
}
