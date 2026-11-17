import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { OperationsApi } from 'src/app/core/api/operations';
import { deleteIncidentMissingPerson, updateIncidentMissingPerson } from 'src/app/core/api/operations/functions';
import { MissingPerson, MissingPersonInput } from './missing-persons';

/**
 * Fichas de personas buscadas (contrato 23). `save` crea (sin `version`, con un id nuevo del front) o reemplaza (con la
 * `version` que se leyó): un campo que no se manda queda vacío, salvo `sensitive`, que sin mandarlo no cambia.
 */
@Injectable({ providedIn: 'root' })
export class MissingPersonsApi {
  readonly #api = inject(OperationsApi);

  save(incidentId: string, id: string, input: MissingPersonInput): Observable<MissingPerson> {
    return this.#api.invoke(updateIncidentMissingPerson, { incidentId, id, body: input });
  }

  /** Para una ficha cargada por error: sus datos personales se borran en el momento. */
  remove(incidentId: string, id: string): Observable<void> {
    return this.#api.invoke(deleteIncidentMissingPerson, { incidentId, id }).pipe(map(() => undefined));
  }
}
