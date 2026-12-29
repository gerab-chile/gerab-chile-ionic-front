import {
  CommunityAlertDestinationChannel,
  CommunityAlertDestinationResponseDto,
  CommunityAlertEndReason,
  CommunityAlertKind,
  CommunityAlertResponseDto,
  CommunityAlertSettingsChangeResponseDto,
  CommunityAlertSettingsResponseDto,
  CommunityAlertStatus,
  PublicCommunityAlertResponseDto,
  TacticalMarkKind,
} from 'src/app/core/api/operations/models';
import type { MapPoint } from 'src/ui';
import { fromGeoJson, geometryAnchor, TacticalGeometry, TacticalMark } from 'src/app/shared/tactical-map/tactical-map';

export type { CommunityAlertDestinationChannel, CommunityAlertEndReason, CommunityAlertKind, CommunityAlertStatus };
export type CommunityAlert = Readonly<CommunityAlertResponseDto>;
export type PublicCommunityAlert = Readonly<PublicCommunityAlertResponseDto>;
export type CommunityAlertSettings = Readonly<CommunityAlertSettingsResponseDto>;
export type CommunityAlertSettingsChange = Readonly<CommunityAlertSettingsChangeResponseDto>;
export type CommunityAlertDestination = Readonly<CommunityAlertDestinationResponseDto>;

/** Contrato 72: los largos que valida el backend. */
export const COMMUNITY_ALERT_LIMITS = { zoneLabel: 60, instruction: 160, detail: 280, steps: 5, step: 100, meetingLabel: 60, endMessage: 160, destinations: 30, destinationName: 80 } as const;

/** Las zonas sobre las que se publica: un polígono vivo de estos tipos. */
export const ALERTABLE_KINDS: readonly TacticalMarkKind[] = ['EVACUATION_ZONE', 'HAZARD', 'AREA'];
/** Las marcas que sirven de punto de encuentro. */
export const MEETING_POINT_KINDS: readonly TacticalMarkKind[] = ['MEETING_POINT', 'SAFETY_ZONE'];

type KindInfo = Readonly<{ title: string; icon: string; description: string }>;

export const COMMUNITY_ALERT_KINDS: Record<CommunityAlertKind, KindInfo> = {
  SHELTER: { title: 'Quédese adentro', icon: 'house', description: 'Confinamiento: que no salgan.' },
  EVACUATE: { title: 'Evacúe ahora', icon: 'footprints', description: 'Que salgan hacia el punto de encuentro.' },
};

/** Los textos que se proponen; quien publica los cambia antes de enviar. */
export const SUGGESTED_TEXTS: Record<CommunityAlertKind, Readonly<{ instruction: string; detail: string; steps: readonly string[] }>> = {
  SHELTER: {
    instruction: 'Si está en la zona marcada, quédese dentro de su casa.',
    detail: 'Cierre puertas y ventanas, apague el aire acondicionado y no salga hasta un nuevo aviso.',
    steps: ['Cierre puertas y ventanas.', 'Apague ventiladores y calefacción.', 'Espere el próximo aviso en esta página.'],
  },
  EVACUATE: {
    instruction: 'La zona marcada debe salir hacia el punto de encuentro.',
    detail: 'Salga a pie hacia el punto de encuentro. No vuelva por sus cosas.',
    steps: ['Salga ahora, sin volver por sus cosas.', 'Camine hacia el punto de encuentro.', 'Avise a sus vecinos mayores.'],
  },
};

/** El mensaje de cierre por defecto (el mismo que pone el backend si no se escribe otro). */
export const DEFAULT_END_MESSAGE: Record<CommunityAlertKind, string> = { SHELTER: 'Ya puede salir de su casa.', EVACUATE: 'Ya puede volver a su casa.' };

export const DESTINATION_CHANNEL_LABELS: Record<CommunityAlertDestinationChannel, string> = { WHATSAPP: 'WhatsApp', EMAIL: 'Correo' };

/** Una zona del mapa táctico que sirve para avisar: polígono vivo de un tipo permitido. */
export function isAlertableZone(mark: Pick<TacticalMark, 'kind' | 'geometry'>): boolean {
  return ALERTABLE_KINDS.includes(mark.kind) && (mark.geometry as { type?: string } | null)?.type === 'Polygon';
}

/** La evacuación sugiere evacuar; un riesgo o un área, quedarse adentro. */
export function suggestedKind(markKind: TacticalMarkKind | null | undefined): CommunityAlertKind {
  return markKind === 'EVACUATION_ZONE' ? 'EVACUATE' : 'SHELTER';
}

