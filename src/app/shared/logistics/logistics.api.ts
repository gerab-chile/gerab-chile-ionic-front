import { inject, Injectable } from '@angular/core';
import { firstValueFrom, Observable } from 'rxjs';
import { OperationsApi } from 'src/app/core/api/operations';
import {
  createDonationCenter,
  createIncidentLogisticsEvent,
  createIncidentLogisticsUpload,
  createLogisticsTaskCheckIn,
  createLogisticsTaskCheckOut,
  createLogisticsTaskMember,
  deleteLogisticsTaskMember,
  findAllDonationCenters,
  findAllMyLogisticsTasks,
  findAllVehicleFuelLoads,
  findIncidentLogistics,
  updateDonationCenter,
} from 'src/app/core/api/operations/functions';
import { CreateDonationCenterRequestDto, LogisticsUploadKind, UpdateDonationCenterRequestDto } from 'src/app/core/api/operations/models';
import { withEtag } from 'src/app/core/interceptor';
import { FilesService } from 'src/app/core/services/files';
import { DonationCenter, Logistics, LogisticsEventInput, LogisticsEventResult, LogisticsTask, MyLogisticsTasks, VehicleFuelLoad } from './logistics';

export type DonationCenterInput = Readonly<CreateDonationCenterRequestDto>;
export type DonationCenterUpdate = Readonly<UpdateDonationCenterRequestDto>;
export type QueuedLogisticsEvent = Readonly<{ id: string; occurredAt: string; event: LogisticsEventInput }>;

/**
 * Logística de una emergencia (contrato 54): el panel, su lote (oficial, jefe de logística, tablet de mando y central),
 * los archivos (comprobante y foto), las tareas del voluntario y los centros de acopio del cuerpo.
 */
@Injectable({ providedIn: 'root' })
export class LogisticsApi {
  readonly #api = inject(OperationsApi);
  readonly #files = inject(FilesService);

  get(incidentId: string): Observable<Logistics> {
    return this.#api.invoke(findIncidentLogistics, { id: incidentId }, withEtag());
  }

  /** Reintentar con el mismo id no repite nada (DUPLICATE). */
  events(incidentId: string, events: readonly QueuedLogisticsEvent[]): Observable<readonly LogisticsEventResult[]> {
    return this.#api.invoke(createIncidentLogisticsEvent, {
      id: incidentId,
      body: { events: events.map(({ id, occurredAt, event }) => ({ id, occurredAt, type: event.type, logistics: event.logistics })) },
    });
  }

  /** Sube un comprobante o una foto y devuelve su `fileId` para el evento. */
  async upload(incidentId: string, kind: LogisticsUploadKind, file: Blob): Promise<string> {
    const upload = await firstValueFrom(this.#api.invoke(createIncidentLogisticsUpload, { id: incidentId, body: { kind, contentType: file.type || 'image/jpeg', sizeBytes: file.size } }));
    await this.#files.put(upload.uploadUrl, upload.uploadHeaders, file);
    return upload.fileId;
  }

  /** Las cargas de combustible de un carro, la más nueva primero (hoja de vida, contrato 12). */
  fuelLoads(vehicleId: string, before?: string): Observable<readonly VehicleFuelLoad[]> {
    return this.#api.invoke(findAllVehicleFuelLoads, { id: vehicleId, limit: 30, ...(before ? { before } : {}) });
  }

  myTasks(): Observable<MyLogisticsTasks> {
    return this.#api.invoke(findAllMyLogisticsTasks, {});
  }

  takeTask(incidentId: string, taskId: string): Observable<LogisticsTask> {
    return this.#api.invoke(createLogisticsTaskMember, { id: incidentId, taskId });
  }

  leaveTask(incidentId: string, taskId: string): Observable<void> {
    return this.#api.invoke(deleteLogisticsTaskMember, { id: incidentId, taskId });
  }

  checkIn(incidentId: string, taskId: string): Observable<LogisticsTask> {
    return this.#api.invoke(createLogisticsTaskCheckIn, { id: incidentId, taskId });
  }

  checkOut(incidentId: string, taskId: string): Observable<LogisticsTask> {
    return this.#api.invoke(createLogisticsTaskCheckOut, { id: incidentId, taskId });
  }

  centers(): Observable<readonly DonationCenter[]> {
    return this.#api.invoke(findAllDonationCenters, {});
  }

  createCenter(body: DonationCenterInput): Observable<DonationCenter> {
    return this.#api.invoke(createDonationCenter, { body: { ...body } });
  }

  updateCenter(id: string, body: DonationCenterUpdate): Observable<DonationCenter> {
    return this.#api.invoke(updateDonationCenter, { id, body: { ...body } });
  }
}
