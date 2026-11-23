import {
  AedAccess as AedAccessEnum,
  AedHoursSegmentResponseDto,
  AedLocationSource as AedLocationSourceEnum,
  AedResponseDto,
  AedStatus as AedStatusEnum,
  NearbyAedsResponseDto,
} from 'src/app/core/api/operations/models';
import { aedMarkState, MapAed, NearbyAed, NearbyAeds } from 'src/ui';
import { meters } from '../hydrants/hydrants';

/** Catastro de desfibriladores (contrato 31): nombres del front sobre los tipos generados. */
export type AedStatus = `${AedStatusEnum}`;
export type AedAccess = `${AedAccessEnum}`;
export type AedLocationSource = `${AedLocationSourceEnum}`;
export type Aed = Readonly<AedResponseDto>;
export type AedHours = Readonly<AedHoursSegmentResponseDto>;
export type AedNearby = Readonly<NearbyAedsResponseDto>;

export const AED_STATUS_LABELS: Record<AedStatus, string> = { AVAILABLE: 'Disponible', OUT_OF_SERVICE: 'Fuera de servicio', UNKNOWN: 'Sin revisar' };
/** Los que se eligen desde terreno (`UNKNOWN` es solo el estado de una carga nueva). */
export const AED_REPORTABLE: readonly AedStatus[] = ['AVAILABLE', 'OUT_OF_SERVICE'];
export const AED_ACCESS_LABELS: Record<AedAccess, string> = { PUBLIC: 'Público', RESTRICTED: 'Hay que pedirlo' };
export const AED_LOCATION_LABELS: Record<AedLocationSource, string> = {
  GPS: 'GPS en terreno',
  MAP: 'Marcado en el mapa',
  IMPORT: 'Planilla',
  GEOCODED: 'Desde la dirección, por confirmar',
};

/** La misma regla del backend: hasta 2 a menos de 500 m, sin los fuera de servicio; si no, el más cercano hasta 2 km. */
export const AED_NEARBY_RADIUS_METERS = 500;
const NEARBY_MAX = 2;
const NEAREST_OUTSIDE_METERS = 2000;
/** «Por vencer»: parches o batería que vencen dentro de estos días (o ya vencidos). */
export const AED_EXPIRING_DAYS = 60;

export function needsAedLocation(aed: Aed): boolean {
  return !aed.location || aed.locationSource === 'GEOCODED';
}

/** La fecha más próxima en que vence algo (parches o batería), o null. */
export function aedNextExpiry(aed: Aed): Readonly<{ what: 'parches' | 'batería'; on: string }> | null {
  const dates = [
    ...(aed.padsExpireOn ? [{ what: 'parches' as const, on: aed.padsExpireOn }] : []),
    ...(aed.batteryExpiresOn ? [{ what: 'batería' as const, on: aed.batteryExpiresOn }] : []),
  ].sort((a, b) => a.on.localeCompare(b.on));
  return dates[0] ?? null;
}

export function aedExpiring(aed: Aed, today: Date = new Date()): boolean {
  const next = aedNextExpiry(aed);
  if (!next) return false;
  const limit = new Date(today.getTime() + AED_EXPIRING_DAYS * 86_400_000).toISOString().slice(0, 10);
  return next.on <= limit;
}

/** `true` si se puede usar a esta hora en la zona del cuerpo; `null` sin horario. La regla del contrato 31. */
export function aedOpenNow(aed: Readonly<{ alwaysOpen: boolean; hours: readonly AedHours[] }>, timeZone: string | null, now: Date = new Date()): boolean | null {
  if (aed.alwaysOpen) return true;
  if (!aed.hours.length) return null;
  const { day, minutes } = localTime(now, timeZone);
  const yesterday = day === 1 ? 7 : day - 1;
  return aed.hours.some((segment) => {
    const opens = toMinutes(segment.opens);
    const closes = toMinutes(segment.closes);
    if (closes > opens) return segment.days.includes(day) && minutes >= opens && minutes < closes;
    // Cruza la medianoche: la parte de hoy desde que abre, y la de ayer hasta que cierra.
    return (segment.days.includes(day) && minutes >= opens) || (segment.days.includes(yesterday) && minutes < closes);
  });
}

