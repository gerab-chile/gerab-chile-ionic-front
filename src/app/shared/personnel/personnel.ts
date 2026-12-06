import {
  AccountabilityCheckResponseDto,
  CrewRole,
  EraEntryRequestDto,
  EraEntryResponseDto,
  EraRateSource,
  ExternalUnitConfirmationRequestDto,
  PersonnelExternalUnitResponseDto,
  IncidentBreathingResponseDto,
  IncidentCylinderResponseDto,
  PersonnelPersonResponseDto,
  PersonnelResponseDto,
  PersonnelSummaryResponseDto,
  UnitTaskKind,
} from 'src/app/core/api/operations/models';

export type Personnel = Readonly<PersonnelResponseDto>;
export type PersonnelPerson = Readonly<PersonnelPersonResponseDto>;
export type EraEntry = Readonly<EraEntryResponseDto>;
export type AccountabilityCheck = Readonly<AccountabilityCheckResponseDto>;
export type BreathingParams = Readonly<IncidentBreathingResponseDto>;
export type Cylinder = Readonly<IncidentCylinderResponseDto>;
export type PersonnelSummary = Readonly<PersonnelSummaryResponseDto>;
export type EraEntryInput = Readonly<EraEntryRequestDto>;
export type EraState = 'OK' | 'RETURN' | 'LOW' | 'EXHAUSTED';
export type PersonnelExternalUnit = Readonly<PersonnelExternalUnitResponseDto>;
export type ExternalUnitConfirmationInput = Readonly<ExternalUnitConfirmationRequestDto>;

/**
 * Lo que se marca en el control de personal y de ERA (contrato 35). Sale por el lote del oficial o por el de la tablet
 * (puesto de mando o el carro, solo para su gente), con su id y su hora real, también sin señal.
 */
export type PersonnelEventInput =
  | Readonly<{ type: 'ERA_ENTERED'; entry: EraEntryInput }>
  | Readonly<{ type: 'ERA_READING'; entryId: string; pressureBar: number }>
  | Readonly<{ type: 'ERA_EXITED'; entryId: string; pressureBar?: number | null }>
  | Readonly<{ type: 'ERA_VOIDED'; entryId: string; note?: string }>
  // Contrato 53: las unidades externas en zona entran al control («5 de 5» o quién falta).
  | Readonly<{ type: 'ACCOUNTABILITY_STARTED'; checkId: string; expectedFirefighterIds: string[]; expectedExternalUnitIds?: string[] }>
  | Readonly<{ type: 'ACCOUNTABILITY_CONFIRMED'; checkId: string; firefighterIds: string[]; externalUnits?: ExternalUnitConfirmationInput[] }>
  | Readonly<{ type: 'ACCOUNTABILITY_CLOSED'; checkId: string }>;

export type PendingPersonnelEvent = Readonly<{ id: string; occurredAt: string; event: PersonnelEventInput }>;

export const PERSONNEL_EVENT_TYPES = new Set<string>([
  'ERA_ENTERED',
  'ERA_READING',
  'ERA_EXITED',
  'ERA_VOIDED',
  'ACCOUNTABILITY_STARTED',
  'ACCOUNTABILITY_CONFIRMED',
  'ACCOUNTABILITY_CLOSED',
]);

/** Siempre visible donde se muestre una autonomía. */
export const ERA_DISCLAIMER = 'La estimación no reemplaza la alarma del equipo.';

export const CREW_ROLE_LABELS: Record<CrewRole, string> = { DRIVER: 'Maquinista', OFFICER: 'Oficial', CREW: 'Voluntario' };

export const RATE_SOURCE_LABELS: Record<EraRateSource, string> = {
  PERSON_TASK: 'su consumo en esta tarea',
  PERSON: 'su consumo de otras entradas',
  DEFAULT: 'el promedio del cuerpo',
};

/** El estado de una entrada abierta, con su ícono: nunca solo por color. */
export const ERA_STATE_META: Record<EraState, Readonly<{ label: string; icon: string; tone: 'success' | 'warning' | 'critical' }>> = {
  OK: { label: 'Con aire', icon: 'gauge', tone: 'success' },
  RETURN: { label: 'Debe salir', icon: 'log-out', tone: 'warning' },
  LOW: { label: 'Autonomía baja', icon: 'triangle-alert', tone: 'warning' },
  EXHAUSTED: { label: 'Sin aire estimado', icon: 'octagon-alert', tone: 'critical' },
};

