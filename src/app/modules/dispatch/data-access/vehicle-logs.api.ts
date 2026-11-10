import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { OperationsApi } from 'src/app/core/api/operations';
import { createDispatchVehicleLogClose, createVehicleLogApproval, createVehicleLogReturn, findAllVehicleLogs, findDispatchVehicleLog } from 'src/app/core/api/operations/functions';
import { CreateDispatchVehicleLogCloseRequestDto, VehicleLogStatus, VehicleLogSummaryResponseDto } from 'src/app/core/api/operations/models';
import { VehicleLog, VehicleLogCloseDraft } from 'src/app/modules/unit/data-access/vehicle-tablet.models';

/** Una salida en la lista de la central: `vehicleLogId` null si el carro salió sin la tablet (todavía no hay bitácora). */
export type VehicleLogSummary = Readonly<VehicleLogSummaryResponseDto>;
export type CentralCloseInput = Readonly<CreateDispatchVehicleLogCloseRequestDto>;
export type { VehicleLog, VehicleLogCloseDraft };

/**
 * Bitácoras de los carros en la central (contrato 10, punto 12): las que faltan cerrar (`OPEN`, carros que ya volvieron)
 * y las que esperan al oficial (`PENDING_VALIDATION`), que la central también puede aprobar o devolver (contrato 11). La central puede cerrar una con el carro en el cuartel (R-0):
 * el mismo borrador de la tablet, sin firma, con quién dio los datos (`reportedBy`).
 */
@Injectable({ providedIn: 'root' })
export class VehicleLogsApi {
  readonly #api = inject(OperationsApi);

  /** Con `incidentId`, solo las de esa emergencia. */
  list(status: VehicleLogStatus, incidentId?: string): Observable<VehicleLogSummary[]> {
    return this.#api.invoke(findAllVehicleLogs, { status, ...(incidentId ? { incidentId } : {}) });
  }

  /** El borrador de cierre, o la bitácora ya cerrada en `vehicleLog`. */
  draft(dispatchId: string): Observable<VehicleLogCloseDraft> {
    return this.#api.invoke(findDispatchVehicleLog, { dispatchId });
  }

  /**
   * Validar (contrato 11): `incidents:close` o `dispatch-center:operate`. 201, o 200 si se repite el id. 409
   * VEHICLE_LOG_NOT_PENDING { status, by, at } si otro oficial llegó antes.
   */
  approve(vehicleLogId: string, input: { id: string; note?: string }): Observable<VehicleLog> {
    return this.#api.invoke(createVehicleLogApproval, { vehicleLogId, body: { ...input, occurredAt: new Date().toISOString() } });
  }

  /** Devolver con observaciones: vuelve a OPEN con `returnedReason` y la tablet la ve por cerrar con el motivo. */
  returnLog(vehicleLogId: string, input: { id: string; reason: string }): Observable<VehicleLog> {
    return this.#api.invoke(createVehicleLogReturn, { vehicleLogId, body: { ...input, occurredAt: new Date().toISOString() } });
  }

  /** 201, o 200 si se repite el id. 409 VEHICLE_NOT_IN_STATION si el carro no volvió; VEHICLE_LOG_ALREADY_CLOSED si ya se cerró. */
  close(dispatchId: string, body: CentralCloseInput): Observable<VehicleLog> {
    return this.#api.invoke(createDispatchVehicleLogClose, { dispatchId, body: { ...body, equipment: body.equipment ? [...body.equipment] : undefined } });
  }
}
