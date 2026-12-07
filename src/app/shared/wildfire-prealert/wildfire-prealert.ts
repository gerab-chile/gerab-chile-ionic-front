import {
  AvailabilityAnswer,
  AvailabilityRequestResponseDto,
  CommuneRiskResponseDto,
  FireRiskCondition,
  FireRiskLevel,
  HotspotAlertEventKind,
  HotspotAlertResponseDto,
  HotspotAlertsResponseDto,
  HotspotConfidence,
  HotspotDismissReason,
  HotspotPushFrom,
  HotspotResponseDto,
  HotspotSource,
  IncidentInterfaceZoneResponseDto,
  InterfaceZoneKind,
  InterfaceZoneResponseDto,
  InterfaceZoneSummaryResponseDto,
  MyAvailabilityRequestResponseDto,
  PrealertFeedStatus,
  PrealertSettingsResponseDto,
  PreventiveGuardResponseDto,
  PreventiveGuardStatus,
  PreventiveGuardTodayResponseDto,
  RiskDayResponseDto,
  RiskResponseDto,
  TacticalInterfaceZoneResponseDto,
} from 'src/app/core/api/operations/models';
import type { ChipVariant, MapAreaTone, MapPoint, MapShape } from 'src/ui';

/** Prealerta forestal (contrato 55): nombres del front sobre los tipos generados. */
export type PrealertSettings = Readonly<PrealertSettingsResponseDto>;
export type Risk = Readonly<RiskResponseDto>;
export type CommuneRisk = Readonly<CommuneRiskResponseDto>;
export type RiskDay = Readonly<RiskDayResponseDto>;
export type PreventiveGuard = Readonly<PreventiveGuardResponseDto>;
export type PreventiveGuardToday = Readonly<PreventiveGuardTodayResponseDto>;
export type AvailabilityRequest = Readonly<AvailabilityRequestResponseDto>;
export type MyAvailabilityRequest = Readonly<MyAvailabilityRequestResponseDto>;
export type HotspotAlerts = Readonly<HotspotAlertsResponseDto>;
export type HotspotAlert = Readonly<HotspotAlertResponseDto>;
export type Hotspot = Readonly<HotspotResponseDto>;
export type InterfaceZone = Readonly<InterfaceZoneResponseDto>;
export type InterfaceZoneSummary = Readonly<InterfaceZoneSummaryResponseDto>;
export type IncidentInterfaceZone = Readonly<IncidentInterfaceZoneResponseDto>;
export type TacticalInterfaceZone = Readonly<TacticalInterfaceZoneResponseDto>;
export type {
  AvailabilityAnswer,
  FireRiskCondition,
  FireRiskLevel,
  HotspotConfidence,
  HotspotDismissReason,
  HotspotPushFrom,
  InterfaceZoneKind,
  PrealertFeedStatus,
  PreventiveGuardStatus,
};

