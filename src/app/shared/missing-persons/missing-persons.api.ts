import { inject, Injectable } from '@angular/core';
import { firstValueFrom, map, Observable } from 'rxjs';
import { OperationsApi } from 'src/app/core/api/operations';
import {
  createIncidentMissingPersonPhoto,
  createIncidentMissingPersonPhotoConfirmation,
  deleteIncidentMissingPerson,
  deleteIncidentMissingPersonPhoto,
  updateIncidentMissingPerson,
} from 'src/app/core/api/operations/functions';
import { FilesService } from 'src/app/core/services/files';
import { MissingPerson, MissingPersonInput } from './missing-persons';

/**
 * Fichas de personas buscadas (contrato 23). `save` crea (sin `version`, con un id nuevo del front) o reemplaza (con la
 * `version` que se leyó): un campo que no se manda queda vacío, salvo `sensitive`, que sin mandarlo no cambia.
 */
@Injectable({ providedIn: 'root' })
export class MissingPersonsApi {
  readonly #api = inject(OperationsApi);
  readonly #files = inject(FilesService);

  save(incidentId: string, id: string, input: MissingPersonInput): Observable<MissingPerson> {
    return this.#api.invoke(updateIncidentMissingPerson, { incidentId, id, body: input });
  }

  /** Para una ficha cargada por error: sus datos personales se borran en el momento. */
  remove(incidentId: string, id: string): Observable<void> {
    return this.#api.invoke(deleteIncidentMissingPerson, { incidentId, id }).pipe(map(() => undefined));
  }

  /**
   * La foto (contrato 29): se pide la URL de subida, se sube directo al almacenamiento con sus encabezados y se confirma.
   * Devuelve la ficha con `photo`. JPEG o PNG de hasta 5 MB.
   */
  async uploadPhoto(incidentId: string, id: string, file: File): Promise<MissingPerson> {
    const upload = await firstValueFrom(this.#api.invoke(createIncidentMissingPersonPhoto, { incidentId, id, body: { contentType: file.type, sizeBytes: file.size } }));
    await this.#files.put(upload.uploadUrl, upload.uploadHeaders, file);
    return firstValueFrom(this.#api.invoke(createIncidentMissingPersonPhotoConfirmation, { incidentId, id, fileId: upload.fileId }));
  }

  removePhoto(incidentId: string, id: string): Observable<MissingPerson> {
    return this.#api.invoke(deleteIncidentMissingPersonPhoto, { incidentId, id });
  }
}
