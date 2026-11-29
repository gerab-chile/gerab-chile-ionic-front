import {
  PublicIncidentStatus,
  PublicMilestoneKind,
  PublicShareLinkResponseDto,
  PublicVehicleStatus,
  PublicZoneKind,
  ShareLinkExpiresRule,
  ShareLinkResponseDto,
  ShareLinkStatus,
} from 'src/app/core/api/operations/models';
import type { ChipVariant, MapAreaTone } from 'src/ui';

export type { PublicIncidentStatus, PublicMilestoneKind, PublicVehicleStatus, PublicZoneKind, ShareLinkExpiresRule, ShareLinkStatus };
export type ShareLink = Readonly<ShareLinkResponseDto>;
export type PublicShareLink = Readonly<PublicShareLinkResponseDto>;

/** Contrato 43: hasta 300 caracteres. */
export const SHARE_NOTE_MAX = 300;

/** Las instituciones que se ofrecen con un toque; también se puede escribir otra. */
export const SHARE_AUDIENCES: readonly string[] = ['Carabineros', 'SAMU', 'Municipio', 'SENAPRED', 'CONAF', 'PDI', 'Empresa de gas', 'Empresa eléctrica'];

export const SHARE_EXPIRES_OPTIONS: readonly Readonly<{ value: ShareLinkExpiresRule; label: string }>[] = [
  { value: 'CLOSE_PLUS_2H', label: 'Al cierre + 2 h' },
  { value: '2H', label: '2 horas' },
  { value: '6H', label: '6 horas' },
  { value: '12H', label: '12 horas' },
];

export const SHARE_STATUS_LABELS: Record<ShareLinkStatus, string> = { ACTIVE: 'Activo', EXPIRED: 'Vencido', REVOKED: 'Revocado' };
export const SHARE_STATUS_TONE: Record<ShareLinkStatus, ChipVariant> = { ACTIVE: 'success', EXPIRED: 'neutral', REVOKED: 'neutral' };

export const PUBLIC_INCIDENT_STATUS: Record<PublicIncidentStatus, Readonly<{ label: string; icon: string; tone: ChipVariant }>> = {
  IN_PROGRESS: { label: 'En curso', icon: 'flame', tone: 'critical' },
  CONTROLLED: { label: 'Controlado', icon: 'shield-check', tone: 'warning' },
  CLOSED: { label: 'Cerrado', icon: 'circle-check', tone: 'success' },
};

export const PUBLIC_VEHICLE_STATUS: Record<PublicVehicleStatus, string> = {
  ALERTED: 'Alertado',
  EN_ROUTE: 'En camino',
  ON_SCENE: 'En el lugar',
  LEAVING_SCENE: 'Volviendo',
};

export const PUBLIC_MILESTONE_LABELS: Record<PublicMilestoneKind, string> = {
  ALARM: 'Alarma',
  DISPATCHED: 'Despacho',
  FIRST_ARRIVAL: 'Llegada del primer carro',
  CONTROLLED: 'Controlado',
  REKINDLED: 'Se reactivó',
  OPERATIONALLY_CLOSED: 'Cierre operativo',
  ADDRESS_CHANGED: 'Cambió la dirección',
};

/** Cómo se dibuja cada zona: el tipo nunca se lee solo por el color (rayado o punteado, y su texto). */
export const PUBLIC_ZONE_STYLE: Record<PublicZoneKind, Readonly<{ tone: MapAreaTone; dashed?: boolean; hatch?: boolean }>> = {
  EXCLUSION_AREA: { tone: 'warning', dashed: true, hatch: true },
  ROAD_BLOCK: { tone: 'accent' },
  HAZARD: { tone: 'warning', hatch: true },
  STAGING: { tone: 'inactive', hatch: true },
  ACCESS: { tone: 'info', dashed: true },
};

export function shareClock(iso: string | null | undefined): string {
  if (!iso) return '';
  return new Date(iso).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', hour12: false });
}

/** «Vence 03:40», «Vence 2 h después del cierre», «Venció 03:40» o «Revocado». */
export function shareExpiryText(link: Pick<ShareLink, 'status' | 'expiresAt' | 'expiresRule'>): string {
  if (link.status === 'REVOKED') return 'Revocado';
  if (!link.expiresAt) return link.expiresRule === 'CLOSE_PLUS_2H' ? 'Vence 2 h después del cierre' : '';
  return `${link.status === 'EXPIRED' ? 'Venció' : 'Vence'} ${shareClock(link.expiresAt)}`;
}

/** «Visto 4 veces · última 01:52» o «Sin abrir todavía». */
export function shareViewsText(link: Pick<ShareLink, 'views' | 'lastViewedAt'>): string {
  if (!link.views) return 'Sin abrir todavía';
  const times = link.views === 1 ? 'Visto 1 vez' : `Visto ${link.views} veces`;
  return link.lastViewedAt ? `${times} · última ${shareClock(link.lastViewedAt)}` : times;
}

/** Los errores del contrato 43 en palabras. */
export function shareLinkErrorText(code: string | null, status: number, details: Record<string, unknown> = {}): string {
  switch (code) {
    case 'DRILL_NOT_SHAREABLE':
      return 'En un simulacro no se comparte con instituciones.';
    case 'INCIDENT_CLOSED':
      return 'La emergencia ya está cerrada.';
    case 'TOO_MANY_LINKS':
      return `Ya hay ${typeof details['max'] === 'number' ? details['max'] : 'muchos'} enlaces activos. Revoca alguno.`;
    case 'SHARE_LINK_NOT_ACTIVE':
      return 'Ese enlace ya venció o se revocó.';
    case 'NOT_COMMANDER':
      return 'Solo la central o quien tiene el mando (7-0) puede compartir esta emergencia.';
    case 'PERMISSION_DENIED':
    case 'FORBIDDEN':
      return 'No tienes permiso para compartir esta emergencia.';
  }
  if (status === 403) return 'No tienes permiso para compartir esta emergencia.';
  if (status === 404) return 'Esta emergencia no existe o es de otro cuerpo.';
  if (status === 400) return 'Revisa los datos: falta la institución o la nota es muy larga.';
  if (status === 0 || status === -1) return 'No hay conexión. Intenta de nuevo cuando vuelva la señal.';
  return 'No pudimos guardar el enlace. Intenta de nuevo.';
}
