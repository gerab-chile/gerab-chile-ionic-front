import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { OperationsDemoStore } from './operations-demo';
import { IncidentTypeDto, IncidentTypeInput, RadioCodeDto } from './operations.models';

/**
 * Paso 6 · claves: tipos de emergencia (árbol) y claves operativas (contrato 02, etapa C).
 * El cuerpo parte con la plantilla RM cargada al crearse. DEMO: usa el simulador.
 * Al integrar: /operations/api/incident-types y /radio-codes.
 */
@Injectable({ providedIn: 'root' })
export class IncidentCodesService {
  readonly #demo = inject(OperationsDemoStore);

  incidentTypes(): Observable<IncidentTypeDto[]> {
    return this.#demo.incidentTypes();
  }
  updateIncidentType(typeId: string, input: IncidentTypeInput): Observable<void> {
    return this.#demo.updateIncidentType(typeId, input);
  }
  radioCodes(): Observable<RadioCodeDto[]> {
    return this.#demo.radioCodes();
  }
  /** `action` es fija del sistema: solo cambian código y nombre. */
  updateRadioCode(codeId: string, input: { code?: string; name?: string }): Observable<RadioCodeDto> {
    return this.#demo.updateRadioCode(codeId, input);
  }
}
