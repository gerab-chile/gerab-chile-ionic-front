import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { OperationsApi } from 'src/app/core/api/operations';
import { findIncidentPersonnel } from 'src/app/core/api/operations/functions';
import { withEtag } from 'src/app/core/interceptor';
import { Personnel } from './personnel';

/** El control de personal y de ERA con sesión (contrato 35): lo leen el oficial, la central y quien cierra, con ETag. */
@Injectable({ providedIn: 'root' })
export class PersonnelApi {
  readonly #api = inject(OperationsApi);

  get(incidentId: string): Observable<Personnel> {
    return this.#api.invoke(findIncidentPersonnel, { id: incidentId }, withEtag());
  }
}
