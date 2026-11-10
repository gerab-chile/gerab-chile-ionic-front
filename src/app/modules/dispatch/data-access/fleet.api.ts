import { HttpClient, HttpParams, HttpResponse } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { OperationsApi } from 'src/app/core/api/operations';
import {
  createMaintenanceOrder,
  createMaintenanceOrderStatusChange,
  createVehicleDocument,
  deleteVehicleDocument,
  exportVehicleHistory,
  findAllMaintenanceOrders,
  findAllVehicleHistoryLogs,
  findFleet,
  findVehicleHistory,
  updateVehicleDocument,
} from 'src/app/core/api/operations/functions';
import { withEtag } from 'src/app/core/interceptor';
import {
  CsvFile,
  Fleet,
  HistoryLogsPage,
  MaintenanceOrder,
  MaintenanceOrderInput,
  MaintenanceOrderResult,
  MaintenanceStatus,
  MaintenanceStatusInput,
  VehicleDocument,
  VehicleDocumentInput,
  VehicleHistory,
} from './fleet.models';

/**
 * Flota, hoja de vida, órdenes de mantención y documentos de los carros (contrato 12). Ver: `fleet:manage`,
 * `reports:see`, `tenant-settings:manage` o `dispatch-center:operate`; escribir: `fleet:manage` con el alcance del cargo
 * (`403 PERMISSION_DENIED { permission, scope }` fuera de él). La flota y la hoja de vida van con ETag.
 */
@Injectable({ providedIn: 'root' })
export class FleetApi {
  readonly #api = inject(OperationsApi);
  readonly #http = inject(HttpClient);

  fleet(): Observable<Fleet> {
    return this.#api.invoke(findFleet, {}, withEtag());
  }

  history(vehicleId: string): Observable<VehicleHistory> {
    return this.#api.invoke(findVehicleHistory, { id: vehicleId }, withEtag());
  }

  logs(vehicleId: string, page = 1, perPage = 20): Observable<HistoryLogsPage> {
    return this.#api.invoke(findAllVehicleHistoryLogs, { id: vehicleId, page, perPage }).pipe(map((result) => ({ data: result.data ?? [], pagination: result.pagination ?? null })));
  }

  /** Sin `status`, el backend devuelve las abiertas. */
  orders(vehicleId: string, status?: MaintenanceStatus[]): Observable<MaintenanceOrder[]> {
    return this.#api.invoke(findAllMaintenanceOrders, { vehicleId, ...(status ? { status } : {}) });
  }

  /** Con `dueKm` o `dueOn` nace programada. Repetir el `id`: 200 con la misma orden. */
  createOrder(vehicleId: string, id: string, input: MaintenanceOrderInput): Observable<MaintenanceOrderResult> {
    return this.#api.invoke(createMaintenanceOrder, { id: vehicleId, body: { ...input, id } });
  }

  /** 409 MAINTENANCE_ORDER_CLOSED o INVALID_STATUS_TRANSITION { from, to }. Repetir el estado actual: 200. */
  changeOrderStatus(orderId: string, input: MaintenanceStatusInput): Observable<MaintenanceOrderResult> {
    return this.#api.invoke(createMaintenanceOrderStatusChange, { id: orderId, body: input });
  }

  createDocument(vehicleId: string, id: string, input: VehicleDocumentInput): Observable<VehicleDocument> {
    return this.#api.invoke(createVehicleDocument, { id: vehicleId, body: { ...input, id } });
  }

  updateDocument(documentId: string, input: VehicleDocumentInput): Observable<VehicleDocument> {
    return this.#api.invoke(updateVehicleDocument, { id: documentId, body: input });
  }

  /** Lo oculta (204): el historial queda. */
  deleteDocument(documentId: string): Observable<void> {
    return this.#api.invoke(deleteVehicleDocument, { id: documentId });
  }

  /** La hoja de vida en CSV (por defecto, los últimos 12 meses). 422 EXPORT_TOO_LARGE { rows, limit }. */
  exportHistory(vehicleId: string, code: string): Observable<CsvFile> {
    return this.downloadCsv(exportVehicleHistory.PATH.replace('{id}', encodeURIComponent(vehicleId)), new HttpParams(), `hoja-de-vida-${code}.csv`);
  }

  /**
   * Como archivo (`blob`) y no como texto: leer el CSV como texto le quita el BOM y Excel pierde las tildes. Toma el
   * nombre del `Content-Disposition` si viene.
   */
  downloadCsv(path: string, params: HttpParams, fallbackName: string): Observable<CsvFile> {
    return this.#http
      .get(`${this.#api.rootUrl}${path}`, { params, responseType: 'blob', observe: 'response', headers: { Accept: 'text/csv' } })
      .pipe(map((response: HttpResponse<Blob>) => ({ blob: response.body ?? new Blob(), filename: filenameOf(response.headers.get('Content-Disposition')) ?? fallbackName })));
  }
}

function filenameOf(disposition: string | null): string | null {
  return disposition?.match(/filename\*?=(?:UTF-8'')?"?([^";]+)"?/i)?.[1] ?? null;
}

/** Descarga un archivo en el navegador. */
export function saveFile(file: CsvFile) {
  const url = URL.createObjectURL(file.blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
