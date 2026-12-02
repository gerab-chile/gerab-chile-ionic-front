import { HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom, map, Observable } from 'rxjs';
import { OperationsApi } from 'src/app/core/api/operations';
import {
  createEquipmentInspections,
  createEquipmentIntake,
  createEquipmentItem,
  createEquipmentPhotoUpload,
  createEquipmentReceiptSignature,
  createEquipmentRepair,
  createEquipmentRepairReturn,
  createEquipmentReportResolution,
  createEquipmentRetirement,
  createEquipmentSizeSet,
  createEquipmentSizeSetArchive,
  createEquipmentSizeSetRestore,
  createEquipmentTransfer,
  createEquipmentUnitInspection,
  createFirefighterEquipmentDelivery,
  createMyEquipmentReport,
  exportCompanyEquipment,
  exportCompanyEquipmentStock,
  findAllEquipmentItems,
  findAllEquipmentSizeSets,
  findAllEquipmentUnits,
  findCompanyEquipment,
  findCompanyEquipmentInspections,
  findCompanyEquipmentReports,
  findCompanyEquipmentStock,
  findEquipmentReceipt,
  findEquipmentSettings,
  findEquipmentUnit,
  findFirefighterEquipment,
  findFirefighterEquipmentMovements,
  findMyEquipment,
  updateEquipmentItem,
  updateEquipmentSettings,
  updateEquipmentSizeSet,
  updateEquipmentUnit,
  updateFirefighterEquipmentSizes,
  updateMyEquipmentSizes,
} from 'src/app/core/api/operations/functions';
import {
  CreateEquipmentDeliveryRequestDto,
  CreateEquipmentInspectionRequestDto,
  CreateEquipmentIntakeRequestDto,
  CreateEquipmentItemRequestDto,
  CreateEquipmentRepairRequestDto,
  CreateEquipmentRepairReturnRequestDto,
  CreateEquipmentReportRequestDto,
  CreateEquipmentRetirementRequestDto,
  CreateEquipmentTransferRequestDto,
  EquipmentBatchInspectionItemRequestDto,
  EquipmentBatchInspectionResponseDto,
  EquipmentOperationResponseDto,
  EquipmentPhotoContentType,
  EquipmentReportStatus,
  EquipmentSizeRequestDto,
  EquipmentStatus,
  UpdateEquipmentItemRequestDto,
  UpdateEquipmentSettingsRequestDto,
  UpdateEquipmentUnitRequestDto,
} from 'src/app/core/api/operations/models';
import { withEtag } from 'src/app/core/interceptor';
import { FilesService } from 'src/app/core/services/files';
import { FleetApi } from 'src/app/modules/dispatch/data-access/fleet.api';
import { CsvFile } from 'src/app/modules/dispatch/data-access/fleet.models';
import {
  CatalogItem,
  CompanyEquipment,
  EquipmentMovement,
  EquipmentReport,
  EquipmentSettings,
  EquipmentUnit,
  EquipmentUnitDetail,
  PersonEquipment,
  Receipt,
  SizeSet,
  StockPlace,
} from './equipment';

type WithoutId<T> = Omit<T, 'id'>;

/** Inventario y prendas de cargo (contrato 50). Cada alta lleva un id del equipo para reintentar sin duplicar. */
@Injectable({ providedIn: 'root' })
export class EquipmentInventoryApi {
  readonly #api = inject(OperationsApi);
  readonly #files = inject(FilesService);
  readonly #fleet = inject(FleetApi);

  // ---------- Voluntario ----------
  mine(): Observable<PersonEquipment> {
    return this.#api.invoke(findMyEquipment, undefined, withEtag());
  }

  saveMySizes(sizes: readonly EquipmentSizeRequestDto[]): Observable<PersonEquipment> {
    return this.#api.invoke(updateMyEquipmentSizes, { body: { sizes: [...sizes] } });
  }

  report(body: WithoutId<CreateEquipmentReportRequestDto>): Observable<EquipmentReport> {
    return this.#api.invoke(createMyEquipmentReport, { body: { id: crypto.randomUUID(), ...body } }).pipe(map((r) => r.report));
  }