// ---------------------------------------------------------------------------------------------------------------------
// El cálculo (sección 2 del contrato 35, igual que `rules/personnel-era.ts` del backend). Bar, litros, L/min y minutos.
// ---------------------------------------------------------------------------------------------------------------------

export type EraCalc = Readonly<{
  state: EraState;
  /** Presión estimada ahora. */
  pressure: number;
  /** Minutos hasta la presión baja (la barra). */
  minutesToLow: number;
  /** El 100 % de la barra: la autonomía al entrar. */
  fullAutonomy: number;
  /** De 0 a 100, para la barra. */
  percent: number;
  returnPressure: number;
  lowPressure: number;
  /** Hora estimada de salida (al llegar al punto de regreso). */
  returnAt: Date;
  lowAt: Date;
  exhaustedAt: Date;
}>;

type CalcEntry = Pick<EraEntry, 'liters' | 'workingPressureBar' | 'entryPressureBar' | 'rateLpm' | 'lastReading'>;

export function eraCalc(entry: CalcEntry, params: Pick<BreathingParams, 'lowPercent' | 'lowWarningMinutes'>, now: Date): EraCalc {
  const volume = entry.liters;
  const rate = Math.max(entry.rateLpm, 1);
  const lowPressure = (entry.workingPressureBar * params.lowPercent) / 100;
  const entryPressure = entry.entryPressureBar;
  const returnPressure = entryPressure <= lowPressure ? lowPressure : lowPressure + (entryPressure - lowPressure) / 2;
  const lastPressure = entry.lastReading.pressureBar;
  const lastAt = Date.parse(entry.lastReading.at);
  const minutes = Math.max(0, (now.getTime() - lastAt) / 60_000);
  const pressure = Math.max(0, lastPressure - (rate * minutes) / volume);
  const minutesToLow = Math.max(0, ((pressure - lowPressure) * volume) / rate);
  const fullAutonomy = Math.max(0, ((entryPressure - lowPressure) * volume) / rate);
  const at = (offset: number) => new Date(lastAt + offset * 60_000);
  const state: EraState = pressure <= lowPressure ? 'EXHAUSTED' : minutesToLow <= params.lowWarningMinutes ? 'LOW' : pressure <= returnPressure ? 'RETURN' : 'OK';
  return {
    state,
    pressure,
    minutesToLow,
    fullAutonomy,
    percent: fullAutonomy > 0 ? Math.min(100, Math.max(0, (minutesToLow / fullAutonomy) * 100)) : 0,
    returnPressure,
    lowPressure,
    returnAt: at((Math.max(0, lastPressure - returnPressure) * volume) / rate),
    lowAt: at(Math.max(0, ((lastPressure - lowPressure) * volume) / rate - params.lowWarningMinutes)),
    exhaustedAt: at((Math.max(0, lastPressure - lowPressure) * volume) / rate),
  };
}

/** El consumo que usa el equipo al anotar una entrada sin esperar al servidor (sección 3). */
export function pickRate(person: PersonnelPerson | undefined, taskKind: UnitTaskKind | null | undefined, params: Pick<BreathingParams, 'defaultConsumptionLpm'>): Readonly<{ lpm: number; source: EraRateSource }> {
  const byTask = taskKind ? person?.airRates.byTask[taskKind] : undefined;
  if (byTask) return { lpm: byTask, source: 'PERSON_TASK' };
  if (person) return person.airRates.general;
  return { lpm: params.defaultConsumptionLpm, source: 'DEFAULT' };
}

export function openEntryOf(personnel: Personnel, firefighterId: string): EraEntry | undefined {
  return personnel.entries.find((entry) => entry.firefighterId === firefighterId && !entry.exitedAt && !entry.voided);
}

export function isOpen(entry: EraEntry): boolean {
  return !entry.exitedAt && !entry.voided;
}

/** «14 min», sin decimales hacia arriba: mejor avisar antes. */
export function minutesText(minutes: number): string {
  return `${Math.floor(minutes)} min`;
}

/** El resumen del tablero calculado con lo que el equipo ya tiene (también lo que está en la cola). */
export function personnelSummary(personnel: Personnel, now: Date): PersonnelSummary {
  const accountability = personnel.accountability;
  const nextDueAt = accountability?.nextDueAt ?? null;
  const overdue = nextDueAt ? Math.max(0, Math.floor((now.getTime() - Date.parse(nextDueAt)) / 60_000)) : 0;
  return {
    inZone: personnel.people.filter((person) => person.inZone).length,
    withEra: personnel.entries.filter(isOpen).length,
    lastCheckAt: accountability?.current?.startedAt ?? null,
    nextDueAt,
    overdueMinutes: overdue,
    missing: accountability?.missing.length ?? 0,
  };
}

