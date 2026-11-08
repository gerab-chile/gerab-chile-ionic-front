import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { OperationsApi } from 'src/app/core/api/operations';
import {
  findAllIncidentTypes,
  findAllRadioCodes,
  findTenantSettings,
  importIncidentTypeTemplate,
  updateIncidentType,
  updateRadioCode,
  updateTenantSettings,
} from 'src/app/core/api/operations/functions';
import type { UpdateTenantSettingsRequestDto } from 'src/app/core/api/operations';
import { IncidentTypeDto, IncidentTypeInput, NoMinimumResourcesPolicy, RadioCodeDto, TenantSettingsDto } from './operations.models';

/**
 * Paso 6 · tipos de emergencia (árbol) y claves radiales (gerab-chile-backend: docs/contracts/02-tenant-setup.md, etapa C).
 * Todo cuerpo parte con la plantilla del Consejo de Comandantes RM; aquí se muestra y se edita.
 */
@Injectable({ providedIn: 'root' })
export class IncidentCodesService {
  readonly #api = inject(OperationsApi);

  /** Árbol ordenado por número (10-9 antes que 10-10). */
  incidentTypes(): Observable<IncidentTypeDto[]> {
    return this.#api.invoke(findAllIncidentTypes);
  }
  /** Las listas reemplazan; `standardCode` no se edita. */
  updateIncidentType(typeId: string, input: IncidentTypeInput): Observable<Omit<IncidentTypeDto, 'children'>> {
    return this.#api.invoke(updateIncidentType, { id: typeId, body: input });
  }
  /** Agrega lo que falte de la plantilla RM (también lo archivado) sin tocar lo editado. */
  restoreTemplate(): Observable<{ created: number }> {
    return this.#api.invoke(importIncidentTypeTemplate);
  }
  /** Por código (0-9 antes que 0-10). */
  radioCodes(): Observable<RadioCodeDto[]> {
    return this.#api.invoke(findAllRadioCodes);
  }
  /** `action` es fija del sistema: solo cambian código y nombre. */
  updateRadioCode(codeId: string, input: { code?: string; name?: string }): Observable<RadioCodeDto> {
    return this.#api.invoke(updateRadioCode, { id: codeId, body: input });
  }
  /** Contrato 06 (seguimiento): qué sugiere la central con una clave sin material mínimo. Nunca cambiada: SELECT_NEAREST_PUMP. */
  settings(): Observable<TenantSettingsDto> {
    return this.#api.invoke(findTenantSettings);
  }
  updateNoMinimumResourcesPolicy(policy: NoMinimumResourcesPolicy): Observable<TenantSettingsDto> {
    return this.updateSettings({ noMinimumResourcesPolicy: policy });
  }
  /** Contrato 08: cambio de guardia («HH:mm»), «Voy directo al lugar» y preaviso automático. */
  updateSettings(input: UpdateTenantSettingsRequestDto): Observable<TenantSettingsDto> {
    return this.#api.invoke(updateTenantSettings, { body: input });
  }
}