/**
 * El nombre público de la zona que se propone: el lugar de la zona de evacuación («Villa Los Robles»). Las otras marcas
 * pueden llevar texto interno («cilindros de gas»), así que se deja vacío para que lo escriba quien publica.
 */
export function suggestedZoneLabel(mark: Pick<TacticalMark, 'kind'> & Partial<Pick<TacticalMark, 'evacuation'>>): string {
  return mark.kind === 'EVACUATION_ZONE' ? (mark.evacuation?.placeName ?? '').slice(0, COMMUNITY_ALERT_LIMITS.zoneLabel) : '';
}

/** Cómo se nombra una zona en la lista para elegirla (es interno: lo ve quien publica). */
export function zoneOptionLabel(mark: TacticalMark): string {
  const kind = mark.kind === 'EVACUATION_ZONE' ? 'Zona por evacuar' : mark.kind === 'HAZARD' ? 'Riesgo' : 'Zona';
  const name = mark.kind === 'EVACUATION_ZONE' ? mark.evacuation?.placeName : mark.label;
  return name ? `${kind} · ${name}` : kind;
}

export type MeetingCandidate = Readonly<{ id: string; label: string; point: MapPoint }>;

/** Las marcas vivas que sirven de punto de encuentro, con su punto (el centro de un polígono). */
export function meetingCandidates(marks: readonly TacticalMark[]): MeetingCandidate[] {
  return marks
    .filter((mark) => MEETING_POINT_KINDS.includes(mark.kind))
    .map((mark) => {
      const name = mark.meetingPoint?.placeName ?? mark.label ?? '';
      const prefix = mark.kind === 'MEETING_POINT' ? 'Punto de encuentro' : 'Zona segura';
      return { id: mark.id, label: name ? `${prefix} · ${name}` : prefix, point: geometryAnchor(fromGeoJson(mark.geometry)) };
    });
}

/** El nombre corto que se propone para un punto de encuentro tomado de una marca. */
export function meetingLabelOf(mark: TacticalMark | undefined): string {
  return (mark?.meetingPoint?.placeName ?? mark?.label ?? '').slice(0, COMMUNITY_ALERT_LIMITS.meetingLabel);
}

export function alertClock(iso: string | null | undefined): string {
  if (!iso) return '';
  return new Date(iso).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', hour12: false });
}

/** «Abierto 230 veces · 41 en los últimos 10 min» o «Sin abrir todavía». Cuenta aperturas, no personas. */
export function alertViewsText(alert: Pick<CommunityAlert, 'views' | 'viewsLast10m'>): string {
  if (!alert.views) return 'Sin abrir todavía';
  const total = alert.views === 1 ? 'Abierto 1 vez' : `Abierto ${alert.views} veces`;
  return alert.viewsLast10m ? `${total} · ${alert.viewsLast10m} en los últimos 10 min` : total;
}

/** «Publicado 14:42 · actualizado 14:58» o «Terminó 16:10». */
export function alertTimesText(alert: Pick<CommunityAlert, 'status' | 'publishedAt' | 'updatedAt' | 'endedAt' | 'endReason'>): string {
  if (alert.status === 'ENDED') return `Terminó ${alertClock(alert.endedAt)}${alert.endReason === 'INCIDENT_CLOSED' ? ' con el cierre operativo' : ''}`;
  const published = `Publicado ${alertClock(alert.publishedAt)}`;
  return alert.updatedAt && alert.updatedAt !== alert.publishedAt ? `${published} · actualizado ${alertClock(alert.updatedAt)}` : published;
}

/** El enlace de WhatsApp con el texto listo (`+56912345678` → `56912345678`). */
export function whatsappUrl(address: string, text: string): string {
  return `https://wa.me/${address.replace(/\D/g, '')}?text=${encodeURIComponent(text)}`;
}

export function mailtoUrl(address: string, subject: string, text: string): string {
  return `mailto:${address}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}`;
}

/** El correo o mensaje con el pedido para SENAPRED: GERAB no dispara la alerta oficial, la central lo envía. */
export function senapredRequestText(alert: CommunityAlert, now = new Date()): string {
  const lines = [
    'Pedido de alerta a la población',
    `${alert.isDrill ? 'SIMULACRO · ' : ''}${COMMUNITY_ALERT_KINDS[alert.kind].title}`,
    `Zona: ${alert.zoneLabel}`,
    `Instrucción: ${alert.instruction}`,
  ];
  if (alert.detail) lines.push(`Detalle: ${alert.detail}`);
  if (alert.meetingPoint) lines.push(`Punto de encuentro: ${alert.meetingPoint.label} (${alert.meetingPoint.location.lat.toFixed(5)}, ${alert.meetingPoint.location.lng.toFixed(5)})`);
  lines.push(`Publicado: ${alertClock(alert.publishedAt)} · pedido: ${alertClock(now.toISOString())}`);
  if (alert.url) lines.push(`Aviso público: ${alert.url}`);
  lines.push('Se adjunta la zona en GeoJSON.');
  return lines.join('\n');
}

