import { HttpErrorResponse } from '@angular/common/http';
import { readApiError } from 'src/app/core/utils';
import {
  CheckInCodeResponseDto,
  ExternalAgency,
  ExternalUnitKind,
  ExternalUnitPageResponseDto,
  ExternalUnitRequestDto,
  ExternalUnitResponseDto,
  ExternalUnitStatus,
  SectorKind,
  SectorRequestDto,
  SectorResponseDto,
  SectorStatus,
  SectorUnitResponseDto,
  StagingUnitResponseDto,
  TaskForceEventResultResponseDto,
  TaskForceEventType,
  TaskForceFieldsRequestDto,
  TaskForceMemberRequestDto,
  TaskForcePersonResponseDto,
  TaskForceResponseDto,
  WildlandQualificationResponseDto,
} from 'src/app/core/api/operations/models';

export type { ExternalAgency, ExternalUnitKind, ExternalUnitStatus, SectorKind, SectorStatus, TaskForceEventType };
export type TaskForce = Readonly<TaskForceResponseDto>;
export type Sector = Readonly<SectorResponseDto>;
export type SectorUnit = Readonly<SectorUnitResponseDto>;
export type StagingUnit = Readonly<StagingUnitResponseDto>;
export type ExternalUnit = Readonly<ExternalUnitResponseDto>;
export type TaskForcePerson = Readonly<TaskForcePersonResponseDto>;
export type WildlandQualification = Readonly<WildlandQualificationResponseDto>;
export type CheckInCode = Readonly<CheckInCodeResponseDto>;
export type TaskForceFields = Readonly<TaskForceFieldsRequestDto>;
export type TaskForceMember = Readonly<TaskForceMemberRequestDto>;
export type SectorInput = Readonly<SectorRequestDto>;
export type ExternalUnitInput = Readonly<ExternalUnitRequestDto>;
export type TaskForceEventResult = Readonly<TaskForceEventResultResponseDto>;
export type ExternalUnitPage = Readonly<ExternalUnitPageResponseDto>;

/**
 * Lo que se marca en la fuerza de tarea (contrato 53). Va en los lotes de siempre (oficial, tablet de mando, tablet
 * puesto de mando) o en el de la central, con su id y su hora real y los datos en `taskForce`.
 */
export type TaskForceEventInput = Readonly<{ type: TaskForceEventType; taskForce: TaskForceFields }>;
export type PendingTaskForceEvent = Readonly<{ id: string; occurredAt: string; event: TaskForceEventInput }>;

export const TASK_FORCE_EVENT_TYPES = new Set<string>([
  'SECTOR_SAVED',
  'SECTOR_STATUS_SET',
  'SECTOR_MEMBER_SET',
  'RELIEF_STARTED',
  'RELIEF_ENDED',
  'UNIT_RELIEVED',
  'EXTERNAL_UNIT_SAVED',
  'EXTERNAL_UNIT_STATUS_SET',
  'EXTERNAL_UNIT_CONFIRMED',
  'EXTERNAL_UNIT_DECLINED',
  'OPERATIONAL_PERIOD_SET',
]);

/** La central no manda relevos ni el cambio de turno (los rechaza el backend con `NOT_COMMANDER`). */
export const CENTRAL_EVENT_TYPES = new Set<string>([
  'SECTOR_SAVED',
  'SECTOR_STATUS_SET',
  'SECTOR_MEMBER_SET',
  'EXTERNAL_UNIT_SAVED',
  'EXTERNAL_UNIT_STATUS_SET',
  'EXTERNAL_UNIT_CONFIRMED',
  'EXTERNAL_UNIT_DECLINED',
]);

type Tone = 'success' | 'warning' | 'info' | 'critical' | 'muted';
type Meta = Readonly<{ label: string; icon: string; tone: Tone }>;

export const SECTOR_KINDS: readonly Readonly<{ kind: SectorKind; label: string; icon: string }>[] = [
  { kind: 'OPERATIONS', label: 'Operaciones', icon: 'flame' },
  { kind: 'STRUCTURE_PROTECTION', label: 'Protección de viviendas', icon: 'house' },
  { kind: 'STAGING', label: 'Área de espera', icon: 'clock' },
  { kind: 'REHAB', label: 'Descanso e hidratación', icon: 'coffee' },
];
export const SECTOR_KIND_LABELS = Object.fromEntries(SECTOR_KINDS.map((item) => [item.kind, item.label])) as Record<SectorKind, string>;

/** El estado de un sector, con su ícono: nunca solo por color. */
export const SECTOR_STATUS: Record<SectorStatus, Meta> = {
  ACTIVE: { label: 'Activo', icon: 'flame', tone: 'warning' },
  CONTAINED: { label: 'Contenido', icon: 'shield', tone: 'info' },
  CONTROLLED: { label: 'Controlado', icon: 'shield-check', tone: 'success' },
  CLOSED: { label: 'Cerrado', icon: 'lock-keyhole', tone: 'muted' },
};
export const SECTOR_STATUSES: readonly SectorStatus[] = ['ACTIVE', 'CONTAINED', 'CONTROLLED', 'CLOSED'];

