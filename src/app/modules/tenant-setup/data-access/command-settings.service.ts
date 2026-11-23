import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { OperationsApi } from 'src/app/core/api/operations';
import { findTenantCommandSettingChanges, findTenantSettings, updateTenantCommandSettings } from 'src/app/core/api/operations/functions';
import { CommandSettingsChangeResponseDto, CommandSettingsResponseDto, UpdateCommandSettingsRequestDto } from 'src/app/core/api/operations/models';

export type CommandSettings = Readonly<CommandSettingsResponseDto>;
export type CommandSettingsInput = Readonly<UpdateCommandSettingsRequestDto>;
export type CommandSettingsChange = Readonly<CommandSettingsChangeResponseDto>;

/**
 * «Mando en la emergencia» (T-130, contrato 33): nivel de SCI, equipo del comandante de incidente y carros de
 * comandancia. Se guarda la sección entera con la `version` leída: `409 STALE_COMMAND_SETTINGS` si otra persona la
 * cambió antes. Rige para las emergencias nuevas.
 */
@Injectable({ providedIn: 'root' })
export class CommandSettingsService {
  readonly #api = inject(OperationsApi);

  get(): Observable<CommandSettings> {
    return this.#api.invoke(findTenantSettings).pipe(map((settings) => settings.command));
  }

  save(input: CommandSettingsInput): Observable<CommandSettings> {
    return this.#api.invoke(updateTenantCommandSettings, { body: { ...input, commandVehicleIds: [...input.commandVehicleIds], commanderDevices: [...input.commanderDevices] } });
  }

  /** Los últimos 50, el más nuevo primero. */
  changes(): Observable<CommandSettingsChange[]> {
    return this.#api.invoke(findTenantCommandSettingChanges);
  }
}