/**
 * La lectura con lo que todavía está en la cola encima: quien controla ve lo que marcó al instante, también sin señal.
 * Sigue las reglas del backend (sección «Personal en zona y el control»).
 */
export function applyPendingPersonnel(personnel: Personnel, pending: readonly PendingPersonnelEvent[], author: string | null, taskOf: (dispatchId: string | null) => UnitTaskKind | null = () => null): Personnel {
  if (!pending.length) return personnel;
  let next: Personnel = personnel;
  for (const { occurredAt, event } of [...pending].sort((a, b) => a.occurredAt.localeCompare(b.occurredAt))) {
    switch (event.type) {
      case 'ERA_ENTERED': {
        const input = event.entry;
        if (next.entries.some((entry) => entry.id === input.id) || openEntryOf(next, input.firefighterId)) break;
        const person = next.people.find((item) => item.firefighterId === input.firefighterId);
        const cylinder = next.settings.cylinders.find((item) => item.id === input.cylinderTypeId);
        if (!cylinder) break;
        const taskKind = taskOf(person?.dispatchId ?? null);
        const rate = input.rateLpm ? { lpm: input.rateLpm, source: input.rateSource ?? 'DEFAULT' } : pickRate(person, taskKind, next.settings);
        const entry: EraEntry = {
          id: input.id,
          firefighterId: input.firefighterId,
          dispatchId: person?.dispatchId ?? null,
          cylinderTypeId: cylinder.id,
          cylinderName: cylinder.name,
          liters: cylinder.liters,
          workingPressureBar: cylinder.workingPressureBar,
          entryPressureBar: input.pressureBar,
          enteredAt: occurredAt,
          access: input.access ?? null,
          taskKind,
          rateLpm: rate.lpm,
          rateSource: rate.source,
          lastReading: { pressureBar: input.pressureBar, at: occurredAt },
          exitedAt: null,
          exitPressureBar: null,
          exitMinutes: null,
          measuredLpm: null,
          voided: false,
          voidReason: null,
          recordedBy: author,
          drill: false,
        };
        const people = next.people.map((item) => (item.firefighterId === input.firefighterId ? { ...item, inZone: true, lastSeen: { access: input.access ?? null, at: occurredAt, vehicleCode: item.vehicleCode } } : item));
        next = { ...next, people, entries: [entry, ...next.entries] };
        break;
      }
      case 'ERA_READING':
        next = mapEntry(next, event.entryId, (entry) => (isOpen(entry) && occurredAt >= entry.lastReading.at ? { ...entry, lastReading: { pressureBar: event.pressureBar, at: occurredAt } } : entry));
        break;
      case 'ERA_EXITED':
        next = mapEntry(next, event.entryId, (entry) =>
          isOpen(entry)
            ? {
                ...entry,
                exitedAt: occurredAt,
                exitPressureBar: event.pressureBar ?? null,
                exitMinutes: Math.max(0, Math.round((Date.parse(occurredAt) - Date.parse(entry.enteredAt)) / 60_000)),
              }
            : entry,
        );
        break;
      case 'ERA_VOIDED':
        next = mapEntry(next, event.entryId, (entry) => ({ ...entry, voided: true, voidReason: event.note ?? null }));
        break;
      case 'ACCOUNTABILITY_STARTED': {
        const accountability = next.accountability;
        if (!accountability || accountability.current?.id === event.checkId) break;
        const previous = accountability.current;
        // Un control nuevo cierra el anterior a la hora de inicio del nuevo.
        const missing = previous && !previous.closedAt ? missingOf(previous, occurredAt) : accountability.missing;
        const interval = next.settings.accountabilityIntervalMinutes;
        next = {
          ...next,
          accountability: {
            ...accountability,
            current: { id: event.checkId, startedAt: occurredAt, startedBy: author, closedAt: null, closedBy: null, expected: [...event.expectedFirefighterIds], confirmations: [], expectedExternalUnits: [...(event.expectedExternalUnitIds ?? [])], unitConfirmations: [] },
            lastClosedAt: previous && !previous.closedAt ? occurredAt : accountability.lastClosedAt,
            nextDueAt: new Date(Date.parse(occurredAt) + interval * 60_000).toISOString(),
            overdueMinutes: 0,
            missing,
          },
        };
        break;
      }
      case 'ACCOUNTABILITY_CONFIRMED': {
        const accountability = next.accountability;
        const current = accountability?.current;
        if (!accountability || !current || current.id !== event.checkId) break;
        const fresh = event.firefighterIds.filter((firefighterId) => current.expected.includes(firefighterId) && !current.confirmations.some((item) => item.firefighterId === firefighterId));
        const late = !!current.closedAt && occurredAt > current.closedAt;
        next = {
          ...next,
          accountability: {
            ...accountability,
            current: {
              ...current,
              confirmations: [...current.confirmations, ...fresh.map((firefighterId) => ({ firefighterId, at: occurredAt, late }))],
              unitConfirmations: [
                ...current.unitConfirmations.filter((item) => !event.externalUnits?.some((unit) => unit.externalUnitId === item.externalUnitId)),
                ...(event.externalUnits ?? []).map((unit) => ({
                  externalUnitId: unit.externalUnitId,
                  confirmedCount: unit.confirmedCount,
                  expectedCount: next.externalUnits.find((item) => item.externalUnitId === unit.externalUnitId)?.peopleCount ?? unit.confirmedCount,
                  missingNames: [...(unit.missingNames ?? [])],
                  at: occurredAt,
                  late,
                })),
              ],
            },
            missing: accountability.missing.filter((item) => !event.firefighterIds.includes(item.firefighterId)),
          },
        };
        break;
      }
      case 'ACCOUNTABILITY_CLOSED': {
        const accountability = next.accountability;
        const current = accountability?.current;
        if (!accountability || !current || current.id !== event.checkId || current.closedAt) break;
        next = {
          ...next,
          accountability: { ...accountability, current: { ...current, closedAt: occurredAt, closedBy: author }, lastClosedAt: occurredAt, missing: missingOf(current, occurredAt) },
        };
        break;
      }
    }
  }
  return next;
}