export const AGENCY_LABELS: Record<ExternalAgency, string> = {
  FIRE_DEPARTMENT: 'Otro cuerpo de bomberos',
  CONAF: 'CONAF',
  MUNICIPAL: 'Brigada municipal',
  ARMED_FORCES: 'Fuerzas Armadas',
  PRIVATE: 'Brigada privada',
  OTHER: 'Otra institución',
};
export const AGENCIES = Object.keys(AGENCY_LABELS) as ExternalAgency[];

export const UNIT_KIND_LABELS: Record<ExternalUnitKind, string> = {
  ENGINE: 'Carro bomba',
  TANKER: 'Aljibe',
  BRIGADE: 'Brigada a pie',
  HEAVY_EQUIPMENT: 'Maquinaria',
  LIGHT_VEHICLE: 'Vehículo liviano',
  OTHER: 'Otra',
};
export const UNIT_KINDS = Object.keys(UNIT_KIND_LABELS) as ExternalUnitKind[];

export const EXTERNAL_STATUS: Record<ExternalUnitStatus, Meta> = {
  EN_ROUTE: { label: 'En camino', icon: 'navigation', tone: 'info' },
  STAGING: { label: 'En el área de espera', icon: 'clock', tone: 'warning' },
  ASSIGNED: { label: 'En un sector', icon: 'flag', tone: 'success' },
  RESTING: { label: 'Descansando', icon: 'coffee', tone: 'info' },
  RELEASED: { label: 'Se retiró', icon: 'log-out', tone: 'muted' },
  DECLINED: { label: 'Descartada', icon: 'x', tone: 'muted' },
};

/** «Sin curso forestal», «EPP forestal vencido»… Solo aviso: nada se bloquea. */
export function qualificationTexts(qualification: WildlandQualification | null | undefined): string[] {
  if (!qualification) return [];
  const texts: string[] = [];
  if (qualification.wildlandCourse === 'MISSING') texts.push('Sin curso forestal');
  if (qualification.wildlandPpe === 'MISSING') texts.push('Sin EPP forestal');
  if (qualification.wildlandPpe === 'EXPIRED') texts.push('EPP forestal vencido');
  return texts;
}

/** «12 h 05 min», «45 min» o «0 min». */
export function durationText(minutes: number): string {
  const total = Math.max(0, Math.floor(minutes));
  const hours = Math.floor(total / 60);
  const rest = total % 60;
  if (!hours) return `${rest} min`;
  return `${hours} h ${String(rest).padStart(2, '0')} min`;
}

/** «Sector A · Flanco derecho» o solo el nombre. */
export function sectorTitle(sector: Pick<Sector, 'code' | 'name'>): string {
  return sector.code ? `Sector ${sector.code} · ${sector.name}` : sector.name;
}

/** «Cambio de turno 20:00 · en 1 h 15 min». */
export function shiftChangeText(nextChangeAt: string | null | undefined, now: Date): string | null {
  if (!nextChangeAt) return null;
  const at = new Date(nextChangeAt);
  const clock = at.toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', hour12: false });
  const minutes = Math.round((at.getTime() - now.getTime()) / 60_000);
  return minutes > 0 ? `Cambio de turno ${clock} · en ${durationText(minutes)}` : `Cambio de turno ${clock} · ahora`;
}

// ---------------------------------------------------------------------------------------------------------------------
// Horas en terreno y relevo (la regla de `rules/task-force.ts` del backend). El backend entrega los minutos a la hora de
// la respuesta; mientras la persona sigue trabajando, se suma lo que pasó desde entonces.
// ---------------------------------------------------------------------------------------------------------------------

export const RELIEF_SOON_MINUTES = 60;

export type LiveRelief = Readonly<{ fieldMinutes: number; totalFieldMinutes: number; due: boolean; soon: boolean; resting: boolean }>;

export function liveRelief(
  person: Pick<TaskForcePerson, 'fieldMinutes' | 'totalFieldMinutes' | 'inField' | 'restingSince' | 'reliefDueAt'>,
  fetchedAt: number,
  now: Date,
): LiveRelief {
  const resting = !!person.restingSince;
  const working = person.inField && !resting;
  const elapsed = working ? Math.max(0, (now.getTime() - fetchedAt) / 60_000) : 0;
  const dueAt = person.reliefDueAt ? Date.parse(person.reliefDueAt) : null;
  const due = working && dueAt !== null && now.getTime() >= dueAt;
  const soon = working && !due && dueAt !== null && now.getTime() >= dueAt - RELIEF_SOON_MINUTES * 60_000;
  return { fieldMinutes: person.fieldMinutes + elapsed, totalFieldMinutes: person.totalFieldMinutes + elapsed, due, soon, resting };
}

/** El miembro de un sector o del área de espera, para `SECTOR_MEMBER_SET` y los relevos. */
export function memberOf(unit: Pick<SectorUnit, 'dispatchId' | 'externalUnitId' | 'firefighterId'>): TaskForceMember {
  if (unit.dispatchId) return { unitDispatchId: unit.dispatchId };
  if (unit.externalUnitId) return { externalUnitId: unit.externalUnitId };
  return { firefighterId: unit.firefighterId };
}