export const RISK_LEVEL_LABELS: Record<FireRiskLevel, string> = { NORMAL: 'Normal', HIGH: 'Alto', EXTREME: 'Extremo' };
/** El nivel se lee también por el ícono y el texto, nunca solo por el color. */
export const RISK_LEVEL_CHIPS: Record<FireRiskLevel, { variant: ChipVariant; icon: string }> = {
  NORMAL: { variant: 'success', icon: 'circle-check' },
  HIGH: { variant: 'warning', icon: 'triangle-alert' },
  EXTREME: { variant: 'critical', icon: 'flame' },
};
export const RISK_CONDITION_LABELS: Record<FireRiskCondition, string> = { TEMPERATURE: 'Más de 30 °C', HUMIDITY: 'Menos de 30 % de humedad', WIND: 'Viento de más de 30 km/h' };
export const CONFIDENCE_LABELS: Record<HotspotConfidence, string> = { HIGH: 'confianza alta', NOMINAL: 'confianza media', LOW: 'confianza baja' };
export const CONFIDENCE_CHIPS: Record<HotspotConfidence, ChipVariant> = { HIGH: 'critical', NOMINAL: 'warning', LOW: 'neutral' };
/** El sensor del foco, en palabras (FIRMS manda un código de una letra en `satellite`). */
export const SOURCE_LABELS: Record<HotspotSource, string> = {
  VIIRS_SNPP_NRT: 'VIIRS · Suomi NPP',
  VIIRS_NOAA20_NRT: 'VIIRS · NOAA-20',
  VIIRS_NOAA21_NRT: 'VIIRS · NOAA-21',
  MODIS_NRT: 'MODIS',
};
export const PUSH_FROM_LABELS: Record<HotspotPushFrom, string> = { HIGH: 'Solo confianza alta', NOMINAL: 'Media o alta', LOW: 'Todas', NEVER: 'Nunca' };
export const DISMISS_REASON_LABELS: Record<HotspotDismissReason, string> = {
  AUTHORIZED_BURN: 'Quema autorizada',
  FALSE_POSITIVE: 'Falsa alarma (techo, industria)',
  ALREADY_HANDLED: 'Ya se atiende',
  OTHER: 'Otro motivo',
};
export const DISMISS_REASONS = Object.keys(DISMISS_REASON_LABELS) as HotspotDismissReason[];
export const HOTSPOT_EVENT_LABELS: Record<HotspotAlertEventKind, string> = {
  CREATED: 'Prealerta creada',
  DETECTION_ADDED: 'Nuevo foco',
  CONAF_NOTIFIED: 'Se avisó a CONAF',
  LINKED: 'Unida a una emergencia',
  DISMISSED: 'Descartada',
  EXPIRED: 'Cerrada sola (24 horas sin focos)',
};
export const ZONE_KIND_LABELS: Record<InterfaceZoneKind, string> = { POPULATION: 'Población en riesgo', CRITICAL_SITE: 'Sitio crítico', OTHER: 'Otra' };
export const GUARD_STATUS_LABELS: Record<PreventiveGuardStatus, string> = { SUGGESTED: 'Sugerida', ACTIVE: 'Activa', DISMISSED: 'Descartada' };
export const ANSWER_LABELS: Record<AvailabilityAnswer, string> = { YES: 'Sí, puedo', NO: 'No puedo' };

/** Textos de los errores del contrato 55 (`code` de la respuesta). */
export const PREALERT_ERRORS: Record<string, string> = {
  STALE_PREALERT_SETTINGS: 'Otra persona cambió los ajustes. Se cargaron los últimos.',
  INVALID_PREALERT_SETTINGS: 'Revisa los ajustes: hay un valor que no es válido.',
  INTERFACE_ZONE_INVALID: 'El área de la zona no es válida. Dibújala de nuevo.',
  STALE_INTERFACE_ZONE: 'Otra persona cambió esta zona. Se cargó la última.',
  INTERFACE_ZONE_ARCHIVED: 'La zona está archivada.',
  INTERFACE_ZONE_TOO_MANY_FILES: 'La zona ya tiene 20 archivos.',
  HOTSPOT_ALERT_CLOSED: 'Esa prealerta ya se cerró.',
  AVAILABILITY_REQUEST_CLOSED: 'Esa guardia ya empezó.',
  ALREADY_REQUESTED: 'Ya se pidió disponibilidad a esa compañía para ese día.',
  GUARD_CLOSED: 'Esa guardia ya se cerró.',
  GUARD_EXISTS: 'Ya hay una guardia preventiva para ese día.',
  STALE_UPDATE: 'Otra persona cambió la guardia. Se cargó la última.',
  OUT_OF_SCOPE: 'Solo puedes decidir por tus compañías.',
  VERSION_CONFLICT: 'Otra persona cambió esto. Se cargó la última.',
};

