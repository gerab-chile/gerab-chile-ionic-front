import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { OperationsApi } from 'src/app/core/api/operations';
import { createEquipmentItem, findAllEquipmentItems, findAllVehicles, findVehicleEquipment, updateEquipmentItem, updateVehicleEquipment } from 'src/app/core/api/operations/functions';
import { CreateEquipmentItemRequestDto, EquipmentItemResponseDto, UpdateEquipmentItemRequestDto, VehicleListItemResponseDto } from 'src/app/core/api/operations/models';
import { VehicleEquipmentItem } from 'src/app/modules/unit/data-access/vehicle-tablet.models';

/** Un elemento del catálogo del cuerpo (botella de oxígeno, cilindro ERA, manguera 50 mm…). */
export type EquipmentItem = Readonly<EquipmentItemResponseDto>;
export type EquipmentItemInput = Readonly<CreateEquipmentItemRequestDto>;
export type EquipmentItemChange = Readonly<UpdateEquipmentItemRequestDto>;
export type FleetVehicleRow = Readonly<VehicleListItemResponseDto>;
export type { VehicleEquipmentItem };

/**
 * Material de los carros (contrato 10, decisiones 2 y 5): el catálogo del cuerpo y lo que lleva cada carro. El catálogo y
 * lo asignado los maneja quien configura el cuerpo (`tenant-settings:manage`); la central puede ver lo que lleva cada
 * carro. Cambiar lo asignado reemplaza la lista del carro: lo que no va deja de llevarse, y cada cambio queda en la
 * historia como ajuste.
 */
@Injectable({ providedIn: 'root' })
export class EquipmentApi {
  readonly #api = inject(OperationsApi);

  /** Todo el catálogo, también lo archivado. */
  items(): Observable<EquipmentItem[]> {
    return this.#api.invoke(findAllEquipmentItems);
  }

  /** 409 DUPLICATE_VALUE si ya hay uno con ese nombre. */
  createItem(body: EquipmentItemInput): Observable<EquipmentItem> {
    return this.#api.invoke(createEquipmentItem, { body });
  }

  /** `archived: true` lo saca del catálogo (no se puede asignar a un carro); `false` lo devuelve. */
  updateItem(itemId: string, body: EquipmentItemChange): Observable<EquipmentItem> {
    return this.#api.invoke(updateEquipmentItem, { itemId, body });
  }

  vehicles(): Observable<FleetVehicleRow[]> {
    return this.#api.invoke(findAllVehicles);
  }

  /** Los de reporte rápido primero, con lo no disponible por motivo. */
  vehicleEquipment(vehicleId: string): Observable<VehicleEquipmentItem[]> {
    return this.#api.invoke(findVehicleEquipment, { vehicleId });
  }

  /** Reemplaza lo que lleva el carro. 404 EQUIPMENT_ITEM_NOT_FOUND si un elemento está archivado o no es del cuerpo. */
  setVehicleEquipment(vehicleId: string, items: readonly Readonly<{ itemId: string; quantity: number }>[]): Observable<VehicleEquipmentItem[]> {
    return this.#api.invoke(updateVehicleEquipment, { vehicleId, body: { items: [...items] } });
  }
}
