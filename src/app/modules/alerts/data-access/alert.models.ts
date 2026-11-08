import { IncidentPriority } from 'src/app/core/api/operations/models';

/*
 * Contrato 08-firefighter-alert (gerab-chile-backend/docs/contracts/08-firefighter-alert.md), tal como lo pidió el
 * front. Está SOLICITADO: cuando el backend lo implemente, estos tipos pasan a ser alias del cliente generado.
 */

export type AlertResponse = 'GOING_TO_STATION' | 'GOING_TO_SCENE' | 'NOT_AVAILABLE';
/** ALERT = alarma (suena, pantalla completa) · PRE_ALERT = preaviso «Posible salida» (sin sonido de alarma). */
export type AlertKind = 'ALERT' | 'PRE_ALERT';
/** 0-9 = ON_DUTY · 0-8 = OFF_DUTY (glosario). */
export type AvailabilityStatus = 'ON_DUTY' | 'OFF_DUTY';

export type GeoPoint = Readonly<{ lat: number; lng: number }>;

export type AlertVehicle = Readonly<{ code: string; companyNumber: number; vehicleStatus: string; statusAt: string }>;

export type MyAlert = Readonly<{
  alertId: string;
  kind: AlertKind;
  sentAt: string;
  /** Con 0-8 vigente: aviso silencioso. */
  silent: boolean;
  allowDirectToScene: boolean;
  incident: Readonly<{
    id: string;
    number: number;
    status: string;
    priority: IncidentPriority;
    type: Readonly<{ code: string; name: string }> | null;
    address: Readonly<{ label: string | null; reference: string | null }>;
    location: GeoPoint | null;
    facts: string[];
    createdAt: string;
  }>;
  company: Readonly<{ id: string; number: number }>;
  station: Readonly<{ id: string; name: string; location: GeoPoint | null }> | null;
  vehicles: AlertVehicle[];
  companyResponders: Readonly<{ goingToStation: number; goingToScene: number }>;
  myResponse: Readonly<{ response: AlertResponse; respondedAt: string }> | null;
}>;

export type Availability = Readonly<{
  status: AvailabilityStatus;
  reason: string | null;
  since: string;
  /** Vence sola: por defecto, el próximo cambio de guardia. */
  until: string;
  /** Hora del cambio de guardia del cuerpo («08:00»). */
  shiftChange: string;
  channel: 'APP' | 'KIOSK' | 'DISPATCH_CENTER';
}>;

export type AvailabilityInput = Readonly<{ id: string; status: AvailabilityStatus; until: string | null; reason: string | null }>;