/** Por qué el área no es válida (`details.reason` de `INTERFACE_ZONE_INVALID`). */
export const ZONE_INVALID_REASONS: Record<string, string> = {
  SELF_INTERSECTING: 'El área se cruza consigo misma. Dibújala de nuevo.',
  TOO_SMALL: 'El área es muy chica.',
  TOO_LARGE: 'El área es demasiado grande.',
  TOO_MANY_POINTS: 'El área tiene demasiados puntos.',
  OUT_OF_RANGE: 'El área está fuera de Chile.',
  WRONG_TYPE: 'El área tiene que ser un polígono.',
  TOO_FAR: 'Un punto del pre-plan está a más de 5 km de la zona.',
};

/** El texto de un error HTTP del contrato, o el genérico. */
export function prealertErrorText(error: unknown, fallback = 'No se pudo guardar. Intenta de nuevo.'): string {
  const body = (error as { error?: { code?: string; details?: { reason?: string } } })?.error;
  if (body?.code === 'INTERFACE_ZONE_INVALID' && body.details?.reason && ZONE_INVALID_REASONS[body.details.reason]) return ZONE_INVALID_REASONS[body.details.reason];
  if (body?.code && PREALERT_ERRORS[body.code]) return PREALERT_ERRORS[body.code];
  if ((error as { status?: number })?.status === 0) return 'No hay conexión. Intenta de nuevo al recuperarla.';
  return fallback;
}

export function errorCode(error: unknown): string | null {
  return (error as { error?: { code?: string } })?.error?.code ?? null;
}

const LOCALE = 'es-CL';

/** «1,2 km», «850 m» o «dentro». */
export function distanceText(meters: number): string {
  if (meters <= 0) return 'dentro';
  if (meters < 1000) return `${Math.round(meters / 10) * 10} m`;
  return `${(meters / 1000).toLocaleString(LOCALE, { maximumFractionDigits: 1 })} km`;
}

/** «a 1,2 km de Villa Los Pinos» o «dentro de Villa Los Pinos». */
export function nearestText(nearest: HotspotAlert['nearest']): string {
  const place = nearest.kind === 'STATION' ? `el cuartel ${nearest.name}` : nearest.name;
  return nearest.distanceM <= 0 ? `dentro de ${place}` : `a ${distanceText(nearest.distanceM)} de ${place}`;
}

/** «Foco de calor a 1,2 km de Villa Los Pinos», «2 focos de calor …». */
export function hotspotTitle(alert: HotspotAlert): string {
  const n = alert.detections.length;
  return `${n === 1 ? 'Foco de calor' : `${n} focos de calor`} ${nearestText(alert.nearest)}`;
}

/** «14:32» en la hora del dispositivo. */
export function timeText(iso: string | null | undefined): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit', hour12: false });
}

/** «hoy 14:32», «ayer 22:10» o «3 dic 14:32». */
export function whenText(iso: string | null | undefined, now = Date.now()): string {
  if (!iso) return '—';
  const date = new Date(iso);
  const day = (d: Date) => d.toLocaleDateString('sv-SE');
  const today = new Date(now);
  const yesterday = new Date(now - 86_400_000);
  const prefix = day(date) === day(today) ? 'hoy' : day(date) === day(yesterday) ? 'ayer' : date.toLocaleDateString(LOCALE, { day: 'numeric', month: 'short' });
  return `${prefix} ${timeText(iso)}`;
}

