import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { OperationsApi } from 'src/app/core/api/operations';
import { findAllImportTemplates, findImportTemplate } from 'src/app/core/api/operations/functions';
import { ImportTemplateDto, ImportTemplateResource } from './operations.models';

/** Plantillas para importar desde Excel (gerab-chile-backend: docs/contracts/04-import-templates.md). */
@Injectable({ providedIn: 'root' })
export class ImportTemplatesService {
  readonly #api = inject(OperationsApi);

  /** Solo las que el usuario puede descargar. Sirve para saber si mostrar «Descargar plantilla». */
  list(): Observable<ImportTemplateDto[]> {
    return this.#api.invoke(findAllImportTemplates);
  }

  /** Con una URL recién firmada: pedirla justo antes de descargar. `404` si aún no está disponible. */
  get(resource: ImportTemplateResource): Observable<ImportTemplateDto> {
    return this.#api.invoke(findImportTemplate, { resource });
  }
}
