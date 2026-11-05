import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiPathEnum } from 'src/environments';
import { ImportTemplateDto, ImportTemplateResource } from './operations.models';

const TEMPLATES = `${ApiPathEnum.OPERATIONS}/import-templates`;

/** Plantillas para importar desde Excel (gerab-chile-backend: docs/contracts/04-import-templates.md). */
@Injectable({ providedIn: 'root' })
export class ImportTemplatesService {
  readonly #http = inject(HttpClient);

  /** Solo las que el usuario puede descargar. Sirve para saber si mostrar «Descargar plantilla». */
  list(): Observable<ImportTemplateDto[]> {
    return this.#http.get<ImportTemplateDto[]>(TEMPLATES);
  }

  /** Con una URL recién firmada: pedirla justo antes de descargar. `404` si aún no está disponible. */
  get(resource: ImportTemplateResource): Observable<ImportTemplateDto> {
    return this.#http.get<ImportTemplateDto>(`${TEMPLATES}/${resource}`);
  }
}