  /** Sube la foto (reporte o inspección) y devuelve su `fileId`. */
  async upload(file: File): Promise<string> {
    const upload = await firstValueFrom(this.#api.invoke(createEquipmentPhotoUpload, { body: { contentType: file.type as EquipmentPhotoContentType, sizeBytes: file.size, name: file.name } }));
    await this.#files.put(upload.uploadUrl, upload.uploadHeaders, file);
    return upload.fileId;
  }

  photoUrl(photo: { fileId: string; url: string | null; urlExpiresAt: string | null } | null): Promise<string | null> {
    return photo ? this.#files.freshUrl(photo.url, photo.urlExpiresAt, photo.fileId) : Promise.resolve(null);
  }

  /** El voluntario firma su acta, en su celular o en el del oficial. */
  sign(receiptId: string, pin: string): Observable<Receipt> {
    return this.#api.invoke(createEquipmentReceiptSignature, { id: receiptId, body: { pin } });
  }

  receipt(id: string): Observable<Receipt> {
    return this.#api.invoke(findEquipmentReceipt, { id });
  }

  sizeSets(): Observable<SizeSet[]> {
    return this.#api.invoke(findAllEquipmentSizeSets, undefined);
  }

  // ---------- Compañía (equipment:manage) ----------
  ofFirefighter(id: string): Observable<PersonEquipment> {
    return this.#api.invoke(findFirefighterEquipment, { id }, withEtag());
  }

  saveSizesFor(id: string, sizes: readonly EquipmentSizeRequestDto[]): Observable<PersonEquipment> {
    return this.#api.invoke(updateFirefighterEquipmentSizes, { id, body: { sizes: [...sizes] } });
  }

  movementsOf(id: string): Observable<EquipmentMovement[]> {
    return this.#api.invoke(findFirefighterEquipmentMovements, { id });
  }

  /** Entregar, devolver o cambiar: todo o nada. Con `pin`, el acta queda firmada. El `id` se repite al reintentar. */
  deliver(firefighterId: string, body: WithoutId<CreateEquipmentDeliveryRequestDto> & { id?: string }): Observable<Receipt> {
    return this.#api.invoke(createFirefighterEquipmentDelivery, { id: firefighterId, body: { id: crypto.randomUUID(), ...body } }).pipe(map((r) => r.receipt));
  }

  company(companyId: string, options: Readonly<{ onlyAlerts?: boolean; retired?: boolean; itemIds?: readonly string[] }> = {}): Observable<CompanyEquipment> {
    return this.#api.invoke(
      findCompanyEquipment,
      { id: companyId, ...(options.onlyAlerts ? { onlyAlerts: true } : {}), ...(options.retired ? { retired: true } : {}), ...(options.itemIds?.length ? { itemIds: [...options.itemIds] } : {}) },
      withEtag(),
    );
  }

  /** Como archivo: leerlo como texto le quita el BOM y Excel pierde las tildes. */
  exportCompany(companyId: string, options: Readonly<{ onlyAlerts?: boolean; retired?: boolean }>, fallbackName: string): Observable<CsvFile> {
    let params = new HttpParams();
    if (options.onlyAlerts) params = params.set('onlyAlerts', 'true');
    if (options.retired) params = params.set('retired', 'true');
    return this.#fleet.downloadCsv(exportCompanyEquipment.PATH.replace('{id}', encodeURIComponent(companyId)), params, fallbackName);
  }

  stock(companyId: string): Observable<StockPlace[]> {
    return this.#api.invoke(findCompanyEquipmentStock, { id: companyId }, withEtag());
  }

  exportStock(companyId: string, fallbackName: string): Observable<CsvFile> {
    return this.#fleet.downloadCsv(exportCompanyEquipmentStock.PATH.replace('{id}', encodeURIComponent(companyId)), new HttpParams(), fallbackName);
  }

  inspections(companyId: string, month: string): Observable<EquipmentUnit[]> {
    return this.#api.invoke(findCompanyEquipmentInspections, { id: companyId, month });
  }

  reports(companyId: string, status: EquipmentReportStatus): Observable<EquipmentReport[]> {
    return this.#api.invoke(findCompanyEquipmentReports, { id: companyId, status });
  }

