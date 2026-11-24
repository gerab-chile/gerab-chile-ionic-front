import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { OperationsApi } from 'src/app/core/api/operations';
import { findTenantBreathingSettingChanges, findTenantSettings, updateTenantBreathingSettings } from 'src/app/core/api/operations/functions';
import { BreathingSettingsChangeResponseDto, BreathingSettingsResponseDto, UpdateBreathingSettingsRequestDto } from 'src/app/core/api/operations/models';

export type BreathingSettings = Readonly<BreathingSettingsResponseDto>;
export type BreathingSettingsInput = Readonly<UpdateBreathingSettingsRequestDto>;
export type BreathingSettingsChange = Readonly<BreathingSettingsChangeResponseDto>;

/**
 * «Equipos de respiración» (T-057, contrato 35): el catálogo de cilindros y los parámetros del cálculo de aire. Se guarda
 * la sección entera (todos los cilindros, los archivados con `active: false`) con la `version` leída:
 * `409 STALE_BREATHING_SETTINGS` si otra persona la cambió antes. Rige para las emergencias nuevas.
 */
@Injectable({ providedIn: 'root' })
export class BreathingSettingsService {
  readonly #api = inject(OperationsApi);

  get(): Observable<BreathingSettings> {
    return this.#api.invoke(findTenantSettings).pipe(map((settings) => settings.breathing));
  }

  save(input: BreathingSettingsInput): Observable<BreathingSettings> {
    return this.#api.invoke(updateTenantBreathingSettings, { body: { ...input, cylinders: input.cylinders.map((cylinder) => ({ ...cylinder })) } });
  }

  /** Los últimos 50, el más nuevo primero. */
  changes(): Observable<BreathingSettingsChange[]> {
    return this.#api.invoke(findTenantBreathingSettingChanges);
  }
}
