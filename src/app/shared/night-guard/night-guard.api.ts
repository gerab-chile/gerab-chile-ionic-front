import { inject, Injectable } from '@angular/core';
import { forkJoin, map, Observable } from 'rxjs';
import { OperationsApi } from 'src/app/core/api/operations';
import {
  createNightGuardShift,
  createNightGuardShiftCover,
  createNightGuardShiftStatusChange,
  findAllFirefighters,
  findAllMyNightGuards,
  findAllStationNightGuards,
  findNightGuard,
  findStationNightGuardSettings,
  updateStationNightGuardSettings,
} from 'src/app/core/api/operations/functions';
import { NightGuardActionResponseDto, UpdateNightGuardSettingsRequestDto } from 'src/app/core/api/operations/models';
import { withEtag } from 'src/app/core/interceptor';
import { GuardPerson, MyNightGuards, NightGuard, NightGuardDetail, NightGuardSettings, NightGuardShiftChange } from './night-guard';

/** Guardia nocturna (contrato 42). Las acciones llevan un id del equipo, para reintentar sin duplicar. */
@Injectable({ providedIn: 'root' })
export class NightGuardApi {
  readonly #api = inject(OperationsApi);

  mine(): Observable<MyNightGuards> {
    return this.#api.invoke(findAllMyNightGuards, undefined);
  }

  /** Fechas locales, hasta 62 días (ETag). */
  station(stationId: string, from: string, to: string): Observable<NightGuard[]> {
    return this.#api.invoke(findAllStationNightGuards, { id: stationId, from, to }, withEtag());
  }

  night(id: string): Observable<NightGuardDetail> {
    return this.#api.invoke(findNightGuard, { id }, withEtag());
  }

  /** Anotarse; con `firefighterId`, un oficial inscribe a otro (puede pasarse del cupo: `OVER_QUOTA`). */
  join(nightGuardId: string, firefighterId?: string): Observable<NightGuardActionResponseDto> {
    return this.#api.invoke(createNightGuardShift, { id: nightGuardId, body: { id: crypto.randomUUID(), ...(firefighterId ? { firefighterId } : {}) } });
  }

  change(shiftId: string, status: NightGuardShiftChange, reason?: string | null): Observable<NightGuardActionResponseDto> {
    return this.#api.invoke(createNightGuardShiftStatusChange, { id: shiftId, body: { status, ...(reason ? { reason } : {}) } });
  }

  /** «Yo cubro»: gana el primero (409 COVER_TAKEN). */
  cover(shiftId: string): Observable<NightGuardActionResponseDto> {
    return this.#api.invoke(createNightGuardShiftCover, { id: shiftId, body: { id: crypto.randomUUID() } });
  }

  /** Los voluntarios activos de las compañías del cuartel, para la plantilla y para inscribir a alguien. */
  people(companyIds: readonly string[]): Observable<GuardPerson[]> {
    // Sin compañías, las que el permiso de la sesión deja ver.
    const ids: readonly (string | undefined)[] = companyIds.length ? companyIds : [undefined];
    return forkJoin(ids.map((companyId) => this.#api.invoke(findAllFirefighters, { ...(companyId ? { companyId } : {}), active: true, perPage: 100 }))).pipe(
      map((pages) =>
        pages
          .flatMap((page) => page.data ?? [])
          .map((p) => ({ id: p.id, companyId: p.companyId, name: [p.name, p.fatherLastName, p.motherLastName].filter(Boolean).join(' ') }))
          .sort((a, b) => a.name.localeCompare(b.name)),
      ),
    );
  }

  settings(stationId: string): Observable<NightGuardSettings> {
    return this.#api.invoke(findStationNightGuardSettings, { id: stationId });
  }

  saveSettings(stationId: string, body: UpdateNightGuardSettingsRequestDto): Observable<NightGuardSettings> {
    return this.#api.invoke(updateStationNightGuardSettings, { id: stationId, body });
  }
}