function mapEntry(personnel: Personnel, entryId: string, change: (entry: EraEntry) => EraEntry): Personnel {
  return { ...personnel, entries: personnel.entries.map((entry) => (entry.id === entryId ? change(entry) : entry)) };
}

function missingOf(check: AccountabilityCheck, since: string) {
  const confirmed = new Set(check.confirmations.map((item) => item.firefighterId));
  return check.expected.filter((firefighterId) => !confirmed.has(firefighterId)).map((firefighterId) => ({ firefighterId, checkId: check.id, since }));
}

/** Rechazos del control de personal y de ERA, para la tablet y el oficial (en minúscula, tras «no se registró:»). */
export const PERSONNEL_REJECTION_LABELS: Record<string, string> = {
  ENTRY_ALREADY_OPEN: 'esa persona ya tenía una entrada con ERA abierta',
  ENTRY_NOT_FOUND: 'esa entrada con ERA no existe',
  ENTRY_CLOSED: 'esa entrada con ERA ya estaba cerrada o anulada',
  CYLINDER_NOT_FOUND: 'ese cilindro no está en la configuración de esta emergencia',
  PRESSURE_OUT_OF_RANGE: 'la presión está fuera de rango para ese cilindro',
  CHECK_NOT_FOUND: 'ese control de personal no existe',
  PERSON_NOT_IN_CHECK: 'nadie de los marcados estaba en ese control',
  INVALID_PERSONNEL_FIELDS: 'faltaban datos o un texto era muy largo',
  NOT_IN_CREW: 'esa persona no va en este carro',
};

export const PERSONNEL_WARNING_LABELS: Record<string, string> = {
  LOW_ENTRY_PRESSURE: 'Entró con menos del 90 % de la presión del cilindro.',
  READING_ABOVE_LAST: 'La lectura es mayor que la anterior: revisa que se haya oído bien por radio.',
  RATE_RECALCULATED: 'El sistema recalculó el consumo con entradas que el equipo no tenía. La autonomía ya usa el nuevo.',
  LATE_CONFIRMATION: 'Confirmó después de cerrado el control. Quedó en la bitácora.',
  PERSON_NOT_IN_CHECK: 'Alguien de los marcados llegó después de iniciado el control: entra en el siguiente.',
  NOT_IN_INCIDENT: 'Alguien de la lista no tenía asistencia en la emergencia y quedó fuera del control.',
};