function localTime(now: Date, timeZone: string | null): { day: number; minutes: number } {
  try {
    const parts = new Intl.DateTimeFormat('en-US', { timeZone: timeZone ?? undefined, weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(now);
    const get = (type: string) => parts.find((part) => part.type === type)?.value ?? '';
    const day = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(get('weekday')) + 1;
    return { day: day || 1, minutes: Number(get('hour')) * 60 + Number(get('minute')) };
  } catch {
    return { day: ((now.getDay() + 6) % 7) + 1, minutes: now.getHours() * 60 + now.getMinutes() };
  }
}

function toMinutes(hour: string): number {
  const [h, m] = hour.split(':').map(Number);
  return h * 60 + m;
}

/** Para la capa del mapa: los que tienen ubicación, con su estado de ahora y los cercanos destacados. */
export function toMapAeds(aeds: readonly Aed[], timeZone: string | null, highlighted: ReadonlySet<string> = new Set(), now: Date = new Date()): MapAed[] {
  return aeds.flatMap((aed) =>
    aed.location ? [{ id: aed.id, point: aed.location, name: aed.name, state: aedMarkState({ status: aed.status, openNow: aedOpenNow(aed, timeZone, now) }), highlighted: highlighted.has(aed.id) }] : [],
  );
}

export function nearbyAedIds(nearby: AedNearby | NearbyAeds | null | undefined): Set<string> {
  if (!nearby) return new Set();
  return new Set([...nearby.aeds, ...(nearby.nearestOutside ? [nearby.nearestOutside] : [])].map((aed) => aed.id));
}

/** Los cercanos a un punto, calculados en el equipo con la lista guardada (la tablet en reposo o sin señal). */
export function nearestAeds(aeds: readonly Aed[], point: Readonly<{ lat: number; lng: number }>, timeZone: string | null, now: Date = new Date()): NearbyAeds {
  const ranked = aeds
    .flatMap((aed): NearbyAed[] =>
      aed.location && aed.status !== 'OUT_OF_SERVICE'
        ? [{ id: aed.id, name: aed.name, locationDetail: aed.locationDetail, access: aed.access, openNow: aedOpenNow(aed, timeZone, now), status: aed.status, contactPhone: aed.contactPhone, distanceMeters: Math.round(meters(point, aed.location)) }]
        : [],
    )
    .sort((a, b) => a.distanceMeters - b.distanceMeters);
  const inside = ranked.filter((aed) => aed.distanceMeters <= AED_NEARBY_RADIUS_METERS).slice(0, NEARBY_MAX);
  const outside = inside.length ? null : (ranked.find((aed) => aed.distanceMeters <= NEAREST_OUTSIDE_METERS) ?? null);
  return { radiusMeters: AED_NEARBY_RADIUS_METERS, aeds: inside, nearestOutside: outside };
}

const DAY_LETTERS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];

/** «L-V 09:00-18:00 / S 10:00-14:00»: el mismo formato de la planilla. */
export function hoursText(hours: readonly AedHours[]): string {
  return hours.map((segment) => `${daysText(segment.days)} ${segment.opens}-${segment.closes}`).join(' / ');
}

function daysText(days: readonly number[]): string {
  const sorted = [...new Set(days)].sort((a, b) => a - b);
  const runs: string[] = [];
  for (let i = 0; i < sorted.length; ) {
    let j = i;
    while (j + 1 < sorted.length && sorted[j + 1] === sorted[j] + 1) j++;
    const from = DAY_LETTERS[sorted[i] - 1];
    const to = DAY_LETTERS[sorted[j] - 1];
    runs.push(j - i >= 2 ? `${from}-${to}` : sorted.slice(i, j + 1).map((day) => DAY_LETTERS[day - 1]).join(','));
    i = j + 1;
  }
  return runs.join(',');
}

/** Lee «L-V 09:00-18:00 / S 10:00-14:00». null si algo no se entiende. */
export function parseHours(text: string): AedHours[] | null {
  const trimmed = text.trim();
  if (!trimmed) return [];
  const segments: AedHours[] = [];
  for (const part of trimmed.split('/')) {
    const match = part.trim().toUpperCase().match(/^([LMXJVSD,\-\s]+?)\s+(\d{1,2}:\d{2})\s*-\s*(\d{1,2}:\d{2})$/);
    if (!match) return null;
    const days = parseDays(match[1].replace(/\s/g, ''));
    const opens = hour(match[2]);
    const closes = hour(match[3]);
    if (!days || !opens || !closes || opens === closes) return null;
    segments.push({ days, opens, closes });
  }
  return segments;
}

function parseDays(text: string): number[] | null {
  const days = new Set<number>();
  for (const token of text.split(',')) {
    const [from, to] = token.split('-');
    const a = DAY_LETTERS.indexOf(from) + 1;
    const b = to === undefined ? a : DAY_LETTERS.indexOf(to) + 1;
    if (!a || !b || b < a) return null;
    for (let day = a; day <= b; day++) days.add(day);
  }
  return [...days].sort((x, y) => x - y);
}

function hour(text: string): string | null {
  const [h, m] = text.split(':').map(Number);
  if (h > 24 || m > 59 || (h === 24 && m !== 0)) return null;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/** «01/03/2027» desde `YYYY-MM-DD`. */
export function dateLabel(date: string | null): string | null {
  if (!date) return null;
  const [year, month, day] = date.split('-');
  return `${day}/${month}/${year}`;
}
