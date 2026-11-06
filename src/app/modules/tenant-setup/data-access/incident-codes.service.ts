import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiPathEnum } from 'src/environments';
import { IncidentTypeDto, IncidentTypeInput, RadioCodeDto } from './operations.models';

const INCIDENT_TYPES = `${ApiPathEnum.OPERATIONS}/incident-types`;
const RADIO_CODES = `${ApiPathEnum.OPERATIONS}/radio-codes`;

/**
 * Paso 6 · tipos de emergencia (árbol) y claves radiales (gerab-chile-backend: docs/contracts/02-tenant-setup.md, etapa C).
 * Todo cuerpo parte con la plantilla del Consejo de Comandantes RM; aquí se muestra y se edita.
 */
@Injectable({ providedIn: 'root' })
export class IncidentCodesService {
  readonly #http = inject(HttpClient);

  /** Árbol ordenado por número (10-9 antes que 10-10). */
  incidentTypes(): Observable<IncidentTypeDto[]> {
    return this.#http.get<IncidentTypeDto[]>(INCIDENT_TYPES);
  }
  /** Las listas reemplazan; `standardCode` no se edita. */
  updateIncidentType(typeId: string, input: IncidentTypeInput): Observable<IncidentTypeDto> {
    return this.#http.patch<IncidentTypeDto>(`${INCIDENT_TYPES}/${typeId}`, input);
  }
  /** Agrega lo que falte de la plantilla RM (también lo archivado) sin tocar lo editado. */
  restoreTemplate(): Observable<{ created: number }> {
    return this.#http.post<{ created: number }>(`${INCIDENT_TYPES}/import-template`, {});
  }
  /** Por código (0-9 antes que 0-10). */
  radioCodes(): Observable<RadioCodeDto[]> {
    return this.#http.get<RadioCodeDto[]>(RADIO_CODES);
  }
  /** `action` es fija del sistema: solo cambian código y nombre. */
  updateRadioCode(codeId: string, input: { code?: string; name?: string }): Observable<RadioCodeDto> {
    return this.#http.patch<RadioCodeDto>(`${RADIO_CODES}/${codeId}`, input);
  }
}
