import { inject, Injectable, signal } from '@angular/core';
import { map, Observable, tap } from 'rxjs';
import { OperationsApi } from 'src/app/core/api/operations';
import {
  findAllMyIncidents,
  findMyCompany,
  findMyIncident,
  findMyStation,
} from 'src/app/core/api/operations/functions';
import { withEtag } from 'src/app/core/interceptor';
import { MyCompany, MyIncidentDetail, MyIncidentsPage, MyStation } from './company.models';

/**
 * Lo que ve un voluntario común de su compañía (contrato 14, permiso `alerts:respond`). Sin voluntario ligado, las
 * cuatro rutas responden 404 FIREFIGHTER_NOT_LINKED.
 */
@Injectable({ providedIn: 'root' })
export class CompanyApi {
  readonly #api = inject(OperationsApi);
  /** La compañía de mi voluntario, para la sala `company:<id>` del tiempo real (contrato 17). */
  readonly $companyId = signal<string | null>(null);

  /** «Mi compañía ahora» (ETag). */
  company(): Observable<MyCompany> {
    return this.#api.invoke(findMyCompany, undefined, withEtag()).pipe(tap((company) => this.$companyId.set(company.company.id)));
  }

  /** Mi cuartel ahora: quién marcó entrada y si cada carro puede salir (ETag). */
  station(): Observable<MyStation> {
    return this.#api.invoke(findMyStation, undefined, withEtag());
  }

  /** Emergencias de mi compañía y las que respondí, de la más nueva a la más antigua. Sin fechas: los últimos 30 días. */
  incidents(range: Readonly<{ from?: string; to?: string }>, page: number, perPage = 25): Observable<MyIncidentsPage> {
    return this.#api
      .invoke(findAllMyIncidents, { ...range, page, perPage })
      .pipe(map((result) => ({ data: result.data ?? [], pagination: result.pagination ?? null })));
  }

  /** Detalle de solo lectura: 404 si mi compañía no fue y yo no respondí. */
  incident(id: string): Observable<MyIncidentDetail> {
    return this.#api.invoke(findMyIncident, { id });
  }
}
