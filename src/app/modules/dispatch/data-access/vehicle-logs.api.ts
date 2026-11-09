import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { OperationsApi } from 'src/app/core/api/operations';
import { createDispatchVehicleLogClose, findAllVehicleLogs, findDispatchVehicleLog } from 'src/app/core/api/operations/functions';
import { CreateDispatchVehicleLogCloseRequestDto, VehicleLogStatus, VehicleLogSummaryResponseDto } from 'src/app/core/api/operations/models';
import { VehicleLog, VehicleLogCloseDraft } from 'src/app/modules/unit/data-access/vehicle-tablet.models';

/** Una salida en la lista de la central: `vehicleLogId` null si el carro salió sin la tablet (todavía no hay bitácora). */
export type VehicleLogSummary = Readonly<VehicleLogSummaryResponseDto>;
export type CentralCloseInput = Readonly<CreateDispatchVehicleLogCloseRequestDto>;
export type { VehicleLog, VehicleLogCloseDraft };

/**
 * Bitácoras de los carros en la central (contrato 10, punto 12): las que faltan cerrar (`OPEN`, carros que ya volvieron)
 * y las que esperan al oficial (`PENDING_VALIDATION`). La central puede cerrar una con el carro en el cuartel (R-0):
 * el mismo borrador de la tablet, sin firma, con quién dio los datos (`reportedBy`).
 */
@Injectable({ providedIn: 'root' })
export class VehicleLogsApi {
  readonly #api = inject(OperationsApi);

  list(status: VehicleLogStatus): Observable<VehicleLogSummary[]> {
    return this.#api.invoke(findAllVehicleLogs, { status });
  }

  /** El borrador de cierre, o la bitácora ya cerrada en `vehicleLog`. */
  draft(dispatchId: string): Observable<VehicleLogCloseDraft> {
    return this.#api.invoke(findDispatchVehicleLog, { dispatchId });
  }

  /** 201, o 200 si se repite el id. 409 VEHICLE_NOT_IN_STATION si el carro no volvió; VEHICLE_LOG_ALREADY_CLOSED si ya se cerró. */
  close(dispatchId: string, body: CentralCloseInput): Observable<VehicleLog> {
    return this.#api.invoke(createDispatchVehicleLogClose, { dispatchId, body: { ...body, equipment: body.equipment ? [...body.equipment] : undefined } });
  }
}