  resolve(reportId: string, resolution: EquipmentReport['resolution'] & string, note: string | null): Observable<EquipmentReport> {
    return this.#api.invoke(createEquipmentReportResolution, { id: reportId, body: { resolution, ...(note ? { note } : {}) } });
  }

  units(filter: Readonly<{ stationId?: string; vehicleId?: string; itemId?: string; firefighterId?: string; status?: EquipmentStatus }>): Observable<EquipmentUnit[]> {
    return this.#api.invoke(findAllEquipmentUnits, { ...filter });
  }

  unit(id: string): Observable<EquipmentUnitDetail> {
    return this.#api.invoke(findEquipmentUnit, { id });
  }

  updateUnit(id: string, body: UpdateEquipmentUnitRequestDto): Observable<EquipmentUnit> {
    return this.#api.invoke(updateEquipmentUnit, { id, body });
  }

  inspect(unitId: string, body: WithoutId<CreateEquipmentInspectionRequestDto>): Observable<EquipmentUnit> {
    return this.#api.invoke(createEquipmentUnitInspection, { id: unitId, body: { id: crypto.randomUUID(), ...body } }).pipe(map((r) => r.unit));
  }

  inspectMany(items: readonly WithoutId<EquipmentBatchInspectionItemRequestDto>[]): Observable<EquipmentBatchInspectionResponseDto> {
    return this.#api.invoke(createEquipmentInspections, { body: { items: items.map((item) => ({ id: crypto.randomUUID(), ...item })) } });
  }

  intake(body: WithoutId<CreateEquipmentIntakeRequestDto>): Observable<EquipmentOperationResponseDto> {
    return this.#api.invoke(createEquipmentIntake, { body: { id: crypto.randomUUID(), ...body } });
  }

  transfer(body: WithoutId<CreateEquipmentTransferRequestDto>): Observable<EquipmentOperationResponseDto> {
    return this.#api.invoke(createEquipmentTransfer, { body: { id: crypto.randomUUID(), ...body } });
  }

  repair(body: WithoutId<CreateEquipmentRepairRequestDto>): Observable<EquipmentOperationResponseDto> {
    return this.#api.invoke(createEquipmentRepair, { body: { id: crypto.randomUUID(), ...body } });
  }

  repairReturn(body: WithoutId<CreateEquipmentRepairReturnRequestDto>): Observable<EquipmentOperationResponseDto> {
    return this.#api.invoke(createEquipmentRepairReturn, { body: { id: crypto.randomUUID(), ...body } });
  }

  retire(body: WithoutId<CreateEquipmentRetirementRequestDto>): Observable<EquipmentOperationResponseDto> {
    return this.#api.invoke(createEquipmentRetirement, { body: { id: crypto.randomUUID(), ...body } });
  }

  // ---------- Catálogo, tallas y ajustes (tenant-settings:manage) ----------
  catalog(): Observable<CatalogItem[]> {
    return this.#api.invoke(findAllEquipmentItems);
  }

  createItem(body: CreateEquipmentItemRequestDto): Observable<CatalogItem> {
    return this.#api.invoke(createEquipmentItem, { body });
  }

  updateItem(itemId: string, body: UpdateEquipmentItemRequestDto): Observable<CatalogItem> {
    return this.#api.invoke(updateEquipmentItem, { itemId, body });
  }

  createSizeSet(name: string, sizes: readonly string[]): Observable<SizeSet> {
    return this.#api.invoke(createEquipmentSizeSet, { body: { id: crypto.randomUUID(), name, sizes: [...sizes] } }).pipe(map((r) => r.sizeSet));
  }

  updateSizeSet(id: string, version: number, name: string, sizes: readonly string[]): Observable<SizeSet> {
    return this.#api.invoke(updateEquipmentSizeSet, { id, body: { version, name, sizes: [...sizes] } });
  }

  archiveSizeSet(id: string, archive: boolean): Observable<SizeSet> {
    return this.#api.invoke(archive ? createEquipmentSizeSetArchive : createEquipmentSizeSetRestore, { id });
  }

  settings(): Observable<EquipmentSettings> {
    return this.#api.invoke(findEquipmentSettings, undefined);
  }

  saveSettings(body: UpdateEquipmentSettingsRequestDto): Observable<EquipmentSettings> {
    return this.#api.invoke(updateEquipmentSettings, { body });
  }
}
