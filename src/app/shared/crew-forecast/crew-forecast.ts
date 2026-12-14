import {
  CompanyCrewModeResponseDto,
  CrewDelayReason,
  CrewEtaSource,
  CrewForecastPersonResponseDto,
  CrewForecastResponseDto,
  CrewForecastSettingsResponseDto,
  CrewForecastStatus,
  CrewForecastVehicleResponseDto,
  CrewMode,
  CrewPersonSource,
  CrewSuggestionResponseDto,
  MinimumCrewSource,
} from 'src/app/core/api/operations/models';
import { readApiError } from 'src/app/core/utils';

/** Dotación prevista antes de que salga el carro (contrato 66, T-149): nombres del front sobre los tipos generados. */
export type CrewForecast = Readonly<CrewForecastResponseDto>;
export type CrewForecastVehicle = Readonly<CrewForecastVehicleResponseDto>;
export type CrewForecastPerson = Readonly<CrewForecastPersonResponseDto>;
export type CrewSuggestion = Readonly<CrewSuggestionResponseDto>;
export type CrewForecastSettings = Readonly<CrewForecastSettingsResponseDto>;
export type CompanyCrewMode = Readonly<CompanyCrewModeResponseDto>;
export type { CrewDelayReason, CrewEtaSource, CrewForecastStatus, CrewMode, CrewPersonSource, MinimumCrewSource };

export const CREW_MODES: readonly CrewMode[] = ['GUARD', 'ARRIVAL', 'MIXED'];

export const CREW_MODE_LABELS: Record<CrewMode, string> = { GUARD: 'Por guardia', ARRIVAL: 'Por llegada', MIXED: 'Mixto' };

export const CREW_MODE_HINTS: Record<CrewMode, string> = {
  GUARD: 'Sale la guardia y quienes están en el cuartel. Si no alcanza, cuentan los que vienen.',
  ARRIVAL: 'Sale con quienes llegan después de «Voy al cuartel», y con quienes ya están.',
  MIXED: 'La guardia y quienes están, más los que llegan.',
};

export const CREW_SOURCE_LABELS: Record<CrewPersonSource, string> = { AT_STATION: 'En el cuartel', ON_GUARD: 'De guardia', ARRIVED: 'Llegó', EN_ROUTE: 'En camino' };

export const CREW_ETA_SOURCE_LABELS: Record<CrewEtaSource, string> = { LOCATION: 'por su ubicación', PHONE: 'según su celular', HISTORY: 'por sus llegadas anteriores' };

/** Límites del backend (contrato 66, punto 1). */
export const CREW_LIMITS = { minimumCrew: [1, 20], waitMinutes: [2, 30] } as const;

/** Lo que pide atención: el borde del carro y el aviso. `DEPARTED` y `READY` van tranquilos. */
const ATTENTION: readonly CrewForecastStatus[] = ['DELAYED', 'NO_DRIVER', 'MISSING_CREW', 'CANNOT_DEPART'];

export function needsAttention(vehicle: Pick<CrewForecastVehicle, 'status'>): boolean {
  return ATTENTION.includes(vehicle.status);
}