export function memberKey(unit: Pick<SectorUnit, 'dispatchId' | 'externalUnitId' | 'firefighterId'>): string {
  return unit.dispatchId ? `D:${unit.dispatchId}` : unit.externalUnitId ? `E:${unit.externalUnitId}` : `F:${unit.firefighterId}`;
}

/** Las personas de una unidad (un carro, una unidad externa o un voluntario suelto). */
export function peopleOfUnit(taskForce: TaskForce, unit: Pick<SectorUnit, 'dispatchId' | 'externalUnitId' | 'firefighterId'>): TaskForcePerson[] {
  return taskForce.people.filter((person) =>
    unit.dispatchId ? person.dispatchId === unit.dispatchId : unit.externalUnitId ? person.externalUnitId === unit.externalUnitId : person.firefighterId === unit.firefighterId && !person.dispatchId,
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// Lo que todavía está en la cola, encima de la lectura: el mando ve al instante lo que marcó, también sin señal.
// ---------------------------------------------------------------------------------------------------------------------

export function applyPendingTaskForce(taskForce: TaskForce, pending: readonly PendingTaskForceEvent[]): TaskForce {
  if (!pending.length) return taskForce;
  let next: TaskForce = taskForce;
  for (const { id, occurredAt, event } of [...pending].sort((a, b) => a.occurredAt.localeCompare(b.occurredAt))) {
    const fields = event.taskForce;
    switch (event.type) {
      case 'SECTOR_SAVED': {
        const input = fields.sector;
        if (!input) break;
        const current = next.sectors.find((sector) => sector.id === input.id);
        const leaderName = input.leaderFirefighterId ? (next.people.find((person) => person.firefighterId === input.leaderFirefighterId)?.name ?? null) : input.leaderExternalUnitId ? (next.externalUnits.find((unit) => unit.id === input.leaderExternalUnitId)?.leaderName ?? null) : null;
        const leader = input.leaderFirefighterId || input.leaderExternalUnitId ? { firefighterId: input.leaderFirefighterId ?? null, externalUnitId: input.leaderExternalUnitId ?? null, name: leaderName } : null;
        const saved: Sector = {
          ...(current ?? { id: input.id, status: 'ACTIVE', statusAt: occurredAt, units: [], peopleCount: 0, maxFieldMinutes: 0, reliefDue: 0, reliefSoon: 0, qualificationWarnings: 0 }),
          name: input.name,
          code: input.code ?? null,
          kind: input.kind ?? current?.kind ?? 'OPERATIONS',
          leader,
          radioChannel: input.radioChannel ?? null,
          areaMarkId: input.areaMarkId ?? null,
          objective: input.objective ?? null,
          needs: input.needs ?? null,
        } as Sector;
        next = { ...next, sectors: current ? next.sectors.map((sector) => (sector.id === input.id ? saved : sector)) : [...next.sectors, saved] };
        break;
      }
      case 'SECTOR_STATUS_SET': {
        next = {
          ...next,
          sectors: next.sectors.map((sector) =>
            sector.id !== fields.sectorId
              ? sector
              : {
                  ...sector,
                  status: (fields.status as SectorStatus | undefined) ?? sector.status,
                  statusAt: fields.status ? occurredAt : sector.statusAt,
                  objective: fields.objective !== undefined ? fields.objective : sector.objective,
                  needs: fields.needs !== undefined ? fields.needs : sector.needs,
                },
          ),
        };
        break;
      }
      case 'SECTOR_MEMBER_SET':
        if (fields.member) next = moveMember(next, fields.member, fields.sectorId ?? null, occurredAt);
        break;
      case 'EXTERNAL_UNIT_SAVED': {
        const input = fields.unit;
        if (!input) break;
        const current = next.externalUnits.find((unit) => unit.id === input.id);
        const saved: ExternalUnit = {
          ...(current ?? {
            id: input.id,
            origin: 'COMMAND',
            confirmed: true,
            confirmedAt: occurredAt,
            confirmedBy: null,
            history: [],
            pageUrl: null,
            arrivedAt: input.status === 'STAGING' ? occurredAt : null,
            releasedAt: null,
            restingSince: null,
            sectorId: null,
            status: input.status ?? 'STAGING',
            statusAt: occurredAt,
            task: null,
          }),
          agency: input.agency,
          agencyName: input.agencyName,
          callSign: input.callSign,
          kind: input.kind,
          leaderName: input.leaderName ?? null,
          leaderPhone: input.leaderPhone ?? null,
          radioChannel: input.radioChannel ?? null,
          peopleCount: input.peopleCount,
          people: (input.people ?? []).map((person) => ({ id: person.id, name: person.name })),
          capabilities: input.capabilities ?? null,
        } as ExternalUnit;
        next = { ...next, externalUnits: current ? next.externalUnits.map((unit) => (unit.id === input.id ? saved : unit)) : [...next.externalUnits, saved] };
        if (!current) next = { ...next, staging: [...next.staging, { dispatchId: null, externalUnitId: input.id, firefighterId: null, label: input.callSign, peopleCount: input.peopleCount, pendingConfirmation: false }] };
        break;
      }
      case 'EXTERNAL_UNIT_STATUS_SET': {
        const status = fields.status as ExternalUnitStatus | undefined;
        if (!fields.externalUnitId || !status) break;
        next = { ...next, externalUnits: next.externalUnits.map((unit) => (unit.id === fields.externalUnitId ? { ...unit, status, statusAt: occurredAt, releasedAt: status === 'RELEASED' ? occurredAt : unit.releasedAt } : unit)) };
        if (status === 'RELEASED') next = removeMember(next, { externalUnitId: fields.externalUnitId });
        break;
      }
      case 'EXTERNAL_UNIT_CONFIRMED': {
        if (!fields.externalUnitId) break;
        next = {
          ...next,
          externalUnits: next.externalUnits.map((unit) => (unit.id === fields.externalUnitId ? { ...unit, confirmed: true, confirmedAt: occurredAt } : unit)),
          staging: next.staging.map((unit) => (unit.externalUnitId === fields.externalUnitId ? { ...unit, pendingConfirmation: false } : unit)),
        };
        if (fields.sectorId) next = moveMember(next, { externalUnitId: fields.externalUnitId }, fields.sectorId, occurredAt);
        break;
      }
      case 'EXTERNAL_UNIT_DECLINED':
        if (!fields.externalUnitId) break;
        next = removeMember({ ...next, externalUnits: next.externalUnits.map((unit) => (unit.id === fields.externalUnitId ? { ...unit, status: 'DECLINED', statusAt: occurredAt } : unit)) }, { externalUnitId: fields.externalUnitId });
        break;
      case 'RELIEF_STARTED': {
        const target = fields.target;
        if (!target) break;
        next = { ...next, people: next.people.map((person) => (matchesTarget(person, target) && !person.restingSince ? { ...person, restingSince: occurredAt } : person)) };
        if (target.externalUnitId) next = { ...next, externalUnits: next.externalUnits.map((unit) => (unit.id === target.externalUnitId ? { ...unit, restingSince: occurredAt, status: 'RESTING' } : unit)) };
        // El descanso del evento: se cierra con `RELIEF_ENDED { reliefId }` (el id de este evento).
        restIds.set(id, target);
        break;
      }
      case 'RELIEF_ENDED': {
        const target = fields.reliefId ? restIds.get(fields.reliefId) : undefined;
        if (!target) break;
        next = { ...next, people: next.people.map((person) => (matchesTarget(person, target) ? { ...person, restingSince: null } : person)) };
        break;
      }
      case 'OPERATIONAL_PERIOD_SET':
        next = { ...next, operationalPeriod: fields.nextChangeAt ? { nextChangeAt: fields.nextChangeAt } : null };
        break;
      // El relevo de una unidad por otra mueve dos unidades y una tarea: se ve cuando el backend lo confirma.
      case 'UNIT_RELIEVED':
        break;
    }
  }
  return next;
}

/** Los descansos abiertos en esta sesión, para cerrarlos sin señal. */
const restIds = new Map<string, NonNullable<TaskForceFields['target']>>();

function matchesTarget(person: TaskForcePerson, target: NonNullable<TaskForceFields['target']>): boolean {
  if (target.unitDispatchId) return person.dispatchId === target.unitDispatchId;
  if (target.externalPersonId) return person.externalPersonId === target.externalPersonId;
  if (target.externalUnitId) return person.externalUnitId === target.externalUnitId;
  return !!target.firefighterId && person.firefighterId === target.firefighterId;
}

function sameMember(unit: Pick<SectorUnit, 'dispatchId' | 'externalUnitId' | 'firefighterId'>, member: TaskForceMember): boolean {
  if (member.unitDispatchId) return unit.dispatchId === member.unitDispatchId;
  if (member.externalUnitId) return unit.externalUnitId === member.externalUnitId;
  return !!member.firefighterId && unit.firefighterId === member.firefighterId && !unit.dispatchId;
}

function removeMember(taskForce: TaskForce, member: TaskForceMember): TaskForce {
  return {
    ...taskForce,
    sectors: taskForce.sectors.map((sector) => (sector.units.some((unit) => sameMember(unit, member)) ? { ...sector, units: sector.units.filter((unit) => !sameMember(unit, member)) } : sector)),
    staging: taskForce.staging.filter((unit) => !sameMember(unit, member)),
  };
}

function moveMember(taskForce: TaskForce, member: TaskForceMember, sectorId: string | null, occurredAt: string): TaskForce {
  const fromSector = taskForce.sectors.flatMap((sector) => sector.units).find((unit) => sameMember(unit, member));
  const fromStaging = taskForce.staging.find((unit) => sameMember(unit, member));
  const label = fromSector?.label ?? fromStaging?.label ?? '';
  const peopleCount = fromSector?.peopleCount ?? fromStaging?.peopleCount ?? 0;
  const base = removeMember(taskForce, member);
  const unit = { dispatchId: member.unitDispatchId ?? null, externalUnitId: member.externalUnitId ?? null, firefighterId: member.firefighterId ?? null, label, peopleCount };
  const people = base.people.map((person) => (sameMember({ dispatchId: person.dispatchId, externalUnitId: person.externalUnitId, firefighterId: person.firefighterId }, member) ? { ...person, sectorId } : person));
  if (!sectorId) return { ...base, people, staging: [...base.staging, { ...unit, pendingConfirmation: false }] };
  return { ...base, people, sectors: base.sectors.map((sector) => (sector.id === sectorId ? { ...sector, units: [...sector.units, { ...unit, since: occurredAt }] } : sector)) };
}

// ---------------------------------------------------------------------------------------------------------------------
// Textos de rechazos, avisos y errores.
// ---------------------------------------------------------------------------------------------------------------------

/** Rechazos de la fuerza de tarea (en minúscula, tras «no se registró:»). */
export const TASK_FORCE_REJECTION_LABELS: Record<string, string> = {
  SECTOR_NOT_FOUND: 'ese sector ya no existe',
  SECTOR_CLOSED: 'el sector está cerrado',
  SECTOR_NOT_EMPTY: 'el sector todavía tiene unidades: muévelas antes de cerrarlo',
  UNIT_NOT_IN_INCIDENT: 'esa unidad ya no está en la emergencia',
  EXTERNAL_UNIT_NOT_FOUND: 'esa unidad externa ya no existe',
  EXTERNAL_UNIT_RELEASED: 'la unidad ya se retiró',
  RELIEF_NOT_FOUND: 'ese descanso ya terminó',
  NOT_SECTOR_LEADER: 'solo el jefe de ese sector o quien está a cargo puede cambiarlo',
  NOT_COMMANDER: 'no estabas a cargo a esa hora',
  INVALID_TASK_FORCE_FIELDS: 'faltaban datos o un texto era muy largo',
  SECTOR_AREA_INVALID: 'esa zona del mapa no sirve como área del sector',
  'SECTOR_AREA_INVALID.KIND': 'esa zona no sirve para este tipo de sector: usa una zona de trabajo (o la zona de espera o la zona segura que le corresponda)',
  'SECTOR_AREA_INVALID.GEOMETRY': 'el área del sector tiene que ser una zona dibujada, no un punto ni una línea',
  'SECTOR_AREA_INVALID.NOT_FOUND': 'esa zona ya no está en el mapa táctico',
  'SECTOR_AREA_INVALID.IN_USE': 'esa zona ya es el área de otro sector',
  INCIDENT_CLOSED: 'la emergencia está cerrada',
  MANAGED_BY_MUTUAL_AID: 'esa unidad viene de otro cuerpo: su identidad y su gente se cambian allá',
};

export const TASK_FORCE_WARNING_LABELS: Record<string, string> = {
  OUT_OF_ORDER: 'Llegó un cambio con una hora anterior al último: quedó en la historia.',
  ALREADY_RESTING: 'Esa persona ya estaba descansando.',
  NOT_IN_INCIDENT: 'El jefe nombrado no está en la emergencia. Quedó registrado igual.',
};

/** Errores HTTP de las rutas de la fuerza de tarea y de las páginas sin cuenta, en lenguaje humano. */
export function taskForceErrorText(error: unknown, fallback = 'No se pudo guardar. Intenta de nuevo.'): string {
  if (!(error instanceof HttpErrorResponse)) return fallback;
  if (error.status === 0) return 'No hay conexión. Intenta de nuevo cuando vuelva la señal.';
  const { code } = readApiError(error);
  switch (code) {
    case 'CHECK_IN_CLOSED':
      return 'Este código ya no sirve. Pide uno nuevo al mando.';
    case 'CHECK_IN_RATE_LIMITED':
      return 'Espera un momento y vuelve a intentar.';
    case 'EXTERNAL_UNIT_PAGE_UNAVAILABLE':
      return 'Esta página ya no está disponible. La unidad se retiró o el mando cerró el enlace.';
    case 'NOT_COMMANDER':
      return 'Solo la central o quien está a cargo puede hacerlo.';
    case 'INCIDENT_CLOSED':
      return 'La emergencia está cerrada.';
    case 'EXTERNAL_UNIT_RELEASED':
      return 'La unidad ya se retiró.';
    case 'EXTERNAL_UNIT_NOT_FOUND':
      return 'Esa unidad ya no existe.';
  }
  if (error.status === 429) return 'Espera un momento y vuelve a intentar.';
  if (error.status === 403) return 'No tienes permiso para hacer esto.';
  return fallback;
}

// ---------- Mapa táctico y sectores (sus zonas, lo que hay dentro y la zona de espera) ----------

type MarkLike = Readonly<{ id: string; kind: string; label: string | null; geometry: Readonly<{ type: string; coordinates: unknown }> }>;
type Position = readonly [number, number];

/** La ficha de una zona del mapa al tocarla: de qué sector es y qué tiene (la muestra la hoja de la marca). */
export type MarkInfo = Readonly<{ title: string; lines: readonly string[]; warning?: string | null; action?: string | null }>;

/** Lo que se cuenta dentro del área de un sector, con su nombre en plural. */
const INSIDE: Readonly<Record<string, readonly [string, string]>> = {
  FIRE: ['foco', 'focos'],
  HAZARD: ['riesgo', 'riesgos'],
  VICTIM: ['persona', 'personas'],
  SAFETY_ZONE: ['zona segura', 'zonas seguras'],
  ESCAPE_ROUTE: ['ruta de escape', 'rutas de escape'],
  LOOKOUT: ['vigía', 'vigías'],
  WATER_SOURCE: ['fuente de agua', 'fuentes de agua'],
  ACCESS: ['acceso', 'accesos'],
  BLOCKED: ['paso cortado', 'pasos cortados'],
};

/** Los anillos exteriores de un área (`Polygon` o `MultiPolygon`); basta con caer en cualquiera. */
function ringsOf(mark: MarkLike): readonly (readonly Position[])[] {
  const { type, coordinates } = mark.geometry;
  const rings = type === 'Polygon' ? [(coordinates as number[][][])[0] ?? []] : type === 'MultiPolygon' ? (coordinates as number[][][][]).map((polygon) => polygon[0] ?? []) : [];
  return rings.filter((ring) => ring.length >= 3) as unknown as readonly (readonly Position[])[];
}

/** El punto de una marca para saber en qué sector cae: el punto, el primero de la línea o el centro del área. */
function anchorOf(mark: MarkLike): Position | null {
  const { type, coordinates } = mark.geometry;
  if (type === 'Point') return coordinates as Position;
  if (type === 'LineString') return ((coordinates as number[][])[0] ?? null) as unknown as Position | null;
  const ring = type === 'Polygon' ? ((coordinates as number[][][])[0] ?? []) : type === 'MultiPolygon' ? ((coordinates as number[][][][])[0]?.[0] ?? []) : [];
  const first = ring[0];
  const last = ring[ring.length - 1];
  const vertices = ring.length > 1 && first && last && first[0] === last[0] && first[1] === last[1] ? ring.slice(0, -1) : ring;
  if (!vertices.length) return null;
  const sum = vertices.reduce((acc, [x, y]) => [acc[0] + (x ?? 0), acc[1] + (y ?? 0)], [0, 0]);
  return [sum[0] / vertices.length, sum[1] / vertices.length];
}

/** Rayo hacia el este: cuántas veces cruza el borde (impar, adentro). */
export function insideRing([x, y]: Position, ring: readonly Position[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]!;
    const [xj, yj] = ring[j]!;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export type SectorContents = Readonly<{ text: string | null; hazards: readonly string[]; fire: boolean }>;

/** Los conteos de la lectura (adenda 1) con la clave del tipo de marca. */
const INSIDE_KEYS: Readonly<Record<string, keyof Sector['inside']>> = {
  FIRE: 'fire',
  HAZARD: 'hazard',
  VICTIM: 'victim',
  SAFETY_ZONE: 'safetyZone',
  ESCAPE_ROUTE: 'escapeRoute',
  LOOKOUT: 'lookout',
  WATER_SOURCE: 'waterSource',
  ACCESS: 'access',
  BLOCKED: 'blocked',
};

function contentsText(count: (kind: string) => number): string | null {
  const parts = Object.keys(INSIDE)
    .filter((kind) => count(kind))
    .map((kind) => `${count(kind)} ${count(kind) === 1 ? INSIDE[kind]![0] : INSIDE[kind]![1]}`);
  return parts.length ? parts.join(' · ') : null;
}

/**
 * Qué hay dentro del área de un sector: «1 foco · 1 riesgo · 1 zona segura», y los riesgos y focos por su nombre.
 * Lo calcula el backend (adenda 1 del contrato 53: `inside` y `hazards`). Solo mientras un área recién elegida o dibujada
 * no vuelve en la lectura se calcula aquí, con la misma regla (`markAnchor` y punto en polígono).
 */
export function sectorContents(sector: Pick<Sector, 'areaMarkId' | 'area' | 'inside' | 'hazards'>, marks: readonly MarkLike[]): SectorContents {
  if (!sector.areaMarkId) return { text: null, hazards: [], fire: false };
  if (sector.inside && sector.area?.markId === sector.areaMarkId) {
    const inside = sector.inside;
    return { text: contentsText((kind) => inside[INSIDE_KEYS[kind]!] ?? 0), hazards: (sector.hazards ?? []).map((hazard) => hazard.name), fire: inside.fire > 0 };
  }
  const area = marks.find((mark) => mark.id === sector.areaMarkId);
  const rings = area ? ringsOf(area) : [];
  if (!rings.length) return { text: null, hazards: [], fire: false };
  const counts = new Map<string, number>();
  const hazards: string[] = [];
  for (const mark of marks) {
    if (mark.id === area!.id || !INSIDE[mark.kind]) continue;
    const anchor = anchorOf(mark);
    if (!anchor || !rings.some((ring) => insideRing(anchor, ring))) continue;
    counts.set(mark.kind, (counts.get(mark.kind) ?? 0) + 1);
    if (mark.kind === 'HAZARD') hazards.push(mark.label ?? 'Riesgo');
    if (mark.kind === 'FIRE') hazards.push(mark.label ?? 'Foco');
  }
  return { text: contentsText((kind) => counts.get(kind) ?? 0), hazards, fire: !!counts.get('FIRE') };
}

// ---------- El área de un sector (adenda 1): qué marcas sirven ----------

/** Por qué una marca no sirve como área de un sector (la misma regla que `sectorAreaError` del backend), o null. */
export type SectorAreaReason = 'KIND' | 'GEOMETRY' | 'NOT_FOUND' | 'IN_USE';

export function sectorAreaError(sectorKind: SectorKind, markKind: string, geometryType: string): SectorAreaReason | null {
  if (geometryType !== 'Polygon' && geometryType !== 'MultiPolygon') return 'GEOMETRY';
  if (markKind === 'AREA') return null;
  if (markKind === 'STAGING' && sectorKind === 'STAGING') return null;
  if (markKind === 'SAFETY_ZONE' && sectorKind === 'REHAB') return null;
  return 'KIND';
}

const AREA_KIND_LABELS: Readonly<Record<string, string>> = { AREA: 'Zona de trabajo', STAGING: 'Zona de espera', SAFETY_ZONE: 'Zona segura' };

/**
 * Las zonas del mapa que se pueden elegir como área de un sector: un área dibujada (cualquier sector), una zona de
 * espera (sector de espera) o una zona segura (rehabilitación), que no sean ya el área de otro sector abierto.
 */
export function sectorAreaOptions(sectorKind: SectorKind, sectorId: string, marks: readonly MarkLike[], sectors: readonly Sector[]): readonly Readonly<{ id: string; label: string }>[] {
  const taken = new Set(sectors.filter((sector) => sector.id !== sectorId && sector.status !== 'CLOSED' && sector.areaMarkId).map((sector) => sector.areaMarkId!));
  return marks
    .filter((mark) => !taken.has(mark.id) && !sectorAreaError(sectorKind, mark.kind, mark.geometry.type))
    .map((mark) => {
      const kind = AREA_KIND_LABELS[mark.kind]!;
      const stored = (mark as Readonly<{ storedLabel?: string | null }>).storedLabel;
      const name = stored !== undefined ? stored : mark.label;
      return { id: mark.id, label: name ? (mark.kind === 'AREA' ? name : `${kind} · ${name}`) : kind };
    });
}

/** Una zona dibujada en el mapa táctico y su relación con los sectores, para «Zonas del mapa» de la fuerza de tarea. */
export type MapZone = Readonly<{
  id: string;
  kind: string;
  /** El nombre que le pusieron (sin el rótulo calculado del mapa), o null. */
  name: string | null;
  /** El sector del que es el área, o en cuya área cae. */
  sector: Sector | null;
  relation: 'AREA' | 'INSIDE' | null;
  /** Una zona de trabajo, de espera o segura libre: con ella se puede crear un sector. */
  canBeArea: boolean;
}>;

/** El tipo de sector que va con una zona: espera con la zona de espera, descanso con la zona segura, si no operaciones. */
export function sectorKindForZone(markKind: string): SectorKind {
  return markKind === 'STAGING' ? 'STAGING' : markKind === 'SAFETY_ZONE' ? 'REHAB' : 'OPERATIONS';
}

/**
 * Las zonas (áreas) del mapa táctico, cada una con su sector: la que es el área de un sector abierto, la que cae dentro
 * del área de uno (con la regla del backend: `markAnchor` y punto en polígono) o «Sin sector». Las libres van primero.
 */
export function mapZones(sectors: readonly Sector[], marks: readonly MarkLike[]): readonly MapZone[] {
  const open = sectors.filter((sector) => sector.status !== 'CLOSED');
  const byArea = new Map(open.filter((sector) => sector.areaMarkId).map((sector) => [sector.areaMarkId!, sector]));
  const areas = open.flatMap((sector) => {
    const mark = sector.areaMarkId ? marks.find((item) => item.id === sector.areaMarkId) : null;
    return mark ? [{ sector, rings: ringsOf(mark) }] : [];
  });
  const zones = marks
    .filter((mark) => mark.geometry.type === 'Polygon' || mark.geometry.type === 'MultiPolygon')
    .map((mark): MapZone => {
      const stored = (mark as Readonly<{ storedLabel?: string | null }>).storedLabel;
      const name = (stored !== undefined ? stored : mark.label)?.trim() || null;
      const own = byArea.get(mark.id);
      if (own) return { id: mark.id, kind: mark.kind, name, sector: own, relation: 'AREA', canBeArea: false };
      const anchor = anchorOf(mark);
      const host = anchor ? areas.find((area) => area.rings.some((ring) => insideRing(anchor, ring))) : undefined;
      const free = !sectorAreaError(sectorKindForZone(mark.kind), mark.kind, mark.geometry.type);
      return { id: mark.id, kind: mark.kind, name, sector: host?.sector ?? null, relation: host ? 'INSIDE' : null, canBeArea: free };
    });
  const rank = (zone: MapZone) => (zone.relation === 'AREA' ? 2 : zone.relation === 'INSIDE' ? 1 : 0);
  return [...zones].sort((a, b) => rank(a) - rank(b));
}

/** El código del rechazo con su motivo («SECTOR_AREA_INVALID.KIND»), para buscar su texto. */
export function rejectionCode(code: string | null | undefined, details: unknown): string {
  const reason = details && typeof details === 'object' ? (details as Readonly<{ reason?: unknown }>).reason : null;
  return code && typeof reason === 'string' && code === 'SECTOR_AREA_INVALID' ? `${code}.${reason}` : (code ?? 'REJECTED');
}

/** Las unidades del área de espera, en texto corto: «B-3 (4) · Brigada Halcón 3 (5, por confirmar)». */
function stagingText(taskForce: TaskForce): string | null {
  if (!taskForce.staging.length) return null;
  return taskForce.staging.map((unit) => `${unit.label} (${unit.peopleCount}${unit.pendingConfirmation ? ', por confirmar' : ''})`).join(' · ');
}

/**
 * La ficha de las zonas del mapa que son de la fuerza de tarea: el área de cada sector (jefe, canal, estado, unidades y
 * lo que hay dentro) y las zonas de espera (las unidades que esperan sector). Se muestra al tocar la zona.
 */
export function taskForceMarkInfo(taskForce: TaskForce | null, marks: readonly MarkLike[]): ReadonlyMap<string, MarkInfo> {
  const info = new Map<string, MarkInfo>();
  if (!taskForce) return info;
  for (const sector of taskForce.sectors) {
    if (!sector.areaMarkId || sector.status === 'CLOSED') continue;
    const contents = sectorContents(sector, marks);
    const units = sector.units.length ? sector.units.map((unit) => `${unit.label} (${unit.peopleCount})`).join(' · ') : 'Sin unidades';
    info.set(sector.areaMarkId, {
      title: sectorTitle(sector),
      lines: [
        `${SECTOR_KIND_LABELS[sector.kind]} · ${SECTOR_STATUS[sector.status].label}`,
        [sector.leader ? `Jefe: ${sector.leader.name}` : 'Sin jefe', sector.radioChannel].filter(Boolean).join(' · '),
        `Unidades: ${units}`,
        ...(sector.objective ? [`Objetivo: ${sector.objective}`] : []),
        ...(contents.text ? [`En su área: ${contents.text}`] : []),
      ],
      warning: contents.hazards.length ? `Riesgo en el sector: ${contents.hazards.join(', ')}` : null,
      action: 'Abrir en la fuerza de tarea',
    });
  }
  const staging = stagingText(taskForce);
  for (const mark of marks)
    if (mark.kind === 'STAGING' && !info.has(mark.id))
      info.set(mark.id, { title: 'Área de espera de la fuerza de tarea', lines: [staging ? `Esperando sector: ${staging}` : 'Nadie esperando sector.'], action: 'Abrir en la fuerza de tarea' });
  return info;
}

/**
 * El mapa táctico con el código del sector y su número de unidades sobre su área (la marca `AREA` de `areaMarkId`):
 * «Sector A · 3 unidades».
 */
export function labelSectorAreas<M extends Readonly<{ marks: readonly Readonly<{ id: string; label: string | null }>[] }>>(map: M | null, taskForce: TaskForce | null): M | null {
  if (!map || !taskForce) return map;
  const labels = new Map<string, string>();
  for (const sector of taskForce.sectors) {
    if (!sector.areaMarkId || sector.status === 'CLOSED') continue;
    const units = sector.units.length;
    labels.set(sector.areaMarkId, `${sector.code ? `Sector ${sector.code}` : sector.name} · ${units} ${units === 1 ? 'unidad' : 'unidades'}`);
  }
  // La zona de espera del mapa es el área de espera de la fuerza de tarea: «Zona de espera · 3 esperando · 1 por confirmar».
  const pending = taskForce.staging.filter((unit) => unit.pendingConfirmation).length;
  const waiting = taskForce.staging.length - pending;
  if (waiting || pending)
    for (const mark of map.marks)
      if ((mark as Readonly<{ kind?: string }>).kind === 'STAGING' && !labels.has(mark.id))
        labels.set(mark.id, [mark.label || 'Zona de espera', waiting ? `${waiting} esperando` : null, pending ? `${pending} por confirmar` : null].filter(Boolean).join(' · '));
  if (!labels.size) return map;
  // `storedLabel` guarda el nombre real: la hoja de la marca lo edita (el rótulo es solo para el mapa).
  return { ...map, marks: map.marks.map((mark) => (labels.has(mark.id) ? { ...mark, label: labels.get(mark.id)!, storedLabel: mark.label } : mark)) };
}