/** «hace 2 h» o «hace 15 min». FIRMS llega con 1 a 3 horas de atraso: se dice siempre la edad del foco. */
export function agoText(iso: string, now = Date.now()): string {
  const minutes = Math.max(0, Math.round((now - new Date(iso).getTime()) / 60_000));
  if (minutes < 60) return `hace ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  return hours < 24 ? `hace ${hours} h` : `hace ${Math.floor(hours / 24)} d`;
}

/** La fecha local `YYYY-MM-DD` de hoy (más `days`). */
export function localDate(days = 0, now = Date.now()): string {
  return new Date(now + days * 86_400_000).toLocaleDateString('sv-SE');
}

/** «hoy», «mañana» o «sábado 13 dic». */
export function dayText(date: string, now = Date.now()): string {
  if (date === localDate(0, now)) return 'hoy';
  if (date === localDate(1, now)) return 'mañana';
  return new Date(`${date}T12:00:00`).toLocaleDateString(LOCALE, { weekday: 'long', day: 'numeric', month: 'short' });
}

/** «12:00 a 20:00» (las horas llegan como `HH:mm`). */
export function rangeText(from: string, to: string): string {
  return `${from.slice(0, 5)} a ${to.slice(0, 5)}`;
}

/** «34 °C · 22 % · 38 km/h» con las cifras del momento que decide el nivel. */
export function peakText(day: RiskDay): string {
  const { temperatureC, humidityPct, windKmh } = day.peak;
  return [
    temperatureC !== null ? `${Math.round(temperatureC)} °C` : null,
    humidityPct !== null ? `${Math.round(humidityPct)} % de humedad` : null,
    windKmh !== null ? `viento ${Math.round(windKmh)} km/h` : null,
  ]
    .filter(Boolean)
    .join(' · ');
}

/** El nivel más alto entre las comunas para un día (o null si no hay datos). */
export function topLevel(risk: Risk | null, day: 'today' | 'tomorrow'): FireRiskLevel | null {
  const order: FireRiskLevel[] = ['NORMAL', 'HIGH', 'EXTREME'];
  let top: FireRiskLevel | null = null;
  for (const commune of risk?.communes ?? []) {
    const level = commune[day]?.level;
    if (level && (!top || order.indexOf(level) > order.indexOf(top))) top = level;
  }
  return top;
}

/** «Sin datos del clima desde las 06:00», nunca «Normal». */
export function feedText(status: PrealertFeedStatus, since: string | null, what: 'clima' | 'satelitales'): string | null {
  const noun = what === 'clima' ? 'del clima' : 'satelitales';
  if (status === 'DISABLED') return what === 'clima' ? 'El riesgo diario está apagado en los ajustes.' : 'Los focos satelitales están apagados.';
  if (status === 'UNAVAILABLE') return since ? `Sin datos ${noun} desde ${whenText(since)}.` : `Sin datos ${noun} por ahora.`;
  return null;
}

/** «Zona de interfaz Villa Los Pinos: 2 accesos · 1 portón con llave · 3 contactos». */
export function zoneCountsText(counts: { accesses: number; gates: number; contacts: number; evacuationRoutes?: number; meetingPoints?: number }): string {
  const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
  return [
    counts.accesses ? plural(counts.accesses, 'acceso', 'accesos') : null,
    counts.gates ? plural(counts.gates, 'portón con llave', 'portones con llave') : null,
    counts.contacts ? plural(counts.contacts, 'contacto', 'contactos') : null,
    counts.evacuationRoutes ? plural(counts.evacuationRoutes, 'ruta de evacuación', 'rutas de evacuación') : null,
    counts.meetingPoints ? plural(counts.meetingPoints, 'punto de encuentro', 'puntos de encuentro') : null,
  ]
    .filter(Boolean)
    .join(' · ') || 'Sin pre-plan';
}

/** «120 viviendas · 400 personas». */
export function populationText(zone: { homes: number | null; people: number | null }): string {
  return [zone.homes ? `${zone.homes.toLocaleString(LOCALE)} viviendas` : null, zone.people ? `${zone.people.toLocaleString(LOCALE)} personas` : null].filter(Boolean).join(' · ');
}

/** Los anillos exteriores de un Polygon o MultiPolygon de GeoJSON (`[lng, lat]`). */
export function zoneRings(area: { type: string; coordinates: unknown }): MapPoint[][] {
  const toRing = (ring: number[][]) => ring.map(([lng, lat]) => ({ lat, lng }));
  if (area.type === 'Polygon') return [toRing((area.coordinates as number[][][])[0] ?? [])];
  if (area.type === 'MultiPolygon') return (area.coordinates as number[][][][]).map((polygon) => toRing(polygon[0] ?? []));
  return [];
}

/** El centro aproximado de una zona (promedio de los vértices del primer anillo sin el último repetido). */
export function zoneCenter(area: { type: string; coordinates: unknown }): MapPoint | null {
  const ring = zoneRings(area)[0];
  if (!ring?.length) return null;
  const points = ring.length > 1 && ring[0].lat === ring[ring.length - 1].lat && ring[0].lng === ring[ring.length - 1].lng ? ring.slice(0, -1) : ring;
  return { lat: points.reduce((s, p) => s + p.lat, 0) / points.length, lng: points.reduce((s, p) => s + p.lng, 0) / points.length };
}

const ZONE_TONE: Record<InterfaceZoneKind, MapAreaTone> = { POPULATION: 'warning', CRITICAL_SITE: 'alarm', OTHER: 'info' };

/** La capa «Interfaz» del mapa: el área rayada (no se confunde con un sector) y su nombre. */
export function zoneShapes(zones: readonly { id: string; name: string; kind: InterfaceZoneKind; area: { type: string; coordinates: unknown } }[], selectedId: string | null = null): MapShape[] {
  return zones.flatMap((zone) =>
    zoneRings(zone.area).map((ring, i) => ({
      id: i ? `zone:${zone.id}:${i}` : `zone:${zone.id}`,
      geometry: { type: 'Polygon' as const, ring },
      symbol: 'EVACUATION_ZONE' as const,
      label: `Interfaz · ${zone.name}`,
      tone: ZONE_TONE[zone.kind],
      hatch: true,
      selected: zone.id === selectedId,
    })),
  );
}

/** El pre-plan de una zona en el mapa: accesos, portones, rutas de evacuación y puntos de encuentro. */
export function preplanShapes(zone: Pick<TacticalInterfaceZone, 'id' | 'accesses' | 'gates' | 'evacuationRoutes' | 'meetingPoints'>): MapShape[] {
  return [
    ...zone.accesses.map((a) => ({ id: `zone-access:${a.id}`, geometry: { type: 'Point' as const, point: a.point }, symbol: 'ACCESS' as const, label: a.note ? `Acceso · ${a.note}` : 'Acceso', tone: 'info' as const })),
    ...zone.gates.map((g) => ({ id: `zone-gate:${g.id}`, geometry: { type: 'Point' as const, point: g.point }, symbol: 'GATE' as const, label: g.keyHolder ? `Portón · llave: ${g.keyHolder}` : 'Portón con llave', tone: 'warning' as const })),
    ...zone.evacuationRoutes.map((r) => ({
      id: `zone-route:${r.id}`,
      geometry: { type: 'LineString' as const, points: r.line.coordinates.map(([lng, lat]) => ({ lat, lng })) },
      symbol: 'ESCAPE_ROUTE' as const,
      label: r.name ? `Evacuación · ${r.name}` : 'Ruta de evacuación',
      tone: 'success' as const,
      dashed: true,
    })),
    ...zone.meetingPoints.map((m) => ({ id: `zone-meeting:${m.id}`, geometry: { type: 'Point' as const, point: m.point }, symbol: 'MEETING_POINT' as const, label: `Encuentro · ${m.name}`, tone: 'success' as const })),
  ];
}

/** La capa «Focos de calor»: cada foco con la placa del fuego; los de una prealerta abierta, destacados. */
export function hotspotShapes(hotspots: readonly Hotspot[], openAlertIds: ReadonlySet<string>, selectedAlertId: string | null = null): MapShape[] {
  return hotspots.map((h) => ({
    id: `hotspot:${h.id}`,
    geometry: { type: 'Point' as const, point: h.point },
    symbol: 'HOTSPOT' as const,
    label: `Foco · ${CONFIDENCE_LABELS[h.confidence]} · ${timeText(h.detectedAt)}`,
    tone: h.alertId && openAlertIds.has(h.alertId) ? ('alarm' as const) : ('inactive' as const),
    selected: !!h.alertId && h.alertId === selectedAlertId,
  }));
}