/** «2:30»: minutos y segundos, sin negativos. */
export function countdownText(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

export function clockText(iso: string | null | undefined): string {
  return iso ? new Date(iso).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', hour12: false }) : '';
}

/**
 * La salida prevista en palabras, con la cuenta regresiva del front (`now` ya corregido por `serverTime`). El texto del
 * backend (`statusText`) queda viejo con el `304`; aquí se recalcula con cada segundo. Solo `CANNOT_DEPART` usa el suyo.
 */
export function departureText(vehicle: CrewForecastVehicle, now: number): string {
  const left = vehicle.departureAt ? new Date(vehicle.departureAt).getTime() - now : null;
  switch (vehicle.status) {
    case 'DEPARTED':
      return vehicle.departedAt ? `Salió ${clockText(vehicle.departedAt)}` : 'Salió';
    case 'CANNOT_DEPART':
      return vehicle.statusText || 'No puede salir';
    case 'READY':
      return 'Puede salir ahora';
    case 'WAITING_CREW':
      return left !== null && left > 0 ? `Sale en ${countdownText(left)}` : 'Puede salir ahora';
    case 'DELAYED': {
      if (left === null || left <= 0) return 'Puede salir ahora';
      return vehicle.delayReason === 'CREW' ? `Dotación en ${countdownText(left)}` : `Sin maquinista por ${countdownText(left)}`;
    }
    case 'WAITING_RESPONSES':
      return 'Esperando respuestas';
    case 'NO_DRIVER':
      return 'Sin maquinista';
    case 'MISSING_CREW':
      return vehicle.missingCrew === 1 ? 'Falta 1' : `Faltan ${vehicle.missingCrew}`;
  }
}

/** «Dotación mínima 5 · vienen 4 · falta 1» (el maquinista va incluido en todos los números). */
export function crewCountText(vehicle: CrewForecastVehicle): string {
  const minimum = vehicle.minimumCrewSource === 'NONE' ? 'Sin dotación mínima (solo maquinista)' : `Dotación mínima ${vehicle.minimumCrew}`;
  const parts = [minimum, `${vehicle.expectedCount === 1 ? 'viene 1' : `vienen ${vehicle.expectedCount}`}`];
  if (vehicle.atStationCount) parts.push(`${vehicle.atStationCount} en el cuartel`);
  if (vehicle.missingCrew && vehicle.status !== 'DEPARTED') parts.push(vehicle.missingCrew === 1 ? 'falta 1' : `faltan ${vehicle.missingCrew}`);
  return parts.join(' · ');
}

export type DriverLine = Readonly<{ text: string; tone: 'success' | 'warning' | 'critical' }>;

/** «Maquinista en el cuartel», «Maquinista a 6:10 del cuartel» o «Sin maquinista». */
export function driverLine(vehicle: CrewForecastVehicle, now: number): DriverLine {
  const driver = vehicle.people.find((person) => person.role === 'DRIVER' && person.counts);
  if (!driver) return { text: vehicle.status === 'WAITING_RESPONSES' ? 'Maquinista: esperando respuestas' : 'Sin maquinista habilitado', tone: vehicle.status === 'WAITING_RESPONSES' ? 'warning' : 'critical' };
  const name = driver.shortName || driver.name;
  if (driver.source !== 'EN_ROUTE') return { text: `Maquinista ${name} · ${CREW_SOURCE_LABELS[driver.source].toLowerCase()}`, tone: 'success' };
  if (driver.overdue) return { text: `Maquinista ${name} · ya debería haber llegado`, tone: 'warning' };
  const left = driver.etaAt ? new Date(driver.etaAt).getTime() - now : null;
  return { text: left !== null && left > 0 ? `Maquinista ${name} · a ${countdownText(left)} del cuartel` : `Maquinista ${name} · llegando`, tone: 'warning' };
}

/** «En camino · llega 03:17 por su ubicación», «De guardia», «No cuenta: sin hora de llegada». */
export function personDetail(person: CrewForecastPerson): string {
  const parts: string[] = [CREW_SOURCE_LABELS[person.source]];
  if (person.onGuard && person.source !== 'ON_GUARD') parts.push('de guardia');
  if (person.source === 'EN_ROUTE') {
    if (person.overdue) parts.push('ya debería haber llegado');
    else if (person.etaAt) parts.push(`llega ${clockText(person.etaAt)}${person.etaSource ? ' ' + CREW_ETA_SOURCE_LABELS[person.etaSource] : ''}`);
  }
  if (person.role === 'DRIVER' && !person.qualifiedForVehicle) parts.push('no habilitado para este carro');
  if (person.support) parts.push(`apoyo de la ${person.companyNumber}.ª`);
  if (person.registeredInCrew) parts.push('en la tripulación');
  if (!person.counts) parts.push(person.source === 'EN_ROUTE' && !person.etaAt ? 'no cuenta: sin hora de llegada' : 'no cuenta');
  return parts.join(' · ');
}

/** Una marca en la línea de tiempo del carro (minuto 0 = el despacho). */
export type TimelineMark = Readonly<{
  id: string;
  /** 0 a 100, del inicio al final de la escala. */
  left: number;
  letter: 'M' | 'V';
  driver: boolean;
  /** Ya está: en el cuartel, de guardia o llegó. */
  here: boolean;
  counts: boolean;
  label: string;
}>;

export type Timeline = Readonly<{ minutes: number; ticks: readonly number[]; now: number; wait: number; marks: readonly TimelineMark[] }>;

const MINUTE = 60_000;

/**
 * La escala va de 0 a 10 minutos (como la lámina) y crece de a 5 hasta 30 si alguien llega más tarde o la espera es
 * mayor. Quien ya estaba al despacho va en el minuto 0; quien llegó, en su minuto; quien no tiene hora, al final.
 */
export function timeline(vehicle: CrewForecastVehicle, waitMinutes: number, now: number): Timeline {
  const start = new Date(vehicle.dispatchedAt).getTime();
  const at = (iso: string | null) => (iso ? Math.max(0, (new Date(iso).getTime() - start) / MINUTE) : null);
  const end = vehicle.departedAt ? new Date(vehicle.departedAt).getTime() : now;
  const elapsed = Math.max(0, (end - start) / MINUTE);
  const latest = Math.max(elapsed, waitMinutes, ...vehicle.people.map((person) => at(person.etaAt) ?? 0));
  const minutes = Math.min(30, Math.max(10, Math.ceil((latest + 0.5) / 5) * 5));
  const step = minutes <= 10 ? 2 : 5;
  const ticks = Array.from({ length: Math.floor(minutes / step) }, (_, index) => index * step);
  const pct = (minute: number) => Math.min(100, (minute / minutes) * 100);
  const marks = vehicle.people.map((person): TimelineMark => {
    const here = person.source !== 'EN_ROUTE';
    const minute = here ? 0 : person.overdue ? elapsed : (at(person.etaAt) ?? minutes);
    const driver = person.role === 'DRIVER';
    return {
      id: person.firefighterId,
      left: pct(minute),
      letter: driver ? 'M' : 'V',
      driver,
      here,
      counts: person.counts,
      label: `${driver ? 'Maquinista' : 'Voluntario'} ${person.shortName || person.name} · ${personDetail(person)}`,
    };
  });
  return { minutes, ticks, now: pct(elapsed), wait: pct(waitMinutes), marks };
}

/** El texto del aviso del reemplazo, con la cuenta corregida si el del backend quedó viejo. */
export function suggestionButtonText(suggestion: CrewSuggestion): string {
  const company = suggestion.vehicle.company ? ` · ${suggestion.vehicle.company.number}.ª Cía` : '';
  return `Despachar ${suggestion.vehicle.code}${company}`;
}

export function crewForecastErrorText(error: unknown, fallback: string): string {
  const { status, code } = readApiError(error);
  if (status === 0 || status === -1) return 'No hay conexión. Inténtalo de nuevo.';
  switch (code) {
    case 'SUGGESTION_STALE':
      return 'La sugerencia ya no está vigente. Mostramos la previsión actual.';
    case 'INCIDENT_CLOSED':
      return 'La emergencia ya está cerrada.';
    case 'ID_CONFLICT':
      return 'Esa decisión ya se registró con otro dato. Recarga la emergencia.';
    case 'STALE_CREW_FORECAST_SETTINGS':
      return 'Otra persona guardó los ajustes recién. Cargamos lo último: revisa y vuelve a guardar.';
    case 'COMPANY_NOT_FOUND':
      return 'Una de las compañías ya no existe o está archivada.';
  }
  if (status === 403) return 'No tienes permiso para esto.';
  return fallback;
}
