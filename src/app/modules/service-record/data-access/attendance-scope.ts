import { inject, Injectable } from '@angular/core';
import { forkJoin, from, map, Observable } from 'rxjs';
import { AccessService, PERMISSIONS } from 'src/app/core/permissions';
import { WhoamiService } from 'src/app/core/services/whoami';
import { TenantStructureService } from 'src/app/modules/tenant-setup/data-access';

export type AttendanceCompany = Readonly<{ id: string; number: number; name: string; stationIds: readonly string[] }>;
export type AttendanceStation = Readonly<{ id: string; name: string; companyIds: readonly string[] }>;
export type AttendanceScopeInfo = Readonly<{ companies: readonly AttendanceCompany[]; stations: readonly AttendanceStation[]; tenantWide: boolean }>;

/**
 * Las compañías donde la sesión lleva la asistencia (`attendance:manage`, contrato 44), según `scopedPermissions`:
 * todo el cuerpo (TENANT), una compañía (COMPANY) o las compañías de un cuartel (STATION). El backend responde
 * 403 fuera del alcance; esto solo arma el selector de compañía.
 */
@Injectable({ providedIn: 'root' })
export class AttendanceScope {
  readonly #access = inject(AccessService);
  readonly #whoami = inject(WhoamiService);
  readonly #structure = inject(TenantStructureService);

  /** Con otro permiso (por ejemplo `meetings:manage`, contrato 45), el mismo cálculo de alcance. */
  load(permission: string = PERMISSIONS.ATTENDANCE.MANAGE): Observable<AttendanceScopeInfo> {
    return forkJoin([from(this.#whoami.load()), this.#structure.companies(), this.#structure.stations()]).pipe(
      map(([whoami, companies, stations]) => {
        const scoped = (whoami?.scopedPermissions ?? []).filter((p) => p.permission === permission);
        const tenantWide = this.#access.$isSuperadmin() || scoped.some((p) => p.scopeType === 'TENANT');
        const allowed = (companyId: string) =>
          tenantWide ||
          scoped.some((p) => (p.scopeType === 'COMPANY' && p.scopeId === companyId) || (p.scopeType === 'STATION' && !!stations.find((s) => s.id === p.scopeId)?.companyIds.includes(companyId)));
        const mapped = companies
          .filter((c) => allowed(c.id))
          .map((c) => ({ id: c.id, number: c.number, name: c.name, stationIds: stations.filter((s) => s.companyIds.includes(c.id)).map((s) => s.id) }))
          .sort((a, b) => a.number - b.number);
        return { companies: mapped, stations: stations.map((s) => ({ id: s.id, name: s.name, companyIds: s.companyIds })), tenantWide };
      }),
    );
  }
}