/** La zona como GeoJSON para adjuntar al pedido (una `Feature` con lo público del aviso). */
export function zoneGeoJson(alert: CommunityAlert, geometry: unknown): string {
  const feature = {
    type: 'Feature',
    properties: { zona: alert.zoneLabel, tipo: COMMUNITY_ALERT_KINDS[alert.kind].title, instruccion: alert.instruction, publicado: alert.publishedAt, simulacro: alert.isDrill },
    geometry,
  };
  return JSON.stringify({ type: 'FeatureCollection', features: [feature] }, null, 2);
}

/** ¿El punto está dentro del anillo? (rayo hacia el este; el anillo puede venir cerrado o abierto). */
export function pointInRing(point: MapPoint, ring: readonly MapPoint[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i];
    const b = ring[j];
    if (a.lat > point.lat !== b.lat > point.lat && point.lng < ((b.lng - a.lng) * (point.lat - a.lat)) / (b.lat - a.lat) + a.lng) inside = !inside;
  }
  return inside;
}

/** El anillo exterior de un GeoJSON Polygon, en puntos del mapa. */
export function zoneRing(geometry: unknown): readonly MapPoint[] {
  const parsed: TacticalGeometry | null = (() => {
    try {
      return fromGeoJson(geometry as TacticalMark['geometry']);
    } catch {
      return null;
    }
  })();
  if (!parsed) return [];
  if (parsed.type === 'Polygon') return parsed.ring;
  if (parsed.type === 'MultiPolygon') return parsed.rings[0] ?? [];
  return [];
}

/** Los errores del contrato 72 en palabras. */
export function communityAlertErrorText(code: string | null, status: number, details: Record<string, unknown> = {}): string {
  switch (code) {
    case 'ZONE_NOT_POLYGON':
      switch (details['reason']) {
        case 'REMOVED':
        case 'NOT_FOUND':
          return 'Esa zona ya no está en el mapa. Elige otra.';
        default:
          return 'Solo se avisa sobre una zona dibujada como área: zona de evacuación, riesgo o zona.';
      }
    case 'MEETING_POINT_INVALID':
      switch (details['reason']) {
        case 'OUT_OF_RANGE':
          return 'El punto de encuentro está demasiado lejos de la emergencia.';
        case 'REMOVED':
        case 'NOT_FOUND':
          return 'Ese punto de encuentro ya no está en el mapa. Elige otro.';
        default:
          return 'Ese lugar no sirve de punto de encuentro. Elige un punto de encuentro o una zona segura.';
      }
    case 'ZONE_ALREADY_ALERTED':
      return 'Esa zona ya tiene un aviso vigente. Cámbialo en la lista de abajo.';
    case 'TOO_MANY_ALERTS':
      return `Ya hay ${typeof details['max'] === 'number' ? details['max'] : 5} avisos vigentes. Termina alguno para publicar otro.`;
    case 'STALE_COMMUNITY_ALERT':
      return 'Otra persona cambió este aviso recién. Cargamos lo vigente: revisa y vuelve a guardar.';
    case 'COMMUNITY_ALERT_ENDED':
      return 'Este aviso ya terminó.';
    case 'INCIDENT_CLOSED':
      return 'La emergencia ya está cerrada.';
    case 'ID_CONFLICT':
      return 'Se cruzó con otro envío. Intenta de nuevo.';
    case 'NOT_COMMANDER':
      return 'Solo la central o quien tiene el mando (7-0) puede avisar a la comunidad.';
    case 'PERMISSION_DENIED':
    case 'FORBIDDEN':
      return 'No tienes permiso para avisar a la comunidad.';
  }
  if (status === 403) return 'No tienes permiso para avisar a la comunidad.';
  if (status === 404) return 'Esta emergencia no existe o es de otro cuerpo.';
  if (status === 400) return 'Revisa los textos: falta la instrucción o alguno es muy largo.';
  if (status === 0 || status === -1) return 'No hay conexión. Intenta de nuevo cuando vuelva la señal.';
  return 'No pudimos guardar el aviso. Intenta de nuevo.';
}
